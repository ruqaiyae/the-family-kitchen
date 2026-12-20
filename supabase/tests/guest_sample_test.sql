-- Guest sample family tests: two guests (G1, G2), a real person (R) and the hourly clean-up.
-- Run with supabase/tests/run-local.sh. Every line of output should start with PASS.
\set QUIET on
create table public.results (n serial, name text, ok boolean);
grant insert, select on public.results to anon, authenticated; grant usage on sequence public.results_n_seq to anon, authenticated;
create function public.expect(ok boolean, name text) returns void language sql as $$ insert into public.results(name, ok) values (name, coalesce(ok,false)) $$;
create function public.expect_error(stmt text, name text) returns void language plpgsql as $$
begin execute stmt; insert into public.results(name, ok) values (name, false);
exception when others then insert into public.results(name, ok) values (name, true); end $$;
grant execute on function public.expect(boolean,text), public.expect_error(text,text) to anon, authenticated;

insert into auth.users (id, is_anonymous) values
 ('11111111-0000-0000-0000-000000000001', true),
 ('22222222-0000-0000-0000-000000000002', true);
insert into auth.users (id, email) values ('33333333-0000-0000-0000-000000000003', 'real@example.test');

select expect((select count(*) from sample_recipes)=28, 'sample has 28 recipes');

-- Signed-out visitors and real accounts can't use the sample
set role anon;
select expect_error($$select start_guest_copy(current_date)$$, 'anon cannot start a guest copy');
select expect_error($$select * from sample_recipes$$, 'anon cannot read the sample');
reset role;
set role authenticated; select set_config('request.jwt.claim.sub','33333333-0000-0000-0000-000000000003',false); select set_config('request.jwt.claim.is_anonymous','false',false);
select expect_error($$select start_guest_copy(current_date)$$, 'real account cannot start a guest copy');
select expect_error($$select * from sample_recipes$$, 'real account cannot read the sample');
reset role;

-- Guest 1 gets the Carter Family
set role authenticated; select set_config('request.jwt.claim.sub','11111111-0000-0000-0000-000000000001',false); select set_config('request.jwt.claim.is_anonymous','true',false);
select expect_error($$select start_guest_copy(current_date + 5)$$, 'far-off date refused');
select set_config('t.fam1', start_guest_copy(current_date)::text, false);
select expect(start_guest_copy(current_date)::text = current_setting('t.fam1'), 'second call returns the same copy');
select expect((select name from families)='The Carter Family', 'guest sees The Carter Family');
select expect((select count(*) from families)=1, 'guest sees exactly one family');
select expect((select role from family_members where user_id = auth.uid())='owner', 'guest is the owner');
select expect((select count(*) from family_members where placeholder_name in ('Emily','Grandma Ruth'))=2, 'Emily and Grandma Ruth are members');
select expect((select count(*) from recipes)=28, 'guest sees 28 recipes');
select expect((select count(*) from recipes where image_path like 'sample/%')=19, '19 recipes have photos');
select expect((select count(*) from recipes where incomplete and qty_check)=1, 'one incomplete recipe')
  from (select true as qty_check) x;
select expect((select placeholder_name from planner_members where placeholder_name is not null)='Ryan', 'planner is synced with Ryan');
select expect((select count(*) from planned_meals)=48, 'all 48 sample meals planned');
select expect((select count(*) from planned_meals where day >= current_date - ((extract(isodow from current_date))::int - 1))=35, '35 meals from this Monday on');
select expect((select count(distinct week_start) from grocery_marks)=3, 'three finished past lists');
select expect((select bool_and(done) from grocery_marks), 'past list items are ticked');
select expect((select count(*) from grocery_marks where week_start = current_date - ((extract(isodow from current_date))::int - 1) - 7 and item_key = 'Mutton, bone-in|g')=1, 'last week list includes mutton');
update recipes set title = 'Guest edit' where sample_key = 'poha';
select expect((select title from recipes where sample_key='poha')='Guest edit', 'guest can edit own copy');
delete from planned_meals;
select expect((select count(*) from planned_meals)=0, 'guest can clear the planner');
select reset_guest_planner(current_date);
select expect((select count(*) from planned_meals)=48, 'reset puts the meals back');
select expect_error($$select create_family('Mine')$$, 'guest still cannot make a real family');
select expect_error($$select * from sample_meals$$, 'guest cannot read the sample tables');
reset role;

-- Guest 2 has a separate copy and can't see guest 1's
set role authenticated; select set_config('request.jwt.claim.sub','22222222-0000-0000-0000-000000000002',false); select set_config('request.jwt.claim.is_anonymous','true',false);
select set_config('t.fam2', start_guest_copy(current_date)::text, false);
select expect(current_setting('t.fam2') <> current_setting('t.fam1'), 'guest 2 gets a different copy');
select expect((select count(*) from families)=1, 'guest 2 sees only own family');
select expect((select count(*) from recipes where title='Guest edit')=0, 'guest 2 does not see guest 1 edits');
select expect((select count(*) from recipes)=28, 'guest 2 sees 28 recipes');
reset role;

-- A real person sees no guest data
set role authenticated; select set_config('request.jwt.claim.sub','33333333-0000-0000-0000-000000000003',false); select set_config('request.jwt.claim.is_anonymous','false',false);
select expect((select count(*) from families)=0, 'real account sees no guest families');
select expect((select count(*) from recipes)=0, 'real account sees no guest recipes');
reset role;

-- Clean-up removes only guests older than 24 hours, and everything they had
update auth.users set created_at = now() - interval '25 hours' where id = '11111111-0000-0000-0000-000000000001';
select cleanup_guests();
select expect((select count(*) from auth.users)=2, 'old guest deleted, others kept');
select expect((select count(*) from families where id = current_setting('t.fam1')::uuid)=0, 'old guest family deleted');
select expect((select count(*) from recipes where family_id = current_setting('t.fam1')::uuid)=0, 'old guest recipes deleted');
select expect((select count(*) from families where id = current_setting('t.fam2')::uuid)=1, 'newer guest family kept');
select expect((select count(*) from planners)=2, 'old guest planner deleted');
select expect((select count(*) from planner_members where placeholder_name='Ryan')=1, 'only the newer Ryan is left');

select (case when ok then 'PASS ' else 'FAIL ' end) || name from results order by n;
select count(*) filter (where ok) || ' passed, ' || count(*) filter (where not ok) || ' failed' from results;
