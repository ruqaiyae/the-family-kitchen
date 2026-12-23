-- Connected app tests: Muse can add drafts and ask about posts, and nothing else.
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
insert into auth.users (id, is_anonymous) values ('dddddddd-0000-0000-0000-000000000004', true);

-- A uses the site: a family, a recipe, a comment, a planned meal, a tick, a draft, a saved post
set role authenticated; select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
select set_config('t.fam', create_family('A Family')::text, false);
insert into recipes (family_id, created_by, title) values (current_setting('t.fam')::uuid, auth.uid(), 'Dal');
select set_config('t.rec', (select id::text from recipes limit 1), false);
insert into recipe_comments (recipe_id, author_id, body) values (current_setting('t.rec')::uuid, auth.uid(), 'Nice');
insert into planned_meals (planner_id, day, slot, recipe_id, servings) values (my_planner_id(), '2026-12-22', 'main', current_setting('t.rec')::uuid, 4);
insert into grocery_marks (planner_id, week_start, item_key, done) values (my_planner_id(), '2026-12-21', 'x', true);
insert into recipe_drafts (source_kind, source_url, title) values ('muse', 'https://www.instagram.com/p/WAITING', 'Waiting');
insert into imported_sources (source_url) values ('https://www.instagram.com/p/SAVED');
select set_config('t.draft', (select id::text from recipe_drafts limit 1), false);
select set_config('request.method','DELETE',false), set_config('request.path','/recipes',false);
select check_connected_app();
select expect(not is_connected_app(), 'the site itself is not a connected app, and is not limited');

-- Muse, connected to A's account
select set_config('request.jwt.claim.client_id','99999999-0000-0000-0000-000000000009',false);
select expect(is_connected_app(), 'Muse is a connected app');

-- It can't read anything, in any table
do $$ declare t text; n bigint; begin
  for t in select tablename from pg_tables where schemaname='public' and tablename <> 'results' loop
    begin execute format('select count(*) from public.%I', t) into n; exception when insufficient_privilege then n := 0; end;
    perform expect(n = 0, 'Muse reads nothing from ' || t);
  end loop;
end $$;

-- It can't change anything
select expect_error($$insert into recipes (family_id, created_by, title) values (current_setting('t.fam')::uuid, auth.uid(), 'Sneaky')$$, 'Muse cannot add a recipe');
select expect_error($$insert into recipe_comments (recipe_id, author_id, body) values (current_setting('t.rec')::uuid, auth.uid(), 'Hi')$$, 'Muse cannot comment');
select expect_error($$insert into planned_meals (planner_id, day, slot, recipe_id, servings) values (my_planner_id(), '2026-12-23', 'main', current_setting('t.rec')::uuid, 4)$$, 'Muse cannot plan a meal');
select expect_error($$insert into imported_sources (source_url) values ('https://www.instagram.com/p/OTHER')$$, 'Muse cannot mark a post as added');
select expect_error($$insert into recipe_drafts (source_kind, title) values ('text', 'x')$$, 'Muse cannot add other kinds of draft');
select expect_error($$insert into recipe_drafts (user_id, source_kind) values ('bbbbbbbb-0000-0000-0000-000000000002','muse')$$, 'Muse cannot add a draft for someone else');
update recipes set title='Changed'; delete from recipes; update recipe_comments set body='Changed'; delete from recipe_comments;
delete from planned_meals; update grocery_marks set done=false; update families set name='Changed'; delete from families;
update profiles set display_name='Changed'; update recipe_drafts set title='Changed'; delete from recipe_drafts; delete from imported_sources;

-- It can do its two jobs
insert into recipe_drafts (source_kind, source_url, title) values ('muse', 'https://www.instagram.com/p/NEWONE', 'From Muse');
select expect((select array_agg(k order by k) from known_posts(array['https://www.instagram.com/p/SAVED','https://www.instagram.com/p/WAITING','https://www.instagram.com/p/UNSEEN']) k)
  = array['https://www.instagram.com/p/SAVED','https://www.instagram.com/p/WAITING'], 'Muse can ask which posts are already added');

-- Requests to the database's web address
create or replace function pg_temp.ask(m text, p text) returns text language sql as $$ select set_config('request.method',m,false) || set_config('request.path',p,false) $$;
select pg_temp.ask('POST','/recipe_drafts'); select check_connected_app();
select pg_temp.ask('POST','/rpc/known_posts'); select check_connected_app();
select pg_temp.ask('POST','/rest/v1/rpc/my_draft_count'); select check_connected_app();
select pg_temp.ask('POST','/rpc/save_imports'); select check_connected_app();
select expect(true, 'the four allowed requests go through');
do $$ declare r text[]; begin
  foreach r slice 1 in array array[['GET','/recipe_drafts'],['DELETE','/recipe_drafts'],['PATCH','/recipe_drafts'],['GET','/recipes'],['POST','/recipes'],
    ['POST','/rpc/leave_family'],['POST','/rpc/save_draft'],['GET','/rpc/save_imports'],['POST','/muse_family'],['POST','/rpc/create_invite'],['POST','/rpc/join_family'],['POST','/rpc/claim_ai_import'],
    ['POST','/rpc/accept_sync'],['POST','/rpc/graphql'],['GET','/rpc/known_posts'],['GET','/'],['','']] loop
    perform pg_temp.ask(r[1], r[2]);
    perform expect_error('select public.check_connected_app()', 'refused: ' || r[1] || ' ' || r[2]);
  end loop;
end $$;

-- Back on the site: everything is as it was, plus one draft
select set_config('request.jwt.claim.client_id','',false);
select expect((select title from recipes)='Dal', 'the recipe is untouched');
select expect((select body from recipe_comments)='Nice', 'the comment is untouched');
select expect((select count(*) from planned_meals)=1 and (select done from grocery_marks), 'the planner and grocery list are untouched');
select expect((select name from families)='A Family', 'the family is untouched');
select expect((select display_name from profiles where id=auth.uid())='a', 'the name is untouched');
select expect((select array_agg(title order by title) from recipe_drafts)=array['From Muse','Waiting'], 'drafts are untouched, plus the new one from Muse');
select expect((select count(*) from imported_sources)=1, 'the list of added posts is untouched');

-- Someone else can't ask about A's posts
select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',false);
select expect((select count(*) from known_posts(array['https://www.instagram.com/p/SAVED']))=0, 'B learns nothing about A''s posts');

-- An app can't act for a guest
select set_config('request.jwt.claim.sub','dddddddd-0000-0000-0000-000000000004',false), set_config('request.jwt.claim.is_anonymous','true',false),
  set_config('request.jwt.claim.client_id','99999999-0000-0000-0000-000000000009',false);
select expect_error($$insert into recipe_drafts (source_kind, title) values ('muse','x')$$, 'no connected apps for guests');
reset role;

set role anon; select expect_error($$select known_posts(array['x'])$$, 'signed-out visitors cannot ask about posts'); reset role;
select expect((select count(*) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r' and c.relname not in ('results','recipe_drafts')
  and not exists (select 1 from pg_policy p where p.polrelid=c.oid and p.polname='Not for connected apps'))=0, 'every table has the rule for connected apps');

select case when ok then 'PASS ' else 'FAIL ' end || name from public.results order by n;
select count(*) filter (where ok) || ' passed, ' || count(*) filter (where not ok) || ' failed' from public.results;
