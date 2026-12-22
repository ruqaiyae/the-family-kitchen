-- Dish photo and reward tests. Run with supabase/tests/run-local.sh. Every line should start with PASS.
\set QUIET on
create table public.results (n serial, name text, ok boolean);
grant insert, select on public.results to anon, authenticated; grant usage on sequence public.results_n_seq to anon, authenticated;
create function public.expect(ok boolean, name text) returns void language sql as $$ insert into public.results(name, ok) values (name, coalesce(ok,false)) $$;
create function public.expect_error(stmt text, name text) returns void language plpgsql as $$
begin execute stmt; insert into public.results(name, ok) values (name, false);
exception when others then insert into public.results(name, ok) values (name, true); end $$;
grant execute on function public.expect(boolean,text), public.expect_error(text,text) to anon, authenticated;
create function pg_temp.be(who text, guest boolean default false, app text default '') returns void language sql as $$
  select set_config('request.jwt.claim.sub', who, false), set_config('request.jwt.claim.is_anonymous', guest::text, false), set_config('request.jwt.claim.client_id', app, false) $$;
-- A photo's address: family, person, and a number for the random part
create function pg_temp.pic(fam text, who text, n int) returns text language sql as $$
  select fam || '/' || who || '/00000000-0000-0000-0000-' || lpad(n::text, 12, '0') || '.jpg' $$;

\set a 'aaaaaaaa-0000-0000-0000-000000000001'
\set b 'bbbbbbbb-0000-0000-0000-000000000002'
\set c 'cccccccc-0000-0000-0000-000000000003'
\set g 'dddddddd-0000-0000-0000-000000000004'
insert into auth.users (id, email) values (:'a','a@example.test'), (:'b','b@example.test'), (:'c','c@example.test');
insert into auth.users (id, is_anonymous) values (:'g', true), ('eeeeeeee-0000-0000-0000-000000000005', true);

-- A and B share a family. C is a stranger.
set role authenticated; select pg_temp.be(:'a');
select create_family('AB') as fam \gset
select create_invite(:'fam') as code \gset
insert into recipes (family_id, created_by, title, cuisine) values (:'fam', :'a', 'Dal', 'Indian') returning id as dal \gset
insert into recipes (family_id, created_by, title, image_path) values (:'fam', :'a', 'Pie', 'sample/apple-pie') returning id as pie \gset
select pg_temp.be(:'b'); select join_family(:'code');
select pg_temp.be(:'c'); select create_family('C') as cfam \gset

-- Uploading
select pg_temp.be(:'b');
insert into storage.objects (bucket_id, name) values ('dish-photos', pg_temp.pic(:'fam', :'b', 1));
select expect((select count(*) from storage.objects)=1, 'a member can add a photo and see it');
select expect_error(format('insert into storage.objects (bucket_id, name) values (''dish-photos'', %L)', pg_temp.pic(:'fam', :'a', 2)), 'nobody can add a photo under another name');
select expect_error(format('insert into storage.objects (bucket_id, name) values (''dish-photos'', %L)', pg_temp.pic(:'cfam', :'b', 2)), 'nobody can add a photo to a family they are not in');
select expect_error(format('insert into storage.objects (bucket_id, name) values (''dish-photos'', %L)', :'fam' || '/' || :'b' || '/evil.html'), 'only .jpg files with a random name');
select pg_temp.be(:'a');
select expect((select count(*) from storage.objects)=0, 'a photo not attached to a dish is seen only by its owner');

-- Logging dishes
select pg_temp.be(:'b');
select log_dish(:'dal', current_date, pg_temp.pic(:'fam', :'b', 1)) as bdish \gset
select expect((select cover_dish from recipes where id=:'dal')=:'bdish', 'the first photo becomes the cover');
select expect((select title || '|' || cuisine from cooked_dishes)='Dal|Indian', 'the log keeps the title and cuisine');
select expect_error(format('select log_dish(%L, current_date)', :'dal'), 'the same dish cannot be logged twice in a day');
select expect_error(format('select log_dish(%L, current_date + 2)', :'dal'), 'no dishes from the future');
select expect_error(format('select log_dish(%L, current_date - 31)', :'dal'), 'no dishes from over 30 days ago');
select expect_error(format('select log_dish(%L, current_date - 1, %L)', :'dal', pg_temp.pic(:'fam', :'b', 1)), 'one photo cannot count for two dishes');
select expect_error(format('select log_dish(%L, current_date - 1, %L)', :'dal', pg_temp.pic(:'fam', :'b', 9)), 'a photo that was never uploaded does not count');
select expect_error(format('insert into cooked_dishes (family_id, recipe_id, cook_id, title, cooked_on) values (%L,%L,%L,''x'',current_date)', :'fam', :'dal', :'b'), 'dishes cannot be written directly');
select expect_error('update cooked_dishes set photo_path = ''x''', 'dishes cannot be changed directly');
select log_dish(:'dal', current_date - 1) as bplain \gset
select expect(:'bplain' <> '', 'a dish can be logged without a photo');

