-- Imported recipes go straight into the right family's book, and nowhere else.
-- Run with supabase/tests/run-local.sh. Every line should start with PASS.
\set QUIET on
create table public.results (n serial, name text, ok boolean);
grant insert, select on public.results to anon, authenticated; grant usage on sequence public.results_n_seq to anon, authenticated;
create function public.expect(ok boolean, name text) returns void language sql as $$ insert into public.results(name, ok) values (name, coalesce(ok,false)) $$;
create function public.expect_error(stmt text, name text) returns void language plpgsql as $$
begin execute stmt; insert into public.results(name, ok) values (name, false);
exception when others then insert into public.results(name, ok) values (name, true); end $$;
grant execute on function public.expect(boolean,text), public.expect_error(text,text) to anon, authenticated;

insert into auth.users (id, email) values
 ('aaaaaaaa-0000-0000-0000-000000000001','a@example.test'),
 ('bbbbbbbb-0000-0000-0000-000000000002','b@example.test');
create function public.muse(titles text[]) returns void language sql as $$
  insert into recipe_drafts (source_kind, source_url, title, incomplete, missing_note)
  select 'muse', 'https://www.instagram.com/p/' || md5(coalesce(t, 'none') || random()), t, true, 'Not in the source: the total time.' from unnest(titles) t $$;
create function public.as_app(yes boolean) returns void language sql as $$ select set_config('request.jwt.claim.client_id', case when yes then '99999999-0000-0000-0000-000000000009' else '' end, false) $$;
grant execute on function public.muse(text[]), public.as_app(boolean) to authenticated;

-- B has a family of their own
set role authenticated; select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',false);
select set_config('t.bfam', create_family('B Family')::text, false);

-- A has no family yet: everything waits
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
select as_app(true); select muse(array['Early']);
select expect(save_imports() = '{"saved":0,"why":"no_family","waiting":1}', 'with no family, recipes wait');

-- One family: straight in, except a recipe with no name and drafts from elsewhere
select as_app(false); select set_config('t.one', create_family('One')::text, false);
insert into recipe_drafts (source_kind, title) values ('text', 'Pasted text');
select as_app(true); select muse(array['Dal', null, ' ']);
select expect(save_imports() = '{"saved":2,"why":null,"waiting":2}', 'one family: named recipes are saved, unnamed ones wait');
select as_app(false);
select expect((select array_agg(title order by title) from recipes where family_id = current_setting('t.one')::uuid) = array['Dal','Early'], 'they are in the family book');
select expect((select bool_and(created_by = auth.uid() and incomplete and missing_note is not null) from recipes), 'as mine, still marked incomplete');
select expect((select count(*) from imported_sources) = 2, 'their posts are remembered');
select expect((select count(*) from recipe_drafts where title = 'Pasted text') = 1, 'other drafts still wait for review');
delete from recipe_drafts;
insert into recipe_drafts (source_kind, title) values ('photo', 'From a photo'), ('text', 'Left alone'), ('link', null);
select set_config('t.r', save_imports(array(select id from recipe_drafts where title is distinct from 'Left alone'), current_setting('t.one')::uuid)::text, false);
select expect(current_setting('t.r')::jsonb ->> 'saved' = '1' and current_setting('t.r')::jsonb ->> 'waiting' = '1', 'any kind of import is saved, and one with no name waits');
select expect((select title from recipes where id = (current_setting('t.r')::jsonb -> 'recipes' ->> 0)::uuid) = 'From a photo', 'and the site is told which recipe it became');
select expect((select count(*) from recipe_drafts where title = 'Left alone') = 1, 'drafts not named are left alone');
select set_config('t.ids', (select id::text from recipe_drafts where title = 'Left alone'), false);
select as_app(true);
select expect(save_imports(array[current_setting('t.ids')::uuid]) = '{"saved":0,"why":null,"waiting":0}', 'an app cannot save drafts from elsewhere, and is told only numbers');
select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',false); select as_app(false);
select expect(save_imports(array[current_setting('t.ids')::uuid]) ->> 'saved' = '0', 'B cannot save a draft of A''s');
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
delete from recipe_drafts;

-- Two families: nothing is saved until A chooses, and an app can't choose
select set_config('t.two', create_family('Two')::text, false);
select as_app(true); select muse(array['Which']);
select expect(save_imports() ->> 'why' = 'choose_family', 'two families: recipes wait until one is chosen');
select expect(save_imports(null, current_setting('t.two')::uuid) ->> 'saved' = '0', 'an app cannot name the family');
select expect_error($$insert into muse_family (family_id) values (current_setting('t.two')::uuid)$$, 'an app cannot make the choice');
select as_app(false);
select expect_error($$insert into muse_family (family_id) values (current_setting('t.bfam')::uuid)$$, 'cannot choose a family I am not in');
select expect_error($$insert into muse_family (user_id, family_id) values ('bbbbbbbb-0000-0000-0000-000000000002', current_setting('t.two')::uuid)$$, 'cannot choose for someone else');
insert into muse_family (family_id) values (current_setting('t.two')::uuid);
select expect_error($$update muse_family set family_id = current_setting('t.bfam')::uuid$$, 'cannot switch to a family I am not in');
select as_app(true);
select expect(save_imports() ->> 'saved' = '1', 'after choosing, they go in');
select as_app(false);
select expect((select family_id from recipes where title = 'Which') = current_setting('t.two')::uuid, 'to the chosen family');
select muse(array['Named']);
select expect(save_imports(null, current_setting('t.one')::uuid) ->> 'saved' = '1', 'on the site, I can name the family');
select expect((select family_id from recipes where title = 'Named') = current_setting('t.one')::uuid, 'and it goes there');
select muse(array['Stray']);
select expect_error($$select save_imports(null, current_setting('t.bfam')::uuid)$$, 'not a family I am not in');

-- B sees none of it, and can't save A's drafts
select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',false);
select expect((select count(*) from muse_family) = 0, 'B cannot see the choice');
select expect(save_imports() = '{"saved":0,"why":null,"waiting":0,"recipes":[]}' and (select count(*) from recipes) = 0, 'B saves nothing of A''s');

-- At most 300 a day
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
delete from recipe_drafts;
select muse(array(select 'R' || g from generate_series(1, 299) g));
select expect((select (r ->> 'saved')::int + 5 = 300 and r ->> 'why' = 'daily_limit' and (r ->> 'waiting')::int = 4 from save_imports() r), 'the day''s limit holds and the rest wait');
select expect(save_imports() ->> 'saved' = '0', 'and nothing more goes in');
reset role;
set role anon; select expect_error('select save_imports()', 'signed-out visitors cannot'); reset role;

select case when ok then 'PASS ' else 'FAIL ' end || name from public.results order by n;
select count(*) filter (where ok) || ' passed, ' || count(*) filter (where not ok) || ' failed' from public.results;
