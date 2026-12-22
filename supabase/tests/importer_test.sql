-- Importer tests: drafts are private, saving needs your own family, links are remembered,
-- and the daily AI limits hold. Run with supabase/tests/run-local.sh. Every line should start with PASS.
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
 ('cccccccc-0000-0000-0000-000000000003','stranger@example.test');
insert into auth.users (id, is_anonymous) values ('dddddddd-0000-0000-0000-000000000004', true);

-- Signed-out visitors can do nothing
set role anon;
select expect_error('select * from recipe_drafts', 'anon cannot read drafts');
select expect_error('select claim_ai_import()', 'anon cannot use an AI import');
reset role;

-- A makes a family and two drafts
set role authenticated; select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
select set_config('t.fam', create_family('A Family')::text, false);
insert into recipe_drafts (source_kind, source_url, source_label, title, ingredients, steps, incomplete, missing_note)
  values ('muse', 'https://www.instagram.com/reel/abc/', '@cook', 'Chana masala',
          '[{"name":"Chickpeas","qty":null,"unit":null,"category":"Pantry"}]', '["Simmer"]', true, 'Quantities weren''t in the post.');
insert into recipe_drafts (source_kind) values ('text');
select set_config('t.draft', (select id::text from recipe_drafts where title='Chana masala'), false);
select set_config('t.untitled', (select id::text from recipe_drafts where title is null), false);
select expect((select count(*) from recipe_drafts)=2, 'A sees own drafts');
select expect((select user_id from recipe_drafts limit 1)=auth.uid(), 'draft belongs to A by default');
select expect_error($$insert into recipe_drafts (user_id, source_kind) values ('cccccccc-0000-0000-0000-000000000003','text')$$, 'cannot make a draft for someone else');
select expect_error($$insert into recipe_drafts (source_kind) values ('video')$$, 'unknown source kind refused');
select expect_error($$update recipe_drafts set user_id = 'cccccccc-0000-0000-0000-000000000003'$$, 'cannot hand a draft to someone else');
update recipe_drafts set servings = 4 where id = current_setting('t.draft')::uuid;
select expect((select servings from recipe_drafts where id = current_setting('t.draft')::uuid)=4, 'A edits own draft');
select expect_error($$select save_draft(current_setting('t.untitled')::uuid, current_setting('t.fam')::uuid)$$, 'draft without a title cannot be saved');
reset role;

-- C, a stranger, can't see, change, save or discard A's drafts, or save into A's family
set role authenticated; select set_config('request.jwt.claim.sub','cccccccc-0000-0000-0000-000000000003',false);
select expect((select count(*) from recipe_drafts)=0, 'stranger sees no drafts');
update recipe_drafts set title = 'hacked';
delete from recipe_drafts;
select expect_error($$select save_draft(current_setting('t.draft')::uuid, current_setting('t.fam')::uuid)$$, 'stranger cannot save A draft');
insert into recipe_drafts (source_kind, title) values ('text', 'Spam');
select expect_error($$select save_draft((select id from recipe_drafts where title='Spam'), current_setting('t.fam')::uuid)$$, 'stranger cannot save into A family');
select expect((select count(*) from imported_sources)=0, 'stranger sees no imported links');
reset role;
select expect((select title from recipe_drafts where id = current_setting('t.draft')::uuid)='Chana masala', 'A draft untouched by stranger');

-- A saves the draft
set role authenticated; select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
select set_config('t.rec', save_draft(current_setting('t.draft')::uuid, current_setting('t.fam')::uuid)::text, false);
select expect((select created_by = auth.uid() and family_id = current_setting('t.fam')::uuid and incomplete and servings = 4
               and missing_note = 'Quantities weren''t in the post.' and source_label = '@cook'
               from recipes where id = current_setting('t.rec')::uuid), 'saved recipe keeps the draft, incomplete note and author');
select expect((select count(*) from recipe_drafts where id = current_setting('t.draft')::uuid)=0, 'draft gone after saving');
select expect((select recipe_id::text from imported_sources where source_url='https://www.instagram.com/reel/abc/')=current_setting('t.rec'), 'link remembered with its recipe');
select expect_error($$update imported_sources set recipe_id = null$$, 'cannot change a remembered link directly');
insert into imported_sources (source_url) values ('https://example.test/soup');
delete from imported_sources where source_url = 'https://example.test/soup';
select expect((select count(*) from imported_sources)=1, 'A can record and forget own links');
delete from recipes where id = current_setting('t.rec')::uuid;
select expect((select recipe_id is null from imported_sources where source_url='https://www.instagram.com/reel/abc/'), 'deleting the recipe keeps the link as imported');
reset role;

-- Daily limits: usage tables are off limits, people get 20, guests 3
set role authenticated; select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
select expect_error('select * from ai_usage_people', 'cannot read usage counts');
select expect_error($$insert into ai_usage_site (day, used) values (current_date, 0)$$, 'cannot reset the site count');
select expect(ai_imports_left()=20, 'person starts with 20');
select expect(claim_ai_import()=19, 'first claim leaves 19');
select claim_ai_import() from generate_series(1, 19);
select expect(ai_imports_left()=0, 'none left after 20');
select expect_error('select claim_ai_import()', 'the 21st is refused');
reset role;
select expect((select used from ai_usage_people where user_id='aaaaaaaa-0000-0000-0000-000000000001')=20, 'refused claim counted nothing for the person');
select expect((select sum(used) from ai_usage_site)=20, 'refused claim counted nothing for the site');

set role authenticated; select set_config('request.jwt.claim.sub','dddddddd-0000-0000-0000-000000000004',false);
select set_config('request.jwt.claim.is_anonymous','true',false);
select expect(ai_imports_left()=3, 'guest starts with 3');
select claim_ai_import() from generate_series(1, 3);
select expect_error('select claim_ai_import()', 'guest 4th is refused');
select set_config('request.jwt.claim.is_anonymous','false',false);
reset role;

-- The site-wide cap: pretend the site has used 199 today
update ai_usage_site set used = 199;
set role authenticated; select set_config('request.jwt.claim.sub','cccccccc-0000-0000-0000-000000000003',false);
select expect(ai_imports_left()=1, 'site cap shows in what is left');
select expect(claim_ai_import()=19, 'the 200th import of the day goes through');
select expect_error('select claim_ai_import()', 'the 201st import of the day is refused');
reset role;
select expect((select used from ai_usage_people where user_id='cccccccc-0000-0000-0000-000000000003')=1, 'site refusal counted nothing for the person');

-- Deleting a person deletes their drafts and links
delete from auth.users where id = 'cccccccc-0000-0000-0000-000000000003';
select expect((select count(*) from recipe_drafts where title='Spam')=0, 'drafts go with the person');

select case when ok then 'PASS ' else 'FAIL ' end || name from results order by n;
select count(*) filter (where ok) || ' passed, ' || count(*) filter (where not ok) || ' failed' from results;
