-- STA V1.1. Production calendar is scoped to stamina.
begin;
create schema astral_sta_private;
revoke all on schema astral_sta_private from public, anon, authenticated, service_role;

create table astral_sta_private.balance (
  user_id uuid primary key references astral_online.accounts(user_id) on delete cascade,
  amount integer not null default 240 check (amount between 0 and 999),
  reserve integer not null default 0 check (reserve between 0 and 720),
  rewarded_level integer not null default 1 check (rewarded_level between 1 and 42),
  anchor timestamptz not null
);

create table astral_sta_private.actions (
  user_id uuid not null references astral_sta_private.balance(user_id) on delete cascade,
  request_id uuid not null,
  action text not null,
  quantity integer,
  game_day date not null,
  primary key (user_id, request_id)
);
create index on astral_sta_private.actions(user_id, game_day, action);

create table astral_sta_private.battles (
  user_id uuid not null references astral_sta_private.balance(user_id) on delete cascade,
  battle_id uuid not null,
  kind text not null,
  cost integer not null check (cost between 0 and 30),
  state text not null check (state in ('pending','settled','cancelled')),
  expires_at timestamptz not null,
  primary key (user_id, battle_id)
);
create index on astral_sta_private.battles(user_id, expires_at) where state='pending';

create function astral_sta_private.time_zone()
returns text language sql immutable set search_path='' as $$ select 'Asia/Shanghai'::text $$;

create table astral_sta_private.supplement_types (
  tier integer primary key,
  name text not null unique,
  restore integer not null check (restore>0)
);
insert into astral_sta_private.supplement_types values
 (1,'初级活力补充剂',30),(2,'中级活力补充剂',60),(3,'高级活力补充剂',120);

-- Dedicated account inventory preserves the established 13-material AMI contract.
create table astral_sta_private.supplements (
  user_id uuid not null references astral_online.accounts(user_id) on delete cascade,
  tier integer not null references astral_sta_private.supplement_types(tier),
  amount integer not null check (amount>=0),
  primary key(user_id,tier)
);
create table astral_sta_private.supplement_grants (
  user_id uuid not null references astral_online.accounts(user_id) on delete cascade,
  event_id uuid not null,
  tier integer not null references astral_sta_private.supplement_types(tier),
  amount integer not null check (amount>0),
  primary key(user_id,event_id)
);
create function public.astral_grant_stamina_supplement(p_user uuid,p_event uuid,p_tier integer,p_amount integer)
returns void language plpgsql security definer set search_path='' as $$
declare prior astral_sta_private.supplement_grants;
begin
  if p_event is null or p_amount is null or p_amount not between 1 and 999
     or not exists(select 1 from astral_sta_private.supplement_types where tier=p_tier) then
    raise exception 'STA_INVALID_SUPPLEMENT_GRANT' using errcode='22023';
  end if;
  perform 1 from astral_online.accounts where user_id=p_user and status='active' for update;
  if not found then raise exception 'ACCOUNT_INACTIVE' using errcode='42501'; end if;
  select * into prior from astral_sta_private.supplement_grants where user_id=p_user and event_id=p_event;
  if found then
    if prior.tier<>p_tier or prior.amount<>p_amount then raise exception 'STA_REQUEST_CONFLICT' using errcode='22023'; end if;
    return;
  end if;
  insert into astral_sta_private.supplement_grants values(p_user,p_event,p_tier,p_amount);
  insert into astral_sta_private.supplements as stock values(p_user,p_tier,p_amount)
    on conflict(user_id,tier) do update set amount=stock.amount+excluded.amount;
