-- The Family Kitchen: "I made this", dish photos, and what the scoreboard and badges are built from.
--
-- In plain words:
--   * Anyone in a family can log that they cooked one of its recipes, with or without a photo.
--     The same dish can be logged once a day. You can delete only your own.
--   * The first photo of a recipe that has none becomes its cover, credited to whoever cooked it.
--     The person who added the recipe can choose another of its photos instead.
--   * Photos are private. The family sees them, and so does someone who shares a planner that has
--     the recipe on it (its cover only). Signed-out visitors and connected apps see nothing.
--   * Photos are JPEGs of at most 400 KB. A guest can keep 3, a person can add 30 a day, and the
--     whole site stops at 2,400, which stays inside Supabase's free 1 GB.
--   * The scoreboard counts dishes with a photo. A person's own log counts them all.
--   * When a dish is deleted (or a guest's visit ends) nobody can open its photo any more. The file
--     itself is removed by the app's daily clean-up, because Supabase deletes files only through
--     its storage service, not from the database.

-- ---------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------

-- The title and cuisine are copied, so a person's log still reads properly if the recipe is deleted.
-- The cook is a real person or, only in the guest sample family, a named placeholder. Never both.
create table public.cooked_dishes (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  recipe_id uuid references public.recipes (id) on delete set null,
  cook_id uuid references public.profiles (id) on delete cascade,
  placeholder_name text check (char_length(placeholder_name) <= 60),
  title text not null,
  cuisine text,
  cooked_on date not null,
  photo_path text check (char_length(photo_path) <= 300),
  created_at timestamptz not null default now(),
  check ((cook_id is null) <> (placeholder_name is null)),
  unique (cook_id, recipe_id, cooked_on)
);
-- One uploaded photo counts for one dish. (The guest family's sample photos ship with the site, as
-- 'sample/...', and every guest's copy uses the same ones.)
create unique index cooked_dishes_one_photo on public.cooked_dishes (photo_path) where photo_path not like 'sample/%';
create index on public.cooked_dishes (family_id, cooked_on);
create index on public.cooked_dishes (recipe_id);

-- Weeks in which a person cooked every main dish on their planner (at least 5). Kept, because
-- the planner may change later.
create table public.full_weeks (
  user_id uuid not null references public.profiles (id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  primary key (user_id, week_start)
);

alter table public.recipes
  add column cover_dish uuid references public.cooked_dishes (id) on delete set null;
create index on public.recipes (cover_dish);

-- ---------------------------------------------------------------------------------------------
-- Helpers for the access rules
-- ---------------------------------------------------------------------------------------------

-- A dish is visible to its cook, to the family, and (as a recipe's cover) to anyone who can see
-- that recipe.
create function public.can_see_dish(did uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.cooked_dishes d
    where d.id = did and (
      d.cook_id = (select auth.uid())
      or public.is_family_member(d.family_id)
      or exists (select 1 from public.recipes r where r.cover_dish = d.id and public.can_see_recipe(r.id))
    )
  );
$$;

create function public.can_see_photo(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cooked_dishes d where d.photo_path = path and public.can_see_dish(d.id));
$$;

-- Photos live at <family>/<person>/<random name>.jpg. You can add one only under your own name, in
-- a family you're in, and within the limits.
create function public.can_add_photo(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select path ~ ('^[0-9a-f-]{36}/' || (select auth.uid())::text || '/[0-9a-f-]{36}\.jpg$')
    and exists (
      select 1 from public.family_members m
      where m.user_id = (select auth.uid()) and m.family_id::text = split_part(path, '/', 1)
    )
    and (select count(*) from storage.objects o where o.bucket_id = 'dish-photos') < 2400
    and case when public.is_guest() then
      (select count(*) from storage.objects o
        where o.bucket_id = 'dish-photos' and split_part(o.name, '/', 2) = (select auth.uid())::text) < 3
    else
      (select count(*) from storage.objects o
        where o.bucket_id = 'dish-photos' and split_part(o.name, '/', 2) = (select auth.uid())::text
          and o.created_at > now() - interval '24 hours') < 30
    end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Access rules
-- ---------------------------------------------------------------------------------------------

alter table public.cooked_dishes enable row level security;
alter table public.full_weeks enable row level security;
revoke all on table public.cooked_dishes, public.full_weeks from anon, authenticated;

-- Logging a dish and adding its photo go through the actions below.
grant select, delete on public.cooked_dishes to authenticated;
create policy "See my family's dishes" on public.cooked_dishes for select to authenticated
  using (cook_id = (select auth.uid()) or public.is_family_member(family_id) or public.can_see_dish(id));
create policy "Delete my own dishes" on public.cooked_dishes for delete to authenticated
  using (cook_id = (select auth.uid()));

grant select on public.full_weeks to authenticated;
create policy "See my full weeks" on public.full_weeks for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Not for connected apps" on public.cooked_dishes as restrictive for all to authenticated
  using (not (select public.is_connected_app())) with check (not (select public.is_connected_app()));
create policy "Not for connected apps" on public.full_weeks as restrictive for all to authenticated
  using (not (select public.is_connected_app())) with check (not (select public.is_connected_app()));

-- The photo files. Private: every download is checked. There's no rule for changing a file, so a
-- photo can't be swapped after it's added.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dish-photos', 'dish-photos', false, 409600, array['image/jpeg']);

create policy "See dish photos" on storage.objects for select to authenticated
  using (bucket_id = 'dish-photos' and (
    split_part(name, '/', 2) = (select auth.uid())::text or public.can_see_photo(name)
  ));
create policy "Add my dish photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'dish-photos' and public.can_add_photo(name));
create policy "Delete my dish photos" on storage.objects for delete to authenticated
  using (bucket_id = 'dish-photos' and split_part(name, '/', 2) = (select auth.uid())::text);
create policy "No files for connected apps" on storage.objects as restrictive for all to authenticated
  using (not (select public.is_connected_app())) with check (not (select public.is_connected_app()));

-- ---------------------------------------------------------------------------------------------
-- Covers
-- ---------------------------------------------------------------------------------------------

-- A cover must be a photo of that same recipe.
create function public.check_cover() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.cover_dish is not null and not exists (
    select 1 from public.cooked_dishes d
    where d.id = new.cover_dish and d.recipe_id = new.id and d.photo_path is not null
  ) then
    raise exception 'not_a_photo_of_this_recipe';
  end if;
  return new;
end;
$$;
create trigger recipes_check_cover before insert or update of cover_dish on public.recipes
  for each row execute function public.check_cover();

-- A recipe with no photo takes the earliest one added. Runs when a photo arrives, and when a dish
-- is deleted (in case it was the cover).
create function public.pick_cover() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  rid uuid := case when tg_op = 'DELETE' then old.recipe_id else new.recipe_id end;
  first_photo uuid;
begin
  if rid is null then return null; end if;
  select d.id into first_photo from public.cooked_dishes d
  where d.recipe_id = rid and d.photo_path is not null
  order by d.created_at, d.id limit 1;
  if first_photo is not null then
    update public.recipes set cover_dish = first_photo
    where id = rid and cover_dish is null and image_path is null;
  end if;
  return null;
end;
$$;
create trigger cooked_dishes_pick_cover after insert or delete or update of photo_path on public.cooked_dishes
  for each row execute function public.pick_cover();

-- ---------------------------------------------------------------------------------------------
-- Actions
-- ---------------------------------------------------------------------------------------------

-- Is this an uploaded photo of mine, in this family?
create function public.is_my_upload(path text, fid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select path like fid::text || '/' || (select auth.uid())::text || '/%'
    and exists (select 1 from storage.objects o where o.bucket_id = 'dish-photos' and o.name = path);
$$;

-- "I made this". The day can be up to 30 days ago, in case someone forgot.
create function public.log_dish(rid uuid, day date, photo text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  r public.recipes;
  new_id uuid;
  monday date := day - (extract(isodow from day)::int - 1);
  planner uuid := public.my_planner_id();
begin
  select * into r from public.recipes where id = rid;
  if r.id is null or not public.is_family_member(r.family_id) then raise exception 'recipe_gone'; end if;
  if day is null or day not between current_date - 30 and current_date + 1 then raise exception 'bad_day'; end if;
  if photo is not null and not public.is_my_upload(photo, r.family_id) then raise exception 'bad_photo'; end if;

  begin
    insert into public.cooked_dishes (family_id, recipe_id, cook_id, title, cuisine, cooked_on, photo_path)
    values (r.family_id, r.id, me, r.title, r.cuisine, day, photo)
    returning id into new_id;
  exception when unique_violation then
    raise exception 'already_logged';
  end;

  -- Was that the last main dish of a full week?
  if (select count(*) from public.planned_meals p
      where p.planner_id = planner and p.slot = 'main' and p.day between monday and monday + 6) >= 5
    and not exists (
      select 1 from public.planned_meals p
      where p.planner_id = planner and p.slot = 'main' and p.day between monday and monday + 6
        and not exists (
          select 1 from public.cooked_dishes d
          where d.cook_id = me and d.recipe_id = p.recipe_id and d.cooked_on between monday and monday + 6
        )
    )
  then
    insert into public.full_weeks (user_id, week_start) values (me, monday) on conflict do nothing;
  end if;
  return new_id;
end;
$$;

-- Add a photo to a dish I logged without one.
create function public.add_dish_photo(did uuid, photo text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  d public.cooked_dishes;
begin
  select * into d from public.cooked_dishes where id = did and cook_id = (select auth.uid()) for update;
  if d.id is null then raise exception 'dish_gone'; end if;
  if d.photo_path is not null then raise exception 'has_photo'; end if;
  if photo is null or not public.is_my_upload(photo, d.family_id) then raise exception 'bad_photo'; end if;
  begin
    update public.cooked_dishes set photo_path = photo where id = did;
  exception when unique_violation then
    raise exception 'bad_photo';
  end;
end;
$$;

-- Deleting a planned main's dish takes back that week's "full week", unless it was cooked twice.
create function public.recheck_full_week() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  monday date := old.cooked_on - (extract(isodow from old.cooked_on)::int - 1);
begin
  delete from public.full_weeks w
  where w.user_id = old.cook_id and w.week_start = monday
    and exists (
      select 1 from public.planned_meals p
      join public.planner_members pm on pm.planner_id = p.planner_id and pm.user_id = old.cook_id
      where p.slot = 'main' and p.recipe_id = old.recipe_id and p.day between monday and monday + 6
    )
    and not exists (
      select 1 from public.cooked_dishes d
      where d.cook_id = old.cook_id and d.recipe_id = old.recipe_id and d.cooked_on between monday and monday + 6
    );
  return null;
end;
$$;
create trigger cooked_dishes_recheck_week after delete on public.cooked_dishes
  for each row execute function public.recheck_full_week();

-- The family scoreboard: dishes with a photo, for everyone in the family now. today is the
-- person's own date, so "this month" matches their calendar.
create function public.family_scoreboard(fid uuid, today date)
returns table (member_id uuid, user_id uuid, name text, this_month bigint, last_month bigint, all_time bigint)
language plpgsql stable security definer set search_path = '' as $$
declare
  first_day date := date_trunc('month', today)::date;
begin
  if not public.is_family_member(fid) then raise exception 'not_in_family'; end if;
  return query
  select m.id, m.user_id, coalesce(m.placeholder_name, p.display_name),
    count(d.id) filter (where d.cooked_on >= first_day and d.cooked_on < first_day + interval '1 month'),
    count(d.id) filter (where d.cooked_on >= first_day - interval '1 month' and d.cooked_on < first_day),
    count(d.id)
  from public.family_members m
  left join public.profiles p on p.id = m.user_id
  left join public.cooked_dishes d on d.family_id = fid and d.photo_path is not null
    and (d.cook_id = m.user_id or d.placeholder_name = m.placeholder_name)
  where m.family_id = fid
  group by m.id, m.user_id, m.placeholder_name, p.display_name, m.joined_at
  order by 4 desc, 6 desc, m.joined_at;
end;
$$;

-- For the daily clean-up only: photo files that no dish uses. An hour's grace, because a photo is
-- uploaded just before its dish is logged.
create function public.unused_photos() returns setof text
language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o
  where o.bucket_id = 'dish-photos' and o.created_at < now() - interval '1 hour'
    and not exists (select 1 from public.cooked_dishes d where d.photo_path = o.name)
  order by o.created_at limit 500;
$$;

revoke execute on function
  public.can_see_dish(uuid), public.can_see_photo(text), public.can_add_photo(text), public.is_my_upload(text, uuid),
  public.log_dish(uuid, date, text), public.add_dish_photo(uuid, text), public.family_scoreboard(uuid, date),
  public.unused_photos(), public.check_cover(), public.pick_cover(), public.recheck_full_week()
from public, anon, authenticated;
grant execute on function
  public.can_see_dish(uuid), public.can_see_photo(text), public.can_add_photo(text),
  public.log_dish(uuid, date, text), public.add_dish_photo(uuid, text), public.family_scoreboard(uuid, date)
to authenticated;
grant execute on function public.unused_photos() to service_role;
