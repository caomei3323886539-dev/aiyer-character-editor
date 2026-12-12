-- AMI RC3: private atomic transaction primitive. No public write API.
create table astral_game_private.material_transaction (
 transaction_id uuid primary key,
 user_id uuid not null references astral_online.accounts(user_id),
 reason text not null,
 changes jsonb not null check(jsonb_typeof(changes)='object'),
 result jsonb not null check(jsonb_typeof(result)='object'),
 created_at timestamptz not null default now()
);
alter table astral_game_private.material_transaction enable row level security;
revoke all on astral_game_private.material_transaction from public,anon,authenticated,service_role;
create function astral_game_private.apply_material_transaction(p_user uuid,p_id uuid,p_reason text,p_changes jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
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
  if item.key !~ '^(00[1-9]|01[0-3])$' or jsonb_typeof(item.value)<>'number' then raise exception 'AMI_INVALID_MATERIAL';end if;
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
end $$;
revoke all on function astral_game_private.apply_material_transaction(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