end;
$$;
revoke all on function public.astral_grant_stamina_supplement(uuid,uuid,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.astral_grant_stamina_supplement(uuid,uuid,integer,integer) to service_role;

-- Caller must hold an exclusive lock on the account row.
create function astral_sta_private.sync_balance(actor uuid, at_time timestamptz)
returns astral_sta_private.balance language plpgsql set search_path='' as $$
declare
  b astral_sta_private.balance;
  ticks integer;
  reached integer;
  refill_levels integer;
begin
  insert into astral_sta_private.balance(user_id,anchor) values(actor,at_time)
  on conflict do nothing;
  select * into strict b from astral_sta_private.balance where user_id=actor;
  if b.amount<240 then
    ticks:=least(240-b.amount,greatest(0,floor(extract(epoch from at_time-b.anchor)/360)));
    b.amount:=b.amount+ticks;
    b.anchor:=b.anchor+ticks*interval '6 minutes';
  end if;
  if b.amount>=240 then
    ticks:=least(720-b.reserve,greatest(0,floor(extract(epoch from at_time-b.anchor)/720)));
    b.reserve:=b.reserve+ticks;
    b.anchor:=case when b.reserve=720 then at_time else b.anchor+ticks*interval '12 minutes' end;
  end if;
  select max(level) into reached from astral_aal_private.levels
    where total_exp<=coalesce((select xp from astral_aal_private.progress where user_id=actor),0);
  refill_levels:=least(greatest(reached-b.rewarded_level,0),(999-b.amount)/60);
  if refill_levels>0 then
    if b.amount<240 and b.amount+refill_levels*60>=240 then b.anchor:=at_time; end if;
    b.amount:=b.amount+refill_levels*60;
    b.rewarded_level:=b.rewarded_level+refill_levels;
  end if;
  update astral_sta_private.balance set amount=b.amount,reserve=b.reserve,anchor=b.anchor,
    rewarded_level=b.rewarded_level where user_id=actor;
  return b;
end;
$$;

create function public.astral_stamina(p_action text default 'read',p_request uuid default null,p_quantity integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid();
  at_time timestamptz;
  local_time timestamp;
  active_day date;
  hour integer;
  b astral_sta_private.balance;
  prior astral_sta_private.actions;
  bought integer;
  held integer;
  noon_claimed boolean;
  evening_claimed boolean;
  increase integer;
  prices integer[]:=array[30,30,60,60,100,100];
begin
  perform 1 from astral_online.accounts where user_id=actor and status='active' for update;
  if not found then raise exception 'ACCOUNT_INACTIVE' using errcode='42501'; end if;
  at_time:=clock_timestamp();
  local_time:=at_time at time zone astral_sta_private.time_zone();
  active_day:=(local_time-interval '4 hours')::date;
  hour:=extract(hour from local_time);
  b:=astral_sta_private.sync_balance(actor,at_time);
  select count(*) filter(where action='purchase'),coalesce(bool_or(action='noon'),false),
    coalesce(bool_or(action='evening'),false) into bought,noon_claimed,evening_claimed
  from astral_sta_private.actions where user_id=actor and actions.game_day=active_day;
  if p_action is distinct from 'read' then
    if p_request is null or p_action is null or p_action not in ('purchase','noon','evening','withdraw','supplement')
      or (p_action='supplement' and (p_quantity is null or p_quantity not between 1 and 3))
      or (p_action='withdraw' and (p_quantity is null or p_quantity not between 1 and 720))
      or (p_action='purchase' and (p_quantity is null or p_quantity not in (30,60,100)))
      or (p_action in ('noon','evening') and p_quantity is not null)
    then raise exception 'STA_INVALID_ACTION' using errcode='22023'; end if;
    select * into prior from astral_sta_private.actions where user_id=actor and request_id=p_request;
    if found then
      if prior.action<>p_action or prior.quantity is distinct from p_quantity then
        raise exception 'STA_REQUEST_CONFLICT' using errcode='22023';
      end if;
    else
      increase:=case p_action when 'purchase' then 120 when 'withdraw' then p_quantity
        when 'supplement' then (select restore from astral_sta_private.supplement_types where tier=p_quantity) else 60 end;
      if b.amount+increase>999 then raise exception 'STA_CAPACITY' using errcode='22023'; end if;
      case p_action
        when 'noon' then
          if noon_claimed or hour between 4 and 11 then raise exception 'STA_SUPPLY_UNAVAILABLE' using errcode='22023'; end if;
          noon_claimed:=true;
        when 'evening' then
          if evening_claimed or hour between 4 and 17 then raise exception 'STA_SUPPLY_UNAVAILABLE' using errcode='22023'; end if;
          evening_claimed:=true;
        when 'withdraw' then
          if b.reserve<p_quantity then raise exception 'STA_RESERVE_INSUFFICIENT' using errcode='22023'; end if;
          if b.reserve=720 then b.anchor:=at_time; end if;
          b.reserve:=b.reserve-p_quantity;
        when 'supplement' then
          update astral_sta_private.supplements set amount=amount-1
          where user_id=actor and tier=p_quantity and amount>0;
          if not found then raise exception 'STA_SUPPLEMENT_INSUFFICIENT' using errcode='22023'; end if;
        when 'purchase' then
          if bought>=6 then raise exception 'STA_PURCHASE_LIMIT' using errcode='22023'; end if;
          if prices[bought+1]<>p_quantity then raise exception 'STA_PRICE_CHANGED' using errcode='22023'; end if;
          perform astral_wallet_private.post_entry(actor,'starstone',-prices[bought+1],'sta:'||p_request,'spend');
          bought:=bought+1;
      end case;
      if b.amount<240 and b.amount+increase>=240 then b.anchor:=at_time; end if;
      b.amount:=b.amount+increase;
      insert into astral_sta_private.actions values(actor,p_request,p_action,p_quantity,active_day);
      update astral_sta_private.balance set amount=b.amount,reserve=b.reserve,anchor=b.anchor where user_id=actor;
    end if;
  end if;
  select coalesce(sum(cost),0) into held from astral_sta_private.battles
  where user_id=actor and state='pending' and expires_at>at_time;
  return jsonb_build_object(
    'schemaVersion',1,'user_id',actor,'amount',b.amount,'reserve',b.reserve,'held',held,
    'serverAt',at_time,'timeZone',astral_sta_private.time_zone(),
    'pendingLevelRefills',greatest((select max(level) from astral_aal_private.levels
      where total_exp<=coalesce((select xp from astral_aal_private.progress where user_id=actor),0))-b.rewarded_level,0),
    'supplements',(select jsonb_agg(jsonb_build_object('tier',t.tier,'name',t.name,'restore',t.restore,
      'amount',coalesce(s.amount,0)) order by t.tier)
      from astral_sta_private.supplement_types t left join astral_sta_private.supplements s
      on s.user_id=actor and s.tier=t.tier),'naturalCap',240,'storageCap',999,'reserveCap',720,'purchases',bought,'nextPrice',prices[bought+1],
    'noonAvailable',not noon_claimed and (hour<4 or hour>=12),
    'eveningAvailable',not evening_claimed and (hour<4 or hour>=18),
    'nextAt',case when b.amount<240 then b.anchor+interval '6 minutes'
                  when b.reserve<720 then b.anchor+interval '12 minutes' end);
end;
$$;

-- Call only from a verified, server-owned gameplay transaction. Pending attempts expire after 30 minutes.
create function public.astral_stamina_battle(p_user uuid,p_battle uuid,p_kind text,p_action text)
returns text language plpgsql security definer set search_path='' as $$
declare
  at_time timestamptz;
  b astral_sta_private.balance;
  r astral_sta_private.battles;
  cost integer;
  held integer;
begin
  cost:=case p_kind
    when 'training' then 0 when 'main_first' then 0 when 'challenge' then 0
    when 'hunt' then 10 when 'inmana' then 15 when 'character_exp' then 15 when 'weapon_exp' then 15
    when 'bond_gifts' then 15 when 'character_ascension' then 20 when 'weapon_ascension' then 20
    when 'contract' then 20 when 'magic_gear' then 25 when 'elite_hunt' then 25 when 'boss' then 30
  end;
  if p_battle is null or cost is null or p_action is null or p_action not in ('reserve','settle','cancel') then
    raise exception 'STA_INVALID_BATTLE' using errcode='22023';
  end if;
  perform 1 from astral_online.accounts where user_id=p_user and status='active' for update;
  if not found then raise exception 'ACCOUNT_INACTIVE' using errcode='42501'; end if;
  at_time:=clock_timestamp();
  b:=astral_sta_private.sync_balance(p_user,at_time);
  select * into r from astral_sta_private.battles where user_id=p_user and battle_id=p_battle;
  if found then
    if r.kind<>p_kind then raise exception 'STA_BATTLE_CONFLICT' using errcode='22023'; end if;
    if r.state<>'pending' then return r.state; end if;
    if r.expires_at<=at_time or p_action='cancel' then
      update astral_sta_private.battles set state='cancelled' where user_id=p_user and battle_id=p_battle;
      return 'cancelled';
    end if;
    if p_action='reserve' then return 'pending'; end if;
    update astral_sta_private.balance set amount=b.amount-r.cost,
      anchor=case when b.amount>=240 and b.amount-r.cost<240 then at_time else b.anchor end
      where user_id=p_user;
    if r.cost>0 then perform public.astral_grant_account_xp(p_user,'stamina',p_battle::text,r.cost*10); end if;
    update astral_sta_private.battles set state='settled' where user_id=p_user and battle_id=p_battle;
    return 'settled';
  end if;
  if p_action<>'reserve' then raise exception 'STA_BATTLE_UNKNOWN' using errcode='22023'; end if;
  select coalesce(sum(battles.cost),0) into held from astral_sta_private.battles
    where user_id=p_user and state='pending' and expires_at>at_time;
  if b.amount-held<cost then raise exception 'STA_INSUFFICIENT' using errcode='22023'; end if;
  insert into astral_sta_private.battles values(p_user,p_battle,p_kind,cost,'pending',at_time+interval '30 minutes');
  return 'pending';
end;
$$;
revoke all on function public.astral_stamina(text,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.astral_stamina(text,uuid,integer) to authenticated;
revoke all on function public.astral_stamina_battle(uuid,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.astral_stamina_battle(uuid,uuid,text,text) to service_role;
notify pgrst,'reload schema';
commit;
