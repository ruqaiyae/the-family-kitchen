-- Access-rule tests: four people (A makes a family, B joins it, C is a stranger, G is a guest).
-- Run with supabase/tests/run-local.sh. Every line of output should start with PASS.
\set QUIET on
create table public.results (n serial, name text, ok boolean);
grant insert, select on public.results to anon, authenticated; grant usage on sequence public.results_n_seq to anon, authenticated;
create function public.expect(ok boolean, name text) returns void language sql as $$ insert into public.results(name, ok) values (name, coalesce(ok,false)) $$;
create function public.expect_error(stmt text, name text) returns void language plpgsql as $$
begin execute stmt; insert into public.results(name, ok) values (name, false);
exception when others then insert into public.results(name, ok) values (name, true); end $$;
grant execute on function public.expect(boolean,text), public.expect_error(text,text) to anon, authenticated;

insert into auth.users (id, email, raw_user_meta_data) values
 ('aaaaaaaa-0000-0000-0000-000000000001','ruqaiya@example.test','{"full_name":"Ruqaiya"}'),
 ('bbbbbbbb-0000-0000-0000-000000000002','husband@example.test','{}'),
 ('cccccccc-0000-0000-0000-000000000003','stranger@example.test','{}');
insert into auth.users (id, is_anonymous) values ('dddddddd-0000-0000-0000-000000000004', true);
select expect((select count(*) from profiles)=4, 'trigger: 4 profiles made');
select expect((select count(*) from planner_members)=4, 'trigger: everyone has a planner');
select expect((select display_name from profiles where id='aaaaaaaa-0000-0000-0000-000000000001')='Ruqaiya', 'profile name from Google-style metadata');
select expect((select display_name from profiles where id='bbbbbbbb-0000-0000-0000-000000000002')='husband', 'profile name from email');
select expect((select is_guest and display_name='Guest' from profiles where id='dddddddd-0000-0000-0000-000000000004'), 'guest profile');

-- Signed-out visitor
set role anon;
select expect_error('select * from recipes', 'anon cannot read recipes');
select expect_error('select * from profiles', 'anon cannot read profiles');
select expect_error('select create_family(''X'')', 'anon cannot run actions');
reset role;

-- A makes a family and invite, adds a recipe, plans it
set role authenticated; select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
select set_config('t.fam', create_family('The Electricwala Family')::text, false);
select expect((select count(*) from families)=1, 'A sees own family');
select expect((select role from family_members where user_id=auth.uid())='owner', 'A is owner');
select set_config('t.code', create_invite(current_setting('t.fam')::uuid), false);
insert into recipes (family_id, created_by, title, servings, ingredients, steps)
  values (current_setting('t.fam')::uuid, auth.uid(), 'Dal', 4, '[{"name":"Toor dal","qty":250,"unit":"g","category":"Pantry"}]', '["Boil"]');
select set_config('t.rec', (select id::text from recipes where title='Dal'), false);
select expect_error($$insert into recipes (family_id, created_by, title) values (current_setting('t.fam')::uuid, 'bbbbbbbb-0000-0000-0000-000000000002', 'Fake')$$, 'cannot add a recipe as someone else');
insert into planned_meals (planner_id, day, slot, recipe_id, servings) values (my_planner_id(), '2026-12-21', 'main', current_setting('t.rec')::uuid, 4);
insert into grocery_marks (planner_id, week_start, item_key, done) values (my_planner_id(), '2026-12-21', 'toor dal|g', true);
select expect_error($$update profiles set is_guest = true where id = auth.uid()$$, 'cannot change is_guest');
update profiles set display_name = 'Ruqaiya E' where id = auth.uid();
select expect((select display_name from profiles where id=auth.uid())='Ruqaiya E', 'can rename self');
reset role;

-- C, a stranger, sees nothing of A's
set role authenticated; select set_config('request.jwt.claim.sub','cccccccc-0000-0000-0000-000000000003',false);
select expect((select count(*) from families)=0, 'stranger sees no families');
select expect((select count(*) from recipes)=0, 'stranger sees no recipes');
select expect((select count(*) from planned_meals)=0, 'stranger sees no planned meals');
select expect((select count(*) from family_invites)=0, 'stranger sees no invites');
select expect((select count(*) from profiles)=1, 'stranger sees only own profile');
select expect_error($$insert into recipes (family_id, created_by, title) values (current_setting('t.fam')::uuid, auth.uid(), 'Spam')$$, 'stranger cannot add to A family');
select expect_error($$insert into planned_meals (planner_id, day, slot, recipe_id, servings) values (my_planner_id(), '2026-12-22', 'main', current_setting('t.rec')::uuid, 2)$$, 'stranger cannot plan A recipe');
select expect_error($$insert into sync_requests (from_user, to_user) values (auth.uid(), 'aaaaaaaa-0000-0000-0000-000000000001')$$, 'stranger cannot ask A to sync');
select expect_error($$select join_family('nope')$$, 'bad invite code refused');
update recipes set title='hacked' where id = current_setting('t.rec')::uuid;
delete from planned_meals;
reset role;
select expect((select title from recipes where id=current_setting('t.rec')::uuid)='Dal', 'stranger update changed nothing');
select expect((select count(*) from planned_meals)=1, 'stranger delete changed nothing');

