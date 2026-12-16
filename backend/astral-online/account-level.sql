begin;
create schema astral_aal_private;
revoke all on schema astral_aal_private from public, anon, authenticated, service_role;
create table astral_aal_private.levels (
  level integer primary key check (level between 1 and 42),
  total_exp integer unique not null check (total_exp between 0 and 112200)
);
insert into astral_aal_private.levels values
  (1, 0),
  (2, 100),
  (3, 250),
  (4, 450),
  (5, 700),
  (6, 1000),
  (7, 1350),
  (8, 1750),
  (9, 2200),
  (10, 2700),
  (11, 3300),
  (12, 4000),
  (13, 4800),
  (14, 5700),
  (15, 6700),
  (16, 7800),
  (17, 9000),
  (18, 10300),
  (19, 11700),
  (20, 13200),
  (21, 14900),
  (22, 16800),
  (23, 18900),
  (24, 21200),
  (25, 23700),
  (26, 26400),
  (27, 29300),
  (28, 32400),
  (29, 35700),
  (30, 39200),
  (31, 43000),
  (32, 47200),
  (33, 51800),
  (34, 56800),
  (35, 62200),
  (36, 68000),
  (37, 74200),
  (38, 80800),
  (39, 87800),
  (40, 95200),
  (41, 103200),
  (42, 112200);
create table astral_aal_private.progress (
  user_id uuid primary key references astral_online.accounts (user_id) on delete cascade,
  xp integer not null default 0 check (xp between 0 and 112200)
);
create table astral_aal_private.grants (
  user_id uuid not null references astral_aal_private.progress (user_id) on delete cascade,
  source text not null,
  event_key text not null,
  requested_xp integer not null,
  credited_xp integer not null,
  created_at timestamptz not null default now(),
  primary key (user_id, source, event_key)
);

create function public.astral_account_level()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  total integer;
begin
  if actor is null or not exists (
    select 1 from astral_online.accounts where user_id = actor and status = 'active'
  ) then
    raise exception 'ACCOUNT_INACTIVE' using errcode = '42501';
  end if;
  total := coalesce((select xp from astral_aal_private.progress where user_id = actor), 0);
  return (
    select jsonb_build_object(
      'schemaVersion', 1, 'user_id', actor, 'level', reached.level, 'xp', total,
      'levelStartXp', reached.total_exp, 'nextLevelXp', following.total_exp
    )
    from astral_aal_private.levels reached
    left join astral_aal_private.levels following on following.level = reached.level + 1
    where reached.total_exp <= total
    order by reached.level desc limit 1
  );
end;
$$;

-- Trusted gameplay settlement supplies a canonical key for an already verified event.
create function public.astral_grant_account_xp(
  p_user_id uuid, p_source text, p_event_key text, p_xp integer
)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  total integer;
  credit integer;
  prior astral_aal_private.grants%rowtype;
begin
  if p_source is null or p_source !~ '^[a-z][a-z0-9_]{0,47}$'
     or p_event_key is null or length(trim(p_event_key)) not between 1 and 160
     or p_xp is null or p_xp not between 1 and 112200 then
    raise exception 'AAL_INVALID_GRANT' using errcode = '22023';
  end if;
  perform 1 from astral_online.accounts where user_id = p_user_id and status = 'active' for share;
  if not found then
    raise exception 'ACCOUNT_INACTIVE' using errcode = '42501';
  end if;
  insert into astral_aal_private.progress (user_id) values (p_user_id) on conflict do nothing;
  select xp into total from astral_aal_private.progress where user_id = p_user_id for update;
  select * into prior from astral_aal_private.grants
    where user_id = p_user_id and source = p_source and event_key = p_event_key;
  if found then
    if prior.requested_xp <> p_xp then
      raise exception 'AAL_EVENT_CONFLICT' using errcode = '22023';
    end if;
    return prior.credited_xp;
  end if;
  credit := least(p_xp, 112200 - total);
  insert into astral_aal_private.grants (user_id, source, event_key, requested_xp, credited_xp)
    values (p_user_id, p_source, p_event_key, p_xp, credit);
  update astral_aal_private.progress set xp = total + credit where user_id = p_user_id;
  return credit;
end;
$$;
revoke all on function public.astral_account_level() from public, anon, authenticated, service_role;
grant execute on function public.astral_account_level() to authenticated;
revoke all on function public.astral_grant_account_xp(uuid, text, text, integer) from public, anon, authenticated, service_role;
grant execute on function public.astral_grant_account_xp(uuid, text, text, integer) to service_role;
notify pgrst, 'reload schema';
commit;
