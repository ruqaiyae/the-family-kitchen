-- The Family Kitchen: accounts, families, recipes, planners, grocery marks and sync.
--
-- In plain words:
--   * Everyone gets a profile and their own planner when they sign up.
--   * A person can belong to several families. A family's recipes are shared with its members.
--   * Only the person who added a recipe can edit or delete it. Other members can comment.
--   * A planner belongs to people, not to a family. Syncing makes two people share one planner.
--   * Signed-out visitors can read nothing. Every table has row-level security switched on.
--
-- Guest sample data (The Carter Family) and the daily clean-up of guest copies come in a later file.

-- ---------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 60),
  is_guest boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  created_by uuid references public.profiles (id) on delete set null,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

-- A member is a real person (user_id) or, only in the guest sample family, a named
-- placeholder such as "Grandma Ruth" (placeholder_name). Never both.
create table public.family_members (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade,
  placeholder_name text check (char_length(placeholder_name) <= 60),
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  check ((user_id is null) <> (placeholder_name is null)),
  unique (family_id, user_id)
);
create index on public.family_members (user_id);

create table public.family_invites (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  code text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created_by uuid references public.profiles (id) on delete set null,
  expires_at timestamptz not null default now() + interval '7 days',
  created_at timestamptz not null default now()
);
create index on public.family_invites (family_id);

