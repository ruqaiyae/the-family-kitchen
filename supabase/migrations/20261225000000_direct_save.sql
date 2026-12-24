-- The Family Kitchen: imported recipes go straight into the family's recipe book.
--
-- In plain words:
--   * Every import still arrives as a draft and passes the same checks. This then saves it as a
--     recipe straight away, so nobody has to review each one. Gaps stay marked "Incomplete".
--   * A recipe with no name waits on the Add page, because the app never makes one up.
--   * On the site, the person's chosen family gets the recipe. Muse can't name a family: its recipes
--     go to the person's only family or, for someone in several, the one they picked for Muse.
--     Until they pick, those recipes wait: we never pick for them.
--   * A connected app can only save Instagram recipes, and learns only numbers.
--   * At most 300 recipes a day go in this way, so nothing can flood a family's book.

-- Which family Muse's recipes go to, for people in more than one.
create table public.muse_family (
  user_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade
);
create index on public.muse_family (family_id);
alter table public.muse_family enable row level security;
revoke all on table public.muse_family from anon, authenticated;
grant select, insert, update on public.muse_family to authenticated;
create policy "See my choice" on public.muse_family for select to authenticated using (user_id = (select auth.uid()));
create policy "Make my choice" on public.muse_family for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_family_member(family_id));
create policy "Change my choice" on public.muse_family for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and public.is_family_member(family_id));
create policy "Not for connected apps" on public.muse_family as restrictive for all to authenticated
  using (not (select public.is_connected_app())) with check (not (select public.is_connected_app()));

-- Save my drafts into a family's book: the ones named in ids, or every Muse draft when a connected
-- app asks. Returns the recipes saved, how many were saved, how many of these still wait, and why.
create function public.save_imports(ids uuid[] default null, fid uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  app boolean := public.is_connected_app();
  target uuid := case when app then null else fid end;
  mine integer;
  room integer;
  d record;
  one uuid;
  made uuid[] := '{}';
  waiting integer;
  why text;
begin
  if me is null then
    raise exception 'not_signed_in';
  end if;
  if target is null then
    select f.family_id into target from public.muse_family f where f.user_id = me and public.is_family_member(f.family_id);
  end if;
  if target is null then
    select count(*), min(m.family_id::text)::uuid into mine, target from public.family_members m where m.user_id = me;
    if mine <> 1 then
      target := null;
      why := case when mine = 0 then 'no_family' else 'choose_family' end;
    end if;
  elsif not public.is_family_member(target) then
    raise exception 'not_in_family';
  end if;

  if target is not null then
    -- One at a time for each person, so two batches at once can't both use the day's room.
    perform pg_advisory_xact_lock(hashtextextended('save_imports:' || me::text, 0));
    select 300 - count(*) into room from public.recipes r where r.created_by = me and r.created_at > now() - interval '1 day';
    for d in
      select id from public.recipe_drafts
      where user_id = me and coalesce(btrim(title), '') <> ''
        and case when app or ids is null then source_kind = 'muse' else id = any (ids) end
      order by created_at
    loop
      if cardinality(made) >= room then
        why := 'daily_limit';
        exit;
      end if;
      one := public.save_draft(d.id, target);
      made := made || one;
    end loop;
  end if;
  select count(*) into waiting from public.recipe_drafts
    where user_id = me and case when app or ids is null then source_kind = 'muse' else id = any (ids) end;
  return jsonb_build_object('saved', cardinality(made), 'waiting', waiting, 'why', why)
    || case when app then '{}'::jsonb else jsonb_build_object('recipes', to_jsonb(made)) end;
end;
$$;
revoke execute on function public.save_imports(uuid[], uuid) from public, anon;
grant execute on function public.save_imports(uuid[], uuid) to authenticated;

-- The short list of what a connected app may ask for gets this one addition.
create or replace function public.check_connected_app() returns void
language plpgsql stable set search_path = '' as $$
declare
  asked text;
begin
  if not public.is_connected_app() then
    return;
  end if;
  asked := coalesce(current_setting('request.method', true), '') || ' '
    || regexp_replace(coalesce(current_setting('request.path', true), ''), '^/rest/v1', '');
  if asked not in ('POST /recipe_drafts', 'POST /rpc/known_posts', 'POST /rpc/my_draft_count', 'POST /rpc/save_imports') then
    raise exception 'Connected apps can only add recipes.' using errcode = '42501';
  end if;
end;
$$;
notify pgrst, 'reload schema';
