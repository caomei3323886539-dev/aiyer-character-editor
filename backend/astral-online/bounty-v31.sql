-- Apply only with the deployed server battle referee. The feature starts closed.
begin;
create schema astral_bounty_private;
revoke all on schema astral_bounty_private from public, anon, authenticated;
create table astral_bounty_private.switch (
 singleton boolean primary key check (singleton),
 enabled boolean not null
);
insert into astral_bounty_private.switch values (true,false);
create table astral_bounty_private.stage (
 direction text not null,
 tier integer not null check (tier between 1 and 3),
 rewards jsonb not null,
 primary key (direction,tier)
);
insert into astral_bounty_private.stage values
 ('character_exp',1,'{"001":6}'::jsonb),
 ('character_exp',2,'{"001":4,"002":3}'::jsonb),
 ('character_exp',3,'{"001":3,"002":4,"003":2}'::jsonb),
 ('weapon_exp',1,'{"006":6}'::jsonb),
 ('weapon_exp',2,'{"006":4,"007":3}'::jsonb),
 ('weapon_exp',3,'{"006":3,"007":4,"008":2}'::jsonb),
 ('contract_exp',1,'{"014":6}'::jsonb),
 ('contract_exp',2,'{"014":4,"015":3}'::jsonb),
 ('contract_exp',3,'{"014":3,"015":4,"016":2}'::jsonb),
 ('character_ascension',1,'{"017":3}'::jsonb),
 ('character_ascension',2,'{"017":2,"018":2}'::jsonb),
 ('character_ascension',3,'{"017":2,"018":3,"019":1}'::jsonb),
 ('weapon_ascension',1,'{"005":3}'::jsonb),
 ('weapon_ascension',2,'{"005":4}'::jsonb),
 ('weapon_ascension',3,'{"005":6}'::jsonb),
 ('magic_gear',1,'{"020":4}'::jsonb),
 ('magic_gear',2,'{"020":7}'::jsonb),
 ('magic_gear',3,'{"020":10}'::jsonb);

alter table astral_game_private.material_balance drop constraint material_balance_material_id_check,
 add constraint material_balance_material_id_check check (material_id ~ '^(00[1-9]|01[0-9]|020)$');
alter table astral_game_private.material_ledger drop constraint material_ledger_material_id_check,
 add constraint material_ledger_material_id_check check (material_id ~ '^(00[1-9]|01[0-9]|020)$');
CREATE OR REPLACE FUNCTION astral_game_private.apply_material_transaction(p_user uuid, p_id uuid, p_reason text, p_changes jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare prior astral_game_private.material_transaction%rowtype; item record; old_amount bigint; new_amount numeric; delta numeric; outcome jsonb:='{}'::jsonb; credit boolean;
begin
 if p_user is null or p_id is null or p_reason is null or p_reason not in ('QUEST_REWARD','BOSS_REWARD','EVENT_REWARD','MAIL_CLAIM','CHARACTER_EXP','CHARACTER_ASCENSION','SKILL_UPGRADE','WEAPON_EXP','WEAPON_ASCENSION','ADMIN_GRANT') or p_changes is null or jsonb_typeof(p_changes)<>'object' or p_changes='{}'::jsonb then raise exception 'AMI_INVALID_TRANSACTION';end if;
 credit:=p_reason in ('QUEST_REWARD','BOSS_REWARD','EVENT_REWARD','MAIL_CLAIM','ADMIN_GRANT');
 -- All inventory mutations must acquire the same account row lock first.
 perform 1 from astral_online.accounts where user_id=p_user and status='active' for update;
 if not found then raise exception 'AMI_ACCOUNT_INACTIVE'; end if;
 -- Serialize retries even if a caller accidentally reuses the UUID across accounts.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_id::text,0));
 select * into prior from astral_game_private.material_transaction where transaction_id=p_id;
 if found then
  if prior.user_id<>p_user or prior.reason<>p_reason or prior.changes<>p_changes then raise exception 'AMI_TRANSACTION_CONFLICT';end if;
  return prior.result;
 end if;
 for item in select key,value from jsonb_each(p_changes) order by key loop
  if item.key !~ '^(00[1-9]|01[0-9]|020)$' or jsonb_typeof(item.value)<>'number' then raise exception 'AMI_INVALID_MATERIAL';end if;
  delta:=(item.value::text)::numeric;
  if delta<>trunc(delta) or delta=0 or abs(delta)>9007199254740991 or (credit and delta<0) or (not credit and delta>0) then raise exception 'AMI_INVALID_DELTA';end if;
  if not credit and not ((p_reason='CHARACTER_EXP' and item.key in ('001','002','003')) or (p_reason='CHARACTER_ASCENSION' and item.key in ('011','012','013')) or (p_reason='SKILL_UPGRADE' and item.key='004') or (p_reason='WEAPON_EXP' and item.key in ('006','007','008')) or (p_reason='WEAPON_ASCENSION' and item.key='005')) then raise exception 'AMI_MATERIAL_USE_DENIED';end if;
  select amount into old_amount from astral_game_private.material_balance where user_id=p_user and material_id=item.key for update;
  old_amount:=coalesce(old_amount,0);new_amount:=old_amount+delta;
  if new_amount<0 then raise exception 'AMI_INSUFFICIENT_MATERIALS';end if;
  if new_amount>9007199254740991 then raise exception 'AMI_BALANCE_OVERFLOW';end if;
  insert into astral_game_private.material_balance(user_id,material_id,amount,updated_at) values(p_user,item.key,new_amount::bigint,now()) on conflict(user_id,material_id) do update set amount=excluded.amount,updated_at=excluded.updated_at;
  insert into astral_game_private.material_ledger(transaction_id,user_id,material_id,reason,before_amount,after_amount) values(p_id,p_user,item.key,p_reason,old_amount,new_amount::bigint);
  outcome:=outcome||jsonb_build_object(item.key,new_amount::bigint);
 end loop;
 insert into astral_game_private.material_transaction(transaction_id,user_id,reason,changes,result) values(p_id,p_user,p_reason,p_changes,outcome);
 return outcome;