select pg_temp.be(:'a');
select expect((select count(*) from storage.objects)=1, 'the family sees the photo');
insert into storage.objects (bucket_id, name) values ('dish-photos', pg_temp.pic(:'fam', :'a', 1)), ('dish-photos', pg_temp.pic(:'fam', :'a', 2)), ('dish-photos', pg_temp.pic(:'fam', :'a', 3));
select expect_error(format('select add_dish_photo(%L, %L)', :'bplain', pg_temp.pic(:'fam', :'a', 1)), 'nobody can add a photo to another person''s dish');
select log_dish(:'dal', current_date) as adish \gset
select add_dish_photo(:'adish', pg_temp.pic(:'fam', :'a', 1));
select expect((select photo_path is not null from cooked_dishes where id=:'adish'), 'a photo can be added later');
select expect_error(format('select add_dish_photo(%L, %L)', :'adish', pg_temp.pic(:'fam', :'a', 2)), 'a dish keeps the photo it has');
select expect((select cover_dish from recipes where id=:'dal')=:'bdish', 'a second photo does not replace the cover');
select log_dish(:'pie', current_date, pg_temp.pic(:'fam', :'a', 2)) as apie \gset
select expect((select cover_dish from recipes where id=:'pie') is null, 'a recipe that has a picture keeps it');

-- Choosing the cover
update recipes set cover_dish=:'adish' where id=:'dal';
select expect((select cover_dish from recipes where id=:'dal')=:'adish', 'the author can choose another photo');
select expect_error(format('update recipes set cover_dish=%L where id=%L', :'apie', :'dal'), 'a cover must be a photo of the same recipe');
select expect_error(format('update recipes set cover_dish=%L where id=%L', :'bplain', :'dal'), 'a dish without a photo cannot be the cover');
select pg_temp.be(:'b');
update recipes set cover_dish=:'bdish' where id=:'dal';
select expect((select cover_dish from recipes where id=:'dal')=:'adish', 'only the author can choose the cover');

-- Deleting
delete from cooked_dishes where id=:'adish'; delete from storage.objects where name like '%' || :'a' || '%';
select expect((select count(*) from cooked_dishes where id=:'adish')=1 and (select count(*) from storage.objects where name=pg_temp.pic(:'fam', :'a', 1))=1, 'nobody can delete another person''s dish or photo');
select pg_temp.be(:'a'); delete from cooked_dishes where id=:'adish';
select expect((select cover_dish from recipes where id=:'dal')=:'bdish', 'deleting the cover puts the earliest other photo there');

-- The scoreboard
select expect((select array_agg(name || this_month || all_time order by name) from family_scoreboard(:'fam', current_date))=array['a11','b11'], 'the scoreboard counts only dishes with a photo');
select expect((select last_month from family_scoreboard(:'fam', (current_date + interval '1 month')::date) where name='a')=1, 'last month is counted separately');

-- Strangers, connected apps, signed-out visitors
select pg_temp.be(:'c');
select expect((select count(*) from cooked_dishes)=0 and (select count(*) from storage.objects)=0, 'a stranger sees no dishes and no photos');
select expect_error(format('select * from family_scoreboard(%L, current_date)', :'fam'), 'a stranger cannot see the scoreboard');
select expect_error(format('select log_dish(%L, current_date)', :'dal'), 'a stranger cannot log a dish');
select expect_error('select unused_photos()', 'people cannot list unused photos');
select pg_temp.be(:'a', false, '99999999-0000-0000-0000-000000000009');
select expect((select count(*) from cooked_dishes)=0 and (select count(*) from storage.objects)=0, 'a connected app sees no dishes and no photos');
select expect_error(format('insert into storage.objects (bucket_id, name) values (''dish-photos'', %L)', pg_temp.pic(:'fam', :'a', 8)), 'a connected app cannot add a photo');
reset role; set role anon;
select expect((select count(*) from storage.objects)=0, 'signed-out visitors see no photos');
select expect_error('select * from cooked_dishes', 'signed-out visitors see no dishes');
select expect_error(format('select log_dish(%L, current_date)', :'dal'), 'signed-out visitors cannot log a dish');
reset role;

-- Someone who shares a planner sees the cover, and only that
insert into planned_meals (planner_id, day, slot, recipe_id, servings) select planner_id, current_date, 'main', :'dal', 4 from planner_members where user_id=:'c';
set role authenticated; select pg_temp.be(:'c');
select expect((select array_agg(name) from storage.objects)=array[pg_temp.pic(:'fam', :'b', 1)] and (select count(*) from cooked_dishes)=1, 'a planner partner sees a recipe''s cover and nothing else');

