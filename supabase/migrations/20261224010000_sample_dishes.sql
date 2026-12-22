-- The Family Kitchen: some cooking history for the guest sample family, so a guest sees a working
-- scoreboard. Emily and Grandma Ruth cooked seven of the dinners already in the sample planner's
-- past weeks. The photos are the ones those sample recipes already have.

-- day_offset counts days from the Monday of the guest's current week, as in sample_meals.
create table public.sample_dishes (
  cook text not null,
  day_offset integer not null check (day_offset < 0),
  recipe_key text not null references public.sample_recipes (key),
  primary key (recipe_key, day_offset)
);
alter table public.sample_dishes enable row level security;
revoke all on table public.sample_dishes from anon, authenticated;
create policy "Not for connected apps" on public.sample_dishes as restrictive for all to authenticated
  using (not (select public.is_connected_app())) with check (not (select public.is_connected_app()));

insert into public.sample_dishes (cook, day_offset, recipe_key) values
  ('Grandma Ruth', -21, 'butter-chicken'),
  ('Emily', -17, 'fish-tacos'),
  ('Grandma Ruth', -14, 'kebab-platter'),
  ('Emily', -9, 'chicken-biryani'),
  ('Grandma Ruth', -6, 'rogan-josh'),
  ('Emily', -2, 'masala-dosa'),
  ('Grandma Ruth', -2, 'samosa-chaat');

-- The same action as before, plus the sample dishes at the end.
create or replace function public.start_guest_copy(local_today date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  fam uuid;
  monday date := local_today - ((extract(isodow from local_today)::int) - 1);
begin
  if me is null or not public.is_guest() then raise exception 'Only guests get the sample family.'; end if;
  if local_today not between current_date - 1 and current_date + 1 then raise exception 'Check your device''s date.'; end if;

  select f.id into fam from public.families f
  join public.family_members m on m.family_id = f.id and m.user_id = me
  where f.is_sample limit 1;
  if fam is not null then return fam; end if;

  insert into public.families (name, created_by, is_sample) values ('The Carter Family', me, true) returning id into fam;
  insert into public.family_members (family_id, user_id, role) values (fam, me, 'owner');
  insert into public.family_members (family_id, placeholder_name, role) values (fam, 'Emily', 'member'), (fam, 'Grandma Ruth', 'member');

  insert into public.recipes (family_id, created_by, title, description, servings, minutes, cuisine, collection, meal_type,
    source_label, image_path, image_alt, healthy, ingredients, steps, incomplete, missing_note, sample_key, created_at)
  select fam, me, s.title, s.description, s.servings, s.minutes, s.cuisine, s.collection, s.meal_type,
    s.source_label, case when s.photo then 'sample/' || s.key end, s.image_alt, s.healthy, s.ingredients, s.steps,
    s.incomplete, s.missing_note, s.key, now() + make_interval(secs => s.sort)
  from public.sample_recipes s;

  perform public.fill_sample_planner(me, fam, local_today);

  insert into public.cooked_dishes (family_id, recipe_id, placeholder_name, title, cuisine, cooked_on, photo_path)
  select fam, r.id, s.cook, r.title, r.cuisine, monday + s.day_offset, r.image_path
  from public.sample_dishes s
  join public.recipes r on r.family_id = fam and r.sample_key = s.recipe_key;
  return fam;
end;
$$;