-- Ingredients are a list of {name, qty, unit, category}; qty is null when the source gave no amount.
-- Steps are a list of strings. Anything the source didn't say stays empty: never guessed.
create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  title text not null check (char_length(title) between 1 and 140),
  description text not null default '' check (char_length(description) <= 1000),
  servings integer check (servings between 1 and 50),
  minutes integer check (minutes between 1 and 1440),
  cuisine text check (char_length(cuisine) <= 40),
  collection text check (char_length(collection) <= 60),
  meal_type text check (meal_type in ('breakfast', 'main', 'salad')),
  source_label text check (char_length(source_label) <= 140),
  source_url text check (char_length(source_url) <= 2000),
  image_path text check (char_length(image_path) <= 300),
  healthy boolean not null default false,
  ingredients jsonb not null default '[]'::jsonb check (jsonb_typeof(ingredients) = 'array'),
  steps jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array'),
  incomplete boolean not null default false,
  missing_note text check (char_length(missing_note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.recipes (family_id);
create index on public.recipes (created_by);

create table public.recipe_comments (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.recipe_comments (recipe_id);

create table public.planners (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

-- Who uses a planner. A real person is on exactly one planner at a time. A placeholder
-- (only "Ryan" in the guest sample) can share a guest's planner to show what sync looks like.
create table public.planner_members (
  id uuid primary key default gen_random_uuid(),
  planner_id uuid not null references public.planners (id) on delete cascade,
  user_id uuid unique references public.profiles (id) on delete cascade,
  placeholder_name text check (char_length(placeholder_name) <= 60),
  joined_at timestamptz not null default now(),
  check ((user_id is null) <> (placeholder_name is null))
);
create index on public.planner_members (planner_id);

create table public.planned_meals (
  planner_id uuid not null references public.planners (id) on delete cascade,
  day date not null,
  slot text not null check (slot in ('breakfast', 'main', 'salad')),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  servings integer not null check (servings between 1 and 12),
  added_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (planner_id, day, slot)
);
create index on public.planned_meals (recipe_id);

create table public.grocery_marks (
  planner_id uuid not null references public.planners (id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  item_key text not null check (char_length(item_key) <= 200),
  done boolean not null default false,
  at_home boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (planner_id, week_start, item_key)
);

create table public.sync_requests (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references public.profiles (id) on delete cascade,
  to_user uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (from_user <> to_user)
);
-- Only one open request between the same two people at a time.
create unique index sync_requests_one_pending
  on public.sync_requests (least(from_user, to_user), greatest(from_user, to_user))
  where status = 'pending';
create index on public.sync_requests (to_user);

-- ---------------------------------------------------------------------------------------------
-- Helper functions used by the access rules. "security definer" lets them look up membership
-- without tripping over the rules on the membership tables themselves.
-- ---------------------------------------------------------------------------------------------

create function public.is_family_member(fid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.family_members m
    where m.family_id = fid and m.user_id = (select auth.uid())
  );
$$;

create function public.is_family_owner(fid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.family_members m
    where m.family_id = fid and m.user_id = (select auth.uid()) and m.role = 'owner'
  );
$$;

create function public.shares_family_with(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.family_members a
    join public.family_members b on b.family_id = a.family_id
    where a.user_id = (select auth.uid()) and b.user_id = other
  );
$$;

create function public.my_planner_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select pm.planner_id from public.planner_members pm where pm.user_id = (select auth.uid());
$$;

-- A recipe is visible if it is in one of my families, or if it is in my planner (a synced
-- partner may have planned a recipe from a family I'm not in).
create function public.can_see_recipe(rid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.recipes r
    join public.family_members m on m.family_id = r.family_id
    where r.id = rid and m.user_id = (select auth.uid())
  ) or exists (
    select 1 from public.planned_meals pm
    join public.planner_members me on me.planner_id = pm.planner_id
    where pm.recipe_id = rid and me.user_id = (select auth.uid())
  );
$$;

create function public.is_guest() returns boolean
language sql stable as $$
  select coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false);
$$;

-- ---------------------------------------------------------------------------------------------
-- Automatic set-up: a profile and a planner for every new account
-- ---------------------------------------------------------------------------------------------

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  new_planner uuid;
begin
  insert into public.profiles (id, display_name, is_guest)
  values (
    new.id,
    case
      when new.is_anonymous then 'Guest'
      else left(coalesce(
        nullif(new.raw_user_meta_data ->> 'full_name', ''),
        nullif(new.raw_user_meta_data ->> 'name', ''),
        split_part(new.email, '@', 1),
        ''
      ), 60)
    end,
    coalesce(new.is_anonymous, false)
  );
  insert into public.planners default values returning id into new_planner;
  insert into public.planner_members (planner_id, user_id) values (new_planner, new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep updated_at current on edits.
create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger recipes_touch before update on public.recipes
  for each row execute function public.touch_updated_at();
create trigger recipe_comments_touch before update on public.recipe_comments
  for each row execute function public.touch_updated_at();
create trigger grocery_marks_touch before update on public.grocery_marks
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------------------------
-- Access rules. Signed-out visitors (anon) get nothing. Signed-in people (authenticated,
-- including guests) get only the operations listed, and only on the rows the rules allow.
-- Changes that touch several tables at once (making a family, joining, syncing) go through
-- the actions further down instead of direct writes.
-- ---------------------------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.families enable row level security;
alter table public.family_members enable row level security;
alter table public.family_invites enable row level security;
alter table public.recipes enable row level security;
alter table public.recipe_comments enable row level security;
alter table public.planners enable row level security;
alter table public.planner_members enable row level security;
alter table public.planned_meals enable row level security;
alter table public.grocery_marks enable row level security;
alter table public.sync_requests enable row level security;

revoke all on table
  public.profiles, public.families, public.family_members, public.family_invites,
  public.recipes, public.recipe_comments, public.planners, public.planner_members,
  public.planned_meals, public.grocery_marks, public.sync_requests
from anon, authenticated;

-- Profiles: see yourself, people you share a family with, and anyone in a sync request with you.
-- You can change only your own display name.
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
create policy "See own and family profiles" on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or public.shares_family_with(id)
    or exists (
      select 1 from public.sync_requests s
      where (s.from_user = (select auth.uid()) and s.to_user = profiles.id)
         or (s.to_user = (select auth.uid()) and s.from_user = profiles.id)
    )
  );
create policy "Edit own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Families: members can see them; only the owner can rename or delete.
grant select, delete on public.families to authenticated;
grant update (name) on public.families to authenticated;
create policy "Members see their families" on public.families for select to authenticated
  using (public.is_family_member(id));
create policy "Owner renames family" on public.families for update to authenticated
  using (public.is_family_owner(id)) with check (public.is_family_owner(id));
create policy "Owner deletes family" on public.families for delete to authenticated
  using (public.is_family_owner(id));

-- Family members: members see who else is in the family. Joining and leaving use the actions below.
grant select on public.family_members to authenticated;
create policy "Members see members" on public.family_members for select to authenticated
  using (public.is_family_member(family_id));

-- Invites: only the owner sees and removes them. Making one and using one go through actions.
grant select, delete on public.family_invites to authenticated;
create policy "Owner sees invites" on public.family_invites for select to authenticated
  using (public.is_family_owner(family_id));
create policy "Owner removes invites" on public.family_invites for delete to authenticated
  using (public.is_family_owner(family_id));

-- Recipes: members read and add. Only the person who added a recipe edits or deletes it.
grant select, insert, update, delete on public.recipes to authenticated;
create policy "Members and planner partners read recipes" on public.recipes for select to authenticated
  using (public.is_family_member(family_id) or public.can_see_recipe(id));
create policy "Members add recipes" on public.recipes for insert to authenticated
  with check (created_by = (select auth.uid()) and public.is_family_member(family_id));
create policy "Authors edit their recipes" on public.recipes for update to authenticated
  using (created_by = (select auth.uid()))
  with check (created_by = (select auth.uid()) and public.is_family_member(family_id));
create policy "Authors delete their recipes" on public.recipes for delete to authenticated
  using (created_by = (select auth.uid()));

-- Comments: members of the recipe's family read and comment. You edit or delete only your own.
grant select, insert, delete on public.recipe_comments to authenticated;
grant update (body) on public.recipe_comments to authenticated;
create policy "Members read comments" on public.recipe_comments for select to authenticated
  using (exists (select 1 from public.recipes r where r.id = recipe_id and public.is_family_member(r.family_id)));
create policy "Members comment" on public.recipe_comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (select 1 from public.recipes r where r.id = recipe_id and public.is_family_member(r.family_id))
  );
create policy "Authors edit comments" on public.recipe_comments for update to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
create policy "Authors delete comments" on public.recipe_comments for delete to authenticated
  using (author_id = (select auth.uid()));

-- Planners: you see your own planner and who shares it.
grant select on public.planners to authenticated;
create policy "See own planner" on public.planners for select to authenticated
  using (id = public.my_planner_id());
grant select on public.planner_members to authenticated;
create policy "See who shares my planner" on public.planner_members for select to authenticated
  using (planner_id = public.my_planner_id());

-- Planned meals: everyone on the planner can add, change and remove meals, using recipes they can see.
grant select, insert, update, delete on public.planned_meals to authenticated;
create policy "Read my planner's meals" on public.planned_meals for select to authenticated
  using (planner_id = public.my_planner_id());
create policy "Add meals to my planner" on public.planned_meals for insert to authenticated
  with check (planner_id = public.my_planner_id() and public.can_see_recipe(recipe_id));
create policy "Change my planner's meals" on public.planned_meals for update to authenticated
  using (planner_id = public.my_planner_id())
  with check (planner_id = public.my_planner_id() and public.can_see_recipe(recipe_id));
create policy "Remove my planner's meals" on public.planned_meals for delete to authenticated
  using (planner_id = public.my_planner_id());

-- Grocery marks: everyone on the planner ticks and unticks.
grant select, insert, update, delete on public.grocery_marks to authenticated;
create policy "Read my grocery marks" on public.grocery_marks for select to authenticated
  using (planner_id = public.my_planner_id());
create policy "Add my grocery marks" on public.grocery_marks for insert to authenticated
  with check (planner_id = public.my_planner_id());
create policy "Change my grocery marks" on public.grocery_marks for update to authenticated
  using (planner_id = public.my_planner_id()) with check (planner_id = public.my_planner_id());
create policy "Remove my grocery marks" on public.grocery_marks for delete to authenticated
  using (planner_id = public.my_planner_id());

-- Sync requests: only the two people involved see a request. You can ask someone you share a
-- family with (guests can't send requests). Accepting goes through accept_sync below.
grant select, insert on public.sync_requests to authenticated;
grant update (status, responded_at) on public.sync_requests to authenticated;
create policy "See my sync requests" on public.sync_requests for select to authenticated
  using (from_user = (select auth.uid()) or to_user = (select auth.uid()));
create policy "Ask a family member to sync" on public.sync_requests for insert to authenticated
  with check (
    from_user = (select auth.uid())
    and status = 'pending'
    and not public.is_guest()
    and public.shares_family_with(to_user)
  );
create policy "Decline or cancel a request" on public.sync_requests for update to authenticated
  using (status = 'pending' and (to_user = (select auth.uid()) or from_user = (select auth.uid())))
  with check (
    (to_user = (select auth.uid()) and status = 'declined')
    or (from_user = (select auth.uid()) and status = 'cancelled')
  );

-- ---------------------------------------------------------------------------------------------
-- Actions: changes that touch several tables at once. Each checks who is asking.
-- ---------------------------------------------------------------------------------------------

-- Make a family. The person making it becomes its owner. It starts with no recipes.
create function public.create_family(family_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  fid uuid;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if public.is_guest() then raise exception 'Guests use the sample family. Make an account to start your own.'; end if;
  insert into public.families (name, created_by) values (trim(family_name), me) returning id into fid;
  insert into public.family_members (family_id, user_id, role) values (fid, me, 'owner');
  return fid;
end;
$$;

-- Make an invite link code for a family. Owner only. Lasts 7 days.
create function public.create_invite(fid uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  new_code text;
begin
  if not public.is_family_owner(fid) then raise exception 'Only the family owner can invite people.'; end if;
  if public.is_guest() then raise exception 'Guests can''t send invites.'; end if;
  insert into public.family_invites (family_id, created_by) values (fid, (select auth.uid()))
  returning code into new_code;
  return new_code;
end;
$$;

-- Join a family with an invite code.
create function public.join_family(invite_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  fid uuid;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if public.is_guest() then raise exception 'Make an account to join a family.'; end if;
  select i.family_id into fid from public.family_invites i
  where i.code = invite_code and i.expires_at > now();
  if fid is null then raise exception 'This invite link has expired or is not valid.'; end if;
  insert into public.family_members (family_id, user_id) values (fid, me)
  on conflict (family_id, user_id) do nothing;
  return fid;
end;
$$;

-- Leave a family. Its recipes leave my planner too, unless someone sharing my planner is still
-- in that family. If the owner leaves, the longest-standing member becomes owner. If nobody is
-- left, the family and its recipes are deleted.
create function public.leave_family(fid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  was_owner boolean;
  planner uuid := public.my_planner_id();
begin
  if not public.is_family_member(fid) then raise exception 'You are not in this family.'; end if;
  was_owner := public.is_family_owner(fid);

  if not exists (
    select 1 from public.planner_members pm
    join public.family_members fm on fm.user_id = pm.user_id and fm.family_id = fid
    where pm.planner_id = planner and pm.user_id <> me
  ) then
    delete from public.planned_meals pl
    using public.recipes r
    where pl.planner_id = planner and pl.recipe_id = r.id and r.family_id = fid;
  end if;

  delete from public.family_members where family_id = fid and user_id = me;

  if not exists (select 1 from public.family_members where family_id = fid and user_id is not null) then
    delete from public.families where id = fid;
  elsif was_owner then
    update public.family_members set role = 'owner'
    where id = (
      select id from public.family_members
      where family_id = fid and user_id is not null
      order by joined_at limit 1
    );
  end if;
end;
$$;

-- Accept a sync request. The person accepting chooses:
--   'mine'    keep my meals and grocery ticks for both of us
--   'theirs'  keep theirs for both of us
--   'combine' put both together; where we both have a meal in the same slot, mine stays
create function public.accept_sync(request_id uuid, how text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  req public.sync_requests%rowtype;
  my_planner uuid := public.my_planner_id();
  their_planner uuid;
  keep uuid;
  drop_planner uuid;
begin
  if how not in ('mine', 'theirs', 'combine') then raise exception 'Choose mine, theirs or combine.'; end if;
  select * into req from public.sync_requests where id = request_id for update;
  if req.id is null or req.to_user <> me or req.status <> 'pending' then
    raise exception 'This sync request is no longer open.';
  end if;
  if not public.shares_family_with(req.from_user) then
    raise exception 'You can only sync with someone in one of your families.';
  end if;
  select planner_id into their_planner from public.planner_members where user_id = req.from_user;

  if their_planner <> my_planner then
    if how = 'theirs' then
      keep := their_planner; drop_planner := my_planner;
    else
      keep := my_planner; drop_planner := their_planner;
    end if;

    if how = 'combine' then
      insert into public.planned_meals (planner_id, day, slot, recipe_id, servings, added_by, created_at)
      select keep, day, slot, recipe_id, servings, added_by, created_at
      from public.planned_meals where planner_id = drop_planner
      on conflict (planner_id, day, slot) do nothing;
      insert into public.grocery_marks (planner_id, week_start, item_key, done, at_home)
      select keep, week_start, item_key, done, at_home
      from public.grocery_marks where planner_id = drop_planner
      on conflict (planner_id, week_start, item_key) do nothing;
    end if;

    update public.planner_members set planner_id = keep where planner_id = drop_planner;
    delete from public.planners where id = drop_planner;
  end if;

  update public.sync_requests set status = 'accepted', responded_at = now() where id = request_id;
end;
$$;

-- Stop syncing. I get my own planner again, starting as a copy of the shared one.
create function public.leave_sync() returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  shared uuid := public.my_planner_id();
  mine uuid;
begin
  if shared is null then raise exception 'Sign in first.'; end if;
  if not exists (select 1 from public.planner_members where planner_id = shared and id <> (
    select id from public.planner_members where user_id = me
  )) then
    return; -- not synced with anyone
  end if;
  insert into public.planners default values returning id into mine;
  insert into public.planned_meals (planner_id, day, slot, recipe_id, servings, added_by, created_at)
  select mine, day, slot, recipe_id, servings, added_by, created_at from public.planned_meals where planner_id = shared;
  insert into public.grocery_marks (planner_id, week_start, item_key, done, at_home)
  select mine, week_start, item_key, done, at_home from public.grocery_marks where planner_id = shared;
  update public.planner_members set planner_id = mine where user_id = me;
end;
$$;

-- Only signed-in people can run the actions; signed-out visitors can't.
revoke execute on function
  public.is_family_member(uuid), public.is_family_owner(uuid), public.shares_family_with(uuid),
  public.my_planner_id(), public.can_see_recipe(uuid), public.is_guest(),
  public.create_family(text), public.create_invite(uuid), public.join_family(text),
  public.leave_family(uuid), public.accept_sync(uuid, text), public.leave_sync()
from public, anon;
grant execute on function
  public.is_family_member(uuid), public.is_family_owner(uuid), public.shares_family_with(uuid),
  public.my_planner_id(), public.can_see_recipe(uuid), public.is_guest(),
  public.create_family(text), public.create_invite(uuid), public.join_family(text),
  public.leave_family(uuid), public.accept_sync(uuid, text), public.leave_sync()
to authenticated;
revoke execute on function public.handle_new_user(), public.touch_updated_at() from public, anon, authenticated;