-- B joins with the invite
set role authenticated; select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',false);
select join_family(current_setting('t.code'));
select expect((select count(*) from recipes)=1, 'B sees family recipe after joining');
select expect((select count(*) from profiles)=2, 'B sees own and A profile');
update recipes set title='B edit' where id = current_setting('t.rec')::uuid;
delete from recipes where id = current_setting('t.rec')::uuid;
insert into recipe_comments (recipe_id, author_id, body) values (current_setting('t.rec')::uuid, auth.uid(), 'Add more garlic next time');
select expect_error($$select create_invite(current_setting('t.fam')::uuid)$$, 'non-owner cannot invite');
insert into recipes (family_id, created_by, title, servings) values (current_setting('t.fam')::uuid, auth.uid(), 'Poha', 3);
insert into planned_meals (planner_id, day, slot, recipe_id, servings) select my_planner_id(), '2026-12-21', 'main', id, 3 from recipes where title='Poha';
insert into planned_meals (planner_id, day, slot, recipe_id, servings) select my_planner_id(), '2026-12-22', 'breakfast', id, 3 from recipes where title='Poha';
insert into sync_requests (from_user, to_user) values (auth.uid(), 'aaaaaaaa-0000-0000-0000-000000000001');
select expect_error($$insert into sync_requests (from_user, to_user) values (auth.uid(), 'aaaaaaaa-0000-0000-0000-000000000001')$$, 'only one open request per pair');
reset role;
select expect((select title from recipes where id=current_setting('t.rec')::uuid)='Dal', 'B cannot edit A recipe');
select expect((select count(*) from recipes where id=current_setting('t.rec')::uuid)=1, 'B cannot delete A recipe');
select expect((select count(*) from recipe_comments)=1, 'B can comment');

-- A comments rules, then accepts sync with "combine"
set role authenticated; select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
update recipe_comments set body='edited by A';
delete from recipe_comments;
select set_config('t.req', (select id::text from sync_requests limit 1), false);
select expect_error($$select accept_sync(current_setting('t.req')::uuid, 'everything')$$, 'bad sync choice refused');
select accept_sync(current_setting('t.req')::uuid, 'combine');
select expect((select count(*) from planner_members)=2, 'A sees both on shared planner');
select expect((select count(*) from planned_meals)=2, 'combine: 2 meals (clash kept A)');
select expect((select r.title from planned_meals p join recipes r on r.id=p.recipe_id where day='2026-12-21' and slot='main')='Dal', 'combine: A keeps own meal in clash');
select expect((select count(*) from grocery_marks)=1, 'combine: grocery marks carried over');
reset role;
select expect((select body from recipe_comments limit 1)='Add more garlic next time', 'A cannot edit or delete B comment');
select expect((select count(distinct planner_id) from planner_members where user_id in ('aaaaaaaa-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000002'))=1, 'A and B share one planner');
select expect((select count(*) from planners)=4-1, 'old planner removed');

-- B sees shared meals, then stops syncing
set role authenticated; select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',false);
select expect((select count(*) from planned_meals)=2, 'B sees shared meals');
select expect_error($$select accept_sync(current_setting('t.req')::uuid, 'mine')$$, 'accepted request cannot be reused');
select leave_sync();
select expect((select count(*) from planned_meals)=2, 'after unsync B keeps a copy');
select expect((select count(*) from planner_members)=1, 'after unsync B planner is own');
reset role;

-- Guest restrictions
set role authenticated; select set_config('request.jwt.claim.sub','dddddddd-0000-0000-0000-000000000004',false); select set_config('request.jwt.claim.is_anonymous','true',false);
select expect_error($$select create_family('Guest fam')$$, 'guest cannot make a family');
select expect_error($$select join_family(current_setting('t.code'))$$, 'guest cannot join a family');
select expect((select count(*) from recipes)=0, 'guest sees no real recipes');
select set_config('request.jwt.claim.is_anonymous','false',false);
reset role;

-- A leaves the family: B becomes owner; family stays
set role authenticated; select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
select leave_family(current_setting('t.fam')::uuid);
select expect((select count(*) from families)=0, 'A no longer sees the family');
reset role;
select expect((select role from family_members where user_id='bbbbbbbb-0000-0000-0000-000000000002')='owner', 'B promoted to owner');
select expect((select count(*) from planned_meals pm join planner_members m on m.planner_id=pm.planner_id where m.user_id='aaaaaaaa-0000-0000-0000-000000000001')=0, 'A planner cleared of that family recipes');

select (case when ok then 'PASS ' else 'FAIL ' end) || name from results order by n;
select count(*) filter (where ok) || ' passed, ' || count(*) filter (where not ok) || ' failed' from results;