-- Full week: 5 planned mains, all cooked
select pg_temp.be(:'b');
select current_date - 7 - (extract(isodow from current_date)::int - 1) as mon \gset
insert into recipes (family_id, created_by, title) select :'fam', :'b', 'W' || n from generate_series(1,5) n;
insert into planned_meals (planner_id, day, slot, recipe_id, servings) select my_planner_id(), :'mon'::date + substr(title,2)::int - 1, 'main', id, 4 from recipes where title like 'W%';
select log_dish(id, :'mon'::date + 2) from recipes where title in ('W1','W2','W3','W4');
select expect((select count(*) from full_weeks)=0, 'four of five mains is not a full week');
select log_dish(id, :'mon'::date + 6) from recipes where title='W5';
select expect((select week_start from full_weeks)=:'mon'::date, 'cooking every planned main makes a full week');
delete from planned_meals where day = :'mon'::date;
select expect((select count(*) from full_weeks)=1, 'changing the planner later does not take it back');
delete from cooked_dishes where title='W5';
select expect((select count(*) from full_weeks)=0, 'deleting one of its dishes does');
select expect_error('insert into full_weeks values (auth.uid(), ''2026-12-21'')', 'nobody can give themselves a full week');

-- Deleting a recipe keeps the log, without its recipe
select pg_temp.be(:'a'); delete from recipes where id=:'pie';
select expect((select recipe_id is null and title='Pie' from cooked_dishes where id=:'apie'), 'the log outlives a deleted recipe');

-- Daily limit for people
reset role;
insert into storage.objects (bucket_id, name) select 'dish-photos', pg_temp.pic(:'fam', :'a', n) from generate_series(100,126) n;
set role authenticated; select pg_temp.be(:'a');
select expect_error(format('insert into storage.objects (bucket_id, name) values (''dish-photos'', %L)', pg_temp.pic(:'fam', :'a', 200)), 'at most 30 photos a day');

-- Guests: 3 photos, gone with the visit
select pg_temp.be(:'g', true); select start_guest_copy(current_date) as gfam \gset
insert into storage.objects (bucket_id, name) values ('dish-photos', pg_temp.pic(:'gfam', :'g', 1)), ('dish-photos', pg_temp.pic(:'gfam', :'g', 2)), ('dish-photos', pg_temp.pic(:'gfam', :'g', 3));
select expect((select count(*) from storage.objects)=3, 'a guest can add 3 photos');
select expect_error(format('insert into storage.objects (bucket_id, name) values (''dish-photos'', %L)', pg_temp.pic(:'gfam', :'g', 4)), 'but not a fourth');
select log_dish(id, current_date, pg_temp.pic(:'gfam', :'g', 1)) from recipes where sample_key='dal-tadka';
select expect((select cover_dish is not null from recipes where sample_key='dal-tadka'), 'a guest''s photo becomes the cover of a recipe without one');
select expect((select array_agg(name || ' ' || all_time order by name) from family_scoreboard(:'gfam', current_date))=array['Emily 3','Grandma Ruth 4','Guest 1'], 'the sample family is on its scoreboard');
select expect((select count(*) from cooked_dishes d join planned_meals p on p.recipe_id=d.recipe_id and p.day=d.cooked_on where d.placeholder_name is not null)=7, 'every sample dish matches a dinner in the past planner');
select expect((select count(*) from cooked_dishes where placeholder_name is not null and photo_path like 'sample/%')=7, 'every sample dish has its recipe''s photo');
select start_guest_copy(current_date);
select expect((select count(*) from cooked_dishes)=8, 'opening the sample family again adds nothing');
select pg_temp.be('eeeeeeee-0000-0000-0000-000000000005', true); select start_guest_copy(current_date);
select expect((select count(*) from cooked_dishes)=7, 'a second guest gets their own sample dishes, and only theirs');
reset role;
update auth.users set created_at = now() - interval '25 hours' where id=:'g'; select cleanup_guests();
select expect((select count(*) from cooked_dishes where family_id=:'gfam')=0, 'a guest''s dishes go with the guest');
update storage.objects set created_at = now() - interval '2 hours' where name like :'gfam' || '%';
set role service_role;
select set_config('t.unused', (select count(*)::text from public.unused_photos() u where u like :'gfam' || '%'), false);
reset role;
select expect(current_setting('t.unused')='3', 'the clean-up finds the guest''s photo files');
select expect((select count(*) from unused_photos() u join cooked_dishes d on d.photo_path=u)=0, 'and never a photo in use');

-- Leaving, then deleting the whole family
set role authenticated; select pg_temp.be(:'b'); select leave_family(:'fam');
select expect((select count(*) from cooked_dishes where cook_id=auth.uid())>0, 'your own log stays after you leave a family');
select expect((select count(*) from cooked_dishes where cook_id<>auth.uid())=0, 'but not the rest of the family''s');
select pg_temp.be(:'a'); delete from families where id=:'fam';
reset role;
select expect((select count(*) from cooked_dishes where family_id=:'fam')=0 and (select count(*) from recipes where family_id=:'fam')=0, 'deleting a family deletes its recipes and dishes');

select case when ok then 'PASS ' else 'FAIL ' end || name from public.results order by n;
select count(*) filter (where ok) || ' passed, ' || count(*) filter (where not ok) || ' failed' from public.results;
