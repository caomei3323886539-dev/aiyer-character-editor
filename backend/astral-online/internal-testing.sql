begin;
create schema astral_testing_private;
revoke all on schema astral_testing_private from public, anon, authenticated, service_role;

create table astral_testing_private.members (
  user_id uuid primary key references astral_online.accounts(user_id) on delete cascade,
  granted_at timestamptz not null default now()
);

create function public.astral_internal_testing()
returns boolean language sql stable security definer set search_path='' as $$
  select exists (
    select 1
    from astral_testing_private.members m
    join astral_online.accounts a using (user_id)
    where m.user_id = (select auth.uid()) and a.status = 'active'
  )
$$;
revoke all on function public.astral_internal_testing() from public, anon, authenticated, service_role;
grant execute on function public.astral_internal_testing() to authenticated;
notify pgrst,'reload schema';
commit;