end $function$
;
CREATE OR REPLACE FUNCTION public.astral_stamina_battle(p_user uuid, p_battle uuid, p_kind text, p_action text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  at_time timestamptz;
  b astral_sta_private.balance;
  r astral_sta_private.battles;
  cost integer;
  held integer;
begin
  cost:=case p_kind
    when 'training' then 0 when 'main_first' then 0 when 'challenge' then 0
    when 'bounty_i' then 10 when 'bounty_ii' then 15 when 'bounty_iii' then 20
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
$function$
;

create table astral_bounty_private.attempt (
 user_id uuid not null references astral_online.accounts(user_id),
 request_id uuid not null,
 direction text not null,
 tier integer not null,
 mode text not null check (mode in ('challenge','sweep')),
 receipt jsonb,
 primary key (user_id,request_id),
 foreign key (direction,tier) references astral_bounty_private.stage(direction,tier)
);
create table astral_bounty_private.clear (
 user_id uuid not null references astral_online.accounts(user_id),
 direction text not null,
 tier integer not null,
 primary key (user_id,direction,tier),
 foreign key (direction,tier) references astral_bounty_private.stage(direction,tier)
);

-- This function is never callable by a player. The referee supplies the outcome.
create function public.astral_bounty_settle(p_user uuid,p_request uuid,p_won boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 a astral_bounty_private.attempt%rowtype;
 drops jsonb;
 result jsonb;
 stamina_state text;
begin
 if p_won is null then raise exception 'BOUNTY_INVALID_OUTCOME'; end if;
 perform 1 from astral_online.accounts where user_id=p_user and status='active' for update;
 if not found then raise exception 'ACCOUNT_INACTIVE'; end if;
 select * into strict a from astral_bounty_private.attempt where user_id=p_user and request_id=p_request;
 if a.receipt is not null then return a.receipt; end if;
 stamina_state:=public.astral_stamina_battle(p_user,p_request,
  (array['bounty_i','bounty_ii','bounty_iii'])[a.tier],case when p_won then 'settle' else 'cancel' end);
 if stamina_state='settled' and p_won then
  select rewards into strict drops from astral_bounty_private.stage where direction=a.direction and tier=a.tier;
  perform astral_game_private.apply_material_transaction(p_user,
   md5('astral-bounty:'||p_user::text||':'||p_request::text)::uuid,'QUEST_REWARD',drops);
  if a.mode='challenge' then
   insert into astral_bounty_private.clear values(p_user,a.direction,a.tier) on conflict do nothing;
  end if;
  result:=jsonb_build_object('state','settled','rewards',drops);
 else
  if stamina_state<>'cancelled' then raise exception 'BOUNTY_STAMINA_STATE'; end if;
  result:=jsonb_build_object('state','cancelled','rewards','{}'::jsonb);
 end if;
 update astral_bounty_private.attempt set receipt=result where user_id=p_user and request_id=p_request;
 return result;
end;
$$;
revoke all on function public.astral_bounty_settle(uuid,uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function public.astral_bounty_settle(uuid,uuid,boolean) to service_role;

create function public.astral_bounty(p_action text default 'read',p_request uuid default null,
 p_direction text default null,p_tier integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid;
 a astral_bounty_private.attempt%rowtype;
begin
 -- Reuse the inventory gateway's verified active account/session predicate.
 perform astral_inventory_gate.read_materials();
 actor:=auth.uid();
 if p_action='read' then
  return jsonb_build_object('enabled',(select enabled from astral_bounty_private.switch),
   'clears',coalesce((select jsonb_agg(jsonb_build_object('direction',c.direction,'tier',c.tier)
    order by c.direction,c.tier) from astral_bounty_private.clear c where c.user_id=actor),'[]'::jsonb));
 end if;
 if p_action is null or p_action not in ('challenge','sweep') or p_request is null
  or not exists(select 1 from astral_bounty_private.stage where direction=p_direction and tier=p_tier) then
  raise exception 'BOUNTY_INVALID_REQUEST';
 end if;
 perform 1 from astral_online.accounts where user_id=actor and status='active' for update;
 if not found then raise exception 'ACCOUNT_INACTIVE'; end if;
 select * into a from astral_bounty_private.attempt where user_id=actor and request_id=p_request;
 if found then
  if row(a.direction,a.tier,a.mode) is distinct from row(p_direction,p_tier,p_action) then
   raise exception 'BOUNTY_REQUEST_CONFLICT';
  end if;
  if a.receipt is not null then return a.receipt; end if;
  if exists(select 1 from astral_sta_private.battles b where b.user_id=actor and b.battle_id=p_request
    and (b.state='cancelled' or b.expires_at<=clock_timestamp())) then
   return public.astral_bounty_settle(actor,p_request,false);
  end if;
  return jsonb_build_object('state','pending','requestId',p_request);
 end if;
 if not (select enabled from astral_bounty_private.switch) then raise exception 'BOUNTY_DISABLED'; end if;
 if p_action='sweep' and not exists(select 1 from astral_bounty_private.clear
  where user_id=actor and direction=p_direction and tier=p_tier) then
  raise exception 'BOUNTY_SWEEP_LOCKED';
 end if;
 if p_tier>1 and not exists(select 1 from astral_bounty_private.clear
  where user_id=actor and direction=p_direction and tier=p_tier-1) then
  raise exception 'BOUNTY_TIER_LOCKED';
 end if;
 if public.astral_stamina_battle(actor,p_request,
  (array['bounty_i','bounty_ii','bounty_iii'])[p_tier],'reserve')<>'pending' then
  raise exception 'BOUNTY_REQUEST_CONFLICT';
 end if;
 insert into astral_bounty_private.attempt values(actor,p_request,p_direction,p_tier,p_action,null);
 if p_action='sweep' then return public.astral_bounty_settle(actor,p_request,true); end if;
 return jsonb_build_object('state','pending','requestId',p_request);
end;
$$;
revoke all on function public.astral_bounty(text,uuid,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.astral_bounty(text,uuid,text,integer) to authenticated;

-- Keep the original inventory contract for shipped clients.
CREATE OR REPLACE FUNCTION public.astral_bounty_inventory()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid; claims jsonb; sid uuid;
begin
 actor:=auth.uid(); claims:=auth.jwt();
 if actor is null or claims->>'role' is distinct from 'authenticated' or coalesce(claims->>'session_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'INVENTORY_FORBIDDEN' using errcode='42501'; end if;
 sid:=(claims->>'session_id')::uuid;
 if not exists(select 1 from astral_online.accounts a join auth.users u on u.id=a.user_id join auth.sessions s on s.user_id=a.user_id where a.user_id=actor and a.status='active' and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,true) and s.id=sid and (s.not_after is null or s.not_after>statement_timestamp())) then raise exception 'INVENTORY_FORBIDDEN' using errcode='42501'; end if;
 return (select jsonb_build_object('schemaVersion',2,'user_id',actor,'materials',jsonb_agg(jsonb_build_object('id',i.id,'amount',coalesce(b.amount,0)) order by i.id)) from (select lpad(n::text,3,'0') id from generate_series(1,20) n) i left join astral_game_private.material_balance b on b.material_id=i.id and b.user_id=actor);
end $function$
;
revoke all on function public.astral_bounty_inventory() from public,anon,authenticated,service_role;
grant execute on function public.astral_bounty_inventory() to authenticated;
commit;
