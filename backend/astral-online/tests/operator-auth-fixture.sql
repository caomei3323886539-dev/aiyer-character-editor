-- CI-only Auth session and MFA shape. No real auth user.
alter table auth.users add column email_confirmed_at timestamptz,add column is_anonymous boolean not null default false;
create table auth.sessions(id uuid primary key,user_id uuid references auth.users,aal text,not_after timestamptz);
create table auth.mfa_factors(id uuid primary key,user_id uuid references auth.users,factor_type text,status text);
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb) $$;
grant execute on function auth.jwt() to authenticated;
