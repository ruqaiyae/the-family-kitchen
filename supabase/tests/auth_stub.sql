-- Stand-in for Supabase's auth schema and roles, so the access-rule tests run on a plain local Postgres.
-- Minimal stand-in for Supabase's auth schema and roles
create role anon nologin; create role authenticated nologin; create role authenticator noinherit login; grant anon, authenticated to authenticator;
create schema auth; create schema extensions;
grant usage on schema public, auth to anon, authenticated;
create table auth.users (id uuid primary key, email text, is_anonymous boolean default false, raw_user_meta_data jsonb default '{}', created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('sub', current_setting('request.jwt.claim.sub', true), 'is_anonymous', coalesce(nullif(current_setting('request.jwt.claim.is_anonymous', true),''),'false')::boolean) || case when nullif(current_setting('request.jwt.claim.client_id', true), '') is null then '{}'::jsonb else jsonb_build_object('client_id', current_setting('request.jwt.claim.client_id', true)) end $$;
grant execute on function auth.uid(), auth.jwt() to anon, authenticated;
