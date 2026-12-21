-- The Family Kitchen: the recipe importer's drafts, the list of imported sources, and daily limits.
--
-- In plain words:
--   * Everything the importer reads (text, a photo, a PDF, a web page, a Muse export) becomes a
--     draft first. Drafts belong to one person and nobody else can see them.
--   * Saving a draft puts it in one of that person's families as a normal recipe, and the draft
--     goes away. Discarding a draft just deletes it.
--   * Each person has a list of the links they've imported (Instagram posts, web pages), so the
--     app can skip ones it already has, e.g. "12 new, 40 already in your recipes".
--   * AI imports are counted per person and for the whole site, per day. People get 20 a day,
--     guests 3, and the whole site 200. The day follows Google's Pacific-time reset of the
--     Gemini free allowance. Nobody can read or change the counts directly.
--   * Guests' drafts and imported links are deleted with the guest after 24 hours.

-- ---------------------------------------------------------------------------------------------
-- Drafts. Same fields as a recipe, but the title may still be empty while it's being reviewed.
-- Anything the source didn't say stays empty and the draft is marked incomplete: never guessed.
-- ---------------------------------------------------------------------------------------------

create table public.recipe_drafts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  source_kind text not null check (source_kind in ('text', 'photo', 'pdf', 'link', 'muse')),
  source_url text check (char_length(source_url) <= 2000),
  source_label text check (char_length(source_label) <= 140),
  title text check (char_length(title) <= 140),
  description text not null default '' check (char_length(description) <= 1000),
  servings integer check (servings between 1 and 50),
  minutes integer check (minutes between 1 and 1440),
  cuisine text check (char_length(cuisine) <= 40),
  collection text check (char_length(collection) <= 60),
  meal_type text check (meal_type in ('breakfast', 'main', 'salad')),
  ingredients jsonb not null default '[]'::jsonb
    check (jsonb_typeof(ingredients) = 'array' and jsonb_array_length(ingredients) <= 100),
  steps jsonb not null default '[]'::jsonb
    check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) <= 60),
  incomplete boolean not null default false,
  missing_note text check (char_length(missing_note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.recipe_drafts (user_id, created_at);
create trigger recipe_drafts_touch before update on public.recipe_drafts
  for each row execute function public.touch_updated_at();

-- Links a person has imported. recipe_id is filled in once the draft is saved as a recipe,
-- and cleared if that recipe is later deleted (the link still counts as already imported).
create table public.imported_sources (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  source_url text not null check (char_length(source_url) between 1 and 2000),
  recipe_id uuid references public.recipes (id) on delete set null,
  imported_at timestamptz not null default now(),
  primary key (user_id, source_url)
);

-- Daily counts. No user foreign key on purpose: a guest's count stays for the rest of the day
-- after the guest is deleted.
create table public.ai_usage_people (
  day date not null,
  user_id uuid not null,
  used integer not null default 0,
  primary key (day, user_id)
);
create table public.ai_usage_site (
  day date primary key,
  used integer not null default 0
);

-- ---------------------------------------------------------------------------------------------
-- Access rules
-- ---------------------------------------------------------------------------------------------

alter table public.recipe_drafts enable row level security;
alter table public.imported_sources enable row level security;
alter table public.ai_usage_people enable row level security;
alter table public.ai_usage_site enable row level security;
revoke all on table public.recipe_drafts, public.imported_sources, public.ai_usage_people, public.ai_usage_site
  from anon, authenticated;

-- How many drafts I have waiting. (A helper, so the rule below doesn't read its own table.)
create function public.my_draft_count() returns bigint
language sql stable security definer set search_path = '' as $$
  select count(*) from public.recipe_drafts d where d.user_id = (select auth.uid());
$$;
revoke execute on function public.my_draft_count() from public, anon;
grant execute on function public.my_draft_count() to authenticated;

-- Drafts: only your own. At most 300 waiting at once, so nobody can fill the database.
grant select, insert, delete on public.recipe_drafts to authenticated;
grant update (title, description, servings, minutes, cuisine, collection, meal_type, ingredients, steps,
  incomplete, missing_note, source_label) on public.recipe_drafts to authenticated;
create policy "See my drafts" on public.recipe_drafts for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Add my drafts" on public.recipe_drafts for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.my_draft_count() < 300
  );
create policy "Edit my drafts" on public.recipe_drafts for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Discard my drafts" on public.recipe_drafts for delete to authenticated
  using (user_id = (select auth.uid()));

-- Imported links: only your own. recipe_id is set by save_draft below, never directly.
grant select, delete on public.imported_sources to authenticated;
grant insert (source_url) on public.imported_sources to authenticated;
create policy "See my imported links" on public.imported_sources for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Record my imported links" on public.imported_sources for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Forget my imported links" on public.imported_sources for delete to authenticated
  using (user_id = (select auth.uid()));

-- Usage tables: no access at all. Only claim_ai_import() below touches them.

-- ---------------------------------------------------------------------------------------------
-- Actions
-- ---------------------------------------------------------------------------------------------

-- Use up one AI import for today. Fails with 'site_limit' or 'person_limit' when the day's
-- allowance is gone, and then counts nothing. Returns how many the person has left today.
create function public.claim_ai_import() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  today date := (now() at time zone 'America/Los_Angeles')::date;
  person_cap integer := case when public.is_guest() then 3 else 20 end;
  site_cap constant integer := 200;
  now_used integer;
begin
  if me is null then
    raise exception 'not_signed_in';
  end if;

  insert into public.ai_usage_site as s (day, used) values (today, 1)
  on conflict (day) do update set used = s.used + 1 where s.used < site_cap
  returning used into now_used;
  if now_used is null then
    raise exception 'site_limit';
  end if;

  now_used := null;
  insert into public.ai_usage_people as p (day, user_id, used) values (today, me, 1)
  on conflict (day, user_id) do update set used = p.used + 1 where p.used < person_cap
  returning used into now_used;
  if now_used is null then
    -- Raising undoes the site count above too.
    raise exception 'person_limit';
  end if;

  -- Old counts aren't needed.
  delete from public.ai_usage_people where day < today - 7;
  delete from public.ai_usage_site where day < today - 7;
  return person_cap - now_used;
end;
$$;

-- How many AI imports the person has left today, without using one.
create function public.ai_imports_left() returns integer
language sql stable security definer set search_path = '' as $$
  select greatest(0, least(
    (case when public.is_guest() then 3 else 20 end) - coalesce((
      select used from public.ai_usage_people
      where day = (now() at time zone 'America/Los_Angeles')::date and user_id = (select auth.uid())
    ), 0),
    200 - coalesce((
      select used from public.ai_usage_site where day = (now() at time zone 'America/Los_Angeles')::date
    ), 0)
  ));
$$;

-- Save one of my drafts into one of my families. The draft becomes a recipe I wrote, its link
-- is remembered, and the draft is deleted. Returns the new recipe's id.
create function public.save_draft(draft_id uuid, fid uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  d public.recipe_drafts;
  new_id uuid;
begin
  select * into d from public.recipe_drafts where id = draft_id and user_id = me;
  if not found then
    raise exception 'draft_not_found';
  end if;
  if not public.is_family_member(fid) then
    raise exception 'not_in_family';
  end if;
  if coalesce(btrim(d.title), '') = '' then
    raise exception 'needs_title';
  end if;

  insert into public.recipes (family_id, created_by, title, description, servings, minutes, cuisine,
    collection, meal_type, source_label, source_url, ingredients, steps, incomplete, missing_note)
  values (fid, me, btrim(d.title), d.description, d.servings, d.minutes, d.cuisine, d.collection,
    d.meal_type, d.source_label, d.source_url, d.ingredients, d.steps, d.incomplete, d.missing_note)
  returning id into new_id;

  if d.source_url is not null then
    insert into public.imported_sources (user_id, source_url, recipe_id) values (me, d.source_url, new_id)
    on conflict (user_id, source_url) do update set recipe_id = excluded.recipe_id;
  end if;

  delete from public.recipe_drafts where id = d.id;
  return new_id;
end;
$$;

revoke execute on function public.claim_ai_import(), public.ai_imports_left(), public.save_draft(uuid, uuid)
  from public, anon;
grant execute on function public.claim_ai_import(), public.ai_imports_left(), public.save_draft(uuid, uuid)
  to authenticated;
