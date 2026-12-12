-- PostgreSQL test database only. The guard prevents running this bootstrap on Supabase.
do $$begin
 if current_database()<>'ami_disposable' or to_regnamespace('auth') is not null then raise exception 'fresh CI database required';end if;
end$$;
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create schema astral_online;
create function auth.jwt() returns jsonb language sql stable as $$select current_setting('request.jwt.claims',true)::jsonb$$;
create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,is_anonymous boolean);
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
create table astral_online.accounts(user_id uuid primary key,status text);
create table astral_online.characters(character_id text primary key,status text,current_revision int,published_at timestamptz);
create table astral_online.player_characters(user_id uuid,character_id text,level integer,breakthrough integer,primary key(user_id,character_id));
