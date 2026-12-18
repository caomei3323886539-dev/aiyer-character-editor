begin;
create schema astral_match_private;
revoke all on schema astral_match_private from public;
create table astral_match_private.matches(
 id uuid primary key, player uuid not null, snapshot jsonb not null,
 expires timestamptz not null, digest text, receipt jsonb,
 check ((digest is null)=(receipt is null))
);
create index matches_owner on astral_match_private.matches(player,expires);
create table astral_match_private.claims(
 player uuid not null, stage text not null, match_id uuid unique not null references astral_match_private.matches,
 reward jsonb not null, primary key(player,stage)
);
revoke all on all tables in schema astral_match_private from public;
commit;

-- Run once on the isolated acceptance database, after core auth and internal testing.
begin;
create function public.astral_felicia_stage_access()
returns boolean language sql stable security definer set search_path='' as $$
 select exists (
   select 1 from astral_online.accounts a
   join astral_testing_private.members m on m.user_id=a.user_id
   join auth.sessions s on s.user_id=a.user_id
   join auth.users u on u.id=a.user_id
   where a.user_id=(select auth.uid()) and a.status='active'
   and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,true)
   and s.id::text=(select auth.jwt()->>'session_id')
   and (s.not_after is null or s.not_after>statement_timestamp())
 )
$$;
revoke all on function public.astral_felicia_stage_access() from public,anon,authenticated,service_role;
grant execute on function public.astral_felicia_stage_access() to authenticated;
notify pgrst,'reload schema';
commit;
