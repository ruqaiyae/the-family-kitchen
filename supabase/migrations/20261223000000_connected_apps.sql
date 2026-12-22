-- The Family Kitchen: letting Muse (Meta's AI) send recipes in as drafts.
--
-- In plain words:
--   * A person can connect Muse to their account. Muse then gets its own sign-in token.
--   * Supabase treats that token like the person's own, so without the rules below it could read
--     and change everything they can. These rules cut it down to two things:
--       1. add Instagram recipe drafts, which the person reviews before anything is saved;
--       2. ask which of the Instagram posts it names have been added already.
--   * It can't read drafts, recipes, comments, planners or people, and can't save, change or
--     delete anything. The same goes for any other app that connects this way.
--   * Guests can't connect apps.
--
-- There are two layers. The rules on each table stop direct reading and writing. The check that
-- runs before every request stops everything not on its short list, including the app's own actions
-- (such as leaving a family) and any table added later.

-- True when the request comes from a connected app instead of the person using the site. Only
-- those tokens carry a client_id, and Supabase signs it, so an app can't leave it out.
create function public.is_connected_app() returns boolean
language sql stable set search_path = '' as $$
  select (select auth.jwt()) ->> 'client_id' is not null;
$$;

-- Layer 1: rules on every table. "Restrictive" rules can only take access away, never add it.
do $$
declare
  t text;
begin
  for t in
    select c.relname from pg_catalog.pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relrowsecurity
      and c.relname <> 'recipe_drafts'
  loop
    execute format(
      'create policy "Not for connected apps" on public.%I as restrictive for all to authenticated
         using (not (select public.is_connected_app())) with check (not (select public.is_connected_app()))', t);
  end loop;
end;
$$;

create policy "Connected apps can't read drafts" on public.recipe_drafts as restrictive for select to authenticated
  using (not (select public.is_connected_app()));
create policy "Connected apps can't change drafts" on public.recipe_drafts as restrictive for update to authenticated
  using (not (select public.is_connected_app()));
create policy "Connected apps can't discard drafts" on public.recipe_drafts as restrictive for delete to authenticated
  using (not (select public.is_connected_app()));
create policy "Connected apps add only Instagram drafts" on public.recipe_drafts as restrictive for insert to authenticated
  with check (
    not (select public.is_connected_app())
    or (source_kind = 'muse' and not (select public.is_guest()))
  );

-- Which of these posts have I added already, or have waiting as drafts? It only answers about the
-- addresses it's given, so an app can't use it to list what someone has.
create function public.known_posts(urls text[]) returns setof text
language sql stable security definer set search_path = '' as $$
  select u from unnest(urls[1:100]) as u
  where exists (select 1 from public.imported_sources s where s.user_id = (select auth.uid()) and s.source_url = u)
     or exists (select 1 from public.recipe_drafts d where d.user_id = (select auth.uid()) and d.source_url = u);
$$;
revoke execute on function public.known_posts(text[]) from public, anon;
grant execute on function public.known_posts(text[]) to authenticated;

-- Layer 2: runs before every request to the database's web address. For the site itself it does
-- nothing. A connected app gets only the three requests listed here.
create function public.check_connected_app() returns void
language plpgsql stable set search_path = '' as $$
declare
  asked text;
begin
  if not public.is_connected_app() then
    return;
  end if;
  asked := coalesce(current_setting('request.method', true), '') || ' '
    || regexp_replace(coalesce(current_setting('request.path', true), ''), '^/rest/v1', '');
  if asked not in ('POST /recipe_drafts', 'POST /rpc/known_posts', 'POST /rpc/my_draft_count') then
    raise exception 'Connected apps can only add recipe drafts.' using errcode = '42501';
  end if;
end;
$$;

grant execute on function public.is_connected_app(), public.check_connected_app() to public;
alter role authenticator set pgrst.db_pre_request = 'public.check_connected_app';
notify pgrst, 'reload config';
notify pgrst, 'reload schema';
