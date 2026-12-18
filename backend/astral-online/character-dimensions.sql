-- Account-owned skill, talent and magic gear state. No production prices or drops
-- are seeded: an absent rule deliberately keeps that operation unavailable.
create schema astral_dimensions_private;
revoke all on schema astral_dimensions_private from public,anon,authenticated,service_role;

create table astral_dimensions_private.skill_price (
 character_id text not null, slot smallint not null check(slot between 1 and 4),
 from_level smallint not null check(from_level between 1 and 9),
 material integer not null check(material > 0), inmana integer not null check(inmana > 0),
 primary key(character_id,slot,from_level)
);
create table astral_dimensions_private.talent_price (
 character_id text not null, slot smallint not null check(slot between 1 and 4),
 stones integer not null check(stones > 0), primary key(character_id,slot)
);
create table astral_dimensions_private.heartstone_balance (
 user_id uuid not null, character_id text not null, quantity integer not null check(quantity >= 0),
 primary key(user_id,character_id),
 foreign key(user_id,character_id) references astral_online.player_characters(user_id,character_id) on delete cascade
);
create table astral_dimensions_private.magic_price (
 slot smallint primary key check(slot between 1 and 3),
 construct integer not null check(construct > 0), reforge integer not null check(reforge > 0)
);
create table astral_dimensions_private.affix_rule (
 slot smallint not null check(slot between 1 and 3), key text not null check(key ~ '^[a-zA-Z0-9_]{1,60}$'),
 label text not null check(length(label) between 1 and 64), unit text not null check(unit in ('','%','级')),
 low integer not null check(low > 0), high integer not null check(high between low and 100000000),
 primary key(slot,key)
);
create table astral_dimensions_private.magic_gear (
 user_id uuid not null, character_id text not null, slot smallint not null check(slot between 1 and 3),
 affixes jsonb not null check(jsonb_typeof(affixes)='array' and jsonb_array_length(affixes)=3),
 locks smallint[] not null default '{}' check(cardinality(locks)<=2 and 0<=all(locks) and 2>=all(locks)),
 equipped boolean not null default false,
 primary key(user_id,character_id,slot),
 foreign key(user_id,character_id) references astral_online.player_characters(user_id,character_id) on delete cascade
);
create table astral_dimensions_private.progress (
 user_id uuid not null, character_id text not null, revision integer not null check(revision>0),
 primary key(user_id,character_id),
 foreign key(user_id,character_id) references astral_online.player_characters(user_id,character_id) on delete cascade
);
create table astral_dimensions_private.receipt (
 user_id uuid not null references astral_online.accounts(user_id) on delete cascade,
 request_id uuid not null, input jsonb not null, created_at timestamptz not null default now(),
 primary key(user_id,request_id)
);

-- Explicit new reason for the shared account inventory ledger. Existing credits
-- and reasons are unchanged. The new debit is only available inside the RPC.
alter table astral_game_private.material_ledger drop constraint material_ledger_reason_check;
alter table astral_game_private.material_ledger add constraint material_ledger_reason_check check
 (reason in ('QUEST_REWARD','BOSS_REWARD','EVENT_REWARD','MAIL_CLAIM','CHARACTER_EXP','CHARACTER_ASCENSION',
 'SKILL_UPGRADE','WEAPON_EXP','WEAPON_ASCENSION','ADMIN_GRANT','MAGIC_GEAR_SPEND'));

create function astral_dimensions_private.magic_affixes(p_slot smallint,p_affixes jsonb,p_locks smallint[])
 returns jsonb language plpgsql set search_path='' as $$
declare out_rows jsonb:='[]'; held_keys text[]; idx smallint; rule astral_dimensions_private.affix_rule%rowtype;
begin
 select coalesce(array_agg(p_affixes->n->>'key'),'{}') into held_keys from unnest(p_locks) n;
 for idx in 0..2 loop
  if idx=any(p_locks) then
   out_rows:=out_rows || jsonb_build_array(p_affixes->idx);
  else
   select * into rule from astral_dimensions_private.affix_rule r
    where r.slot=p_slot and not(r.key=any(held_keys)) order by random() limit 1;
   if not found then raise exception 'DIM_RULE_NOT_OPEN';end if;
   held_keys:=array_append(held_keys,rule.key);
   out_rows:=out_rows || jsonb_build_array(jsonb_build_object('key',rule.key,'label',rule.label,
    'unit',rule.unit,'value',rule.low+floor(random()*(1+rule.high-rule.low))::integer));
  end if;
 end loop;
 return out_rows;
end $$;

create function astral_dimensions_private.account_dimensions(
 p_character text,p_action text,p_request uuid,p_slot smallint,p_index smallint,p_expected integer
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid; g jsonb; ver integer; replay jsonb; args jsonb;
 cap integer; current_level integer; new_skill_levels integer[];
 sk astral_dimensions_private.skill_price%rowtype;
 gear astral_dimensions_private.magic_gear%rowtype;
 rental integer; before_qty bigint; debit_id uuid; stone_cost integer; owned_gear boolean; dim_names text[];
 price_key text;
begin
 -- Same confirmed-account, active session and owned/published check as growth V1;
 -- its account-row lock serializes this with the wallet and material ledgers.
 g:=public.astral_character_growth(p_character);
 actor:=auth.uid();
 select coalesce((select revision from astral_dimensions_private.progress
   where user_id=actor and character_id=p_character),0) into ver;
 if p_action is null or p_action not in ('read','skill','talent','construct','reforge','lock','equip') then
  raise exception 'DIM_INVALID';
 end if;
 cap:=case when (g->>'stage')::integer=8 then 10 else (g->>'stage')::integer+1 end;
 if p_action<>'read' then
  if p_request is null or p_slot is null or p_slot not between 1 and
   (case when p_action in ('skill','talent') then 4 else 3 end)
   or (p_action='lock' and (p_index is null or p_index not between 0 and 2))
   or (p_action<>'lock' and p_index is not null) then raise exception 'DIM_INVALID';end if;
  args:=jsonb_build_array(p_character,p_action,p_slot,p_index,p_expected);
  select input into replay from astral_dimensions_private.receipt where user_id=actor and request_id=p_request;
  if found then
   if replay is distinct from args then raise exception 'DIM_REQUEST_CONFLICT';end if;
  else
   if p_expected is distinct from ver then raise exception 'DIM_STALE';end if;
   if p_action='skill' then
    current_level:=(g->'skills'->>(p_slot-1))::integer;
    if current_level is null or current_level not between 1 and cap-1 then raise exception 'DIM_SKILL_CAP';end if;
    select * into sk from astral_dimensions_private.skill_price where character_id=p_character
     and slot=p_slot and from_level=current_level;
    if not found then raise exception 'DIM_RULE_NOT_OPEN';end if;
    perform astral_wallet_private.post_entry(actor,'inmana',-sk.inmana,'skill-upgrade:'||p_request::text,'spend');
    perform astral_game_private.apply_material_transaction(actor,
     md5('astral-dimensions:'||actor::text||':'||p_request::text)::uuid,'SKILL_UPGRADE',jsonb_build_object('004',-sk.material));
    select array_agg(e::integer order by ord) into new_skill_levels
     from jsonb_array_elements_text(g->'skills') with ordinality as s(e,ord);
    new_skill_levels[p_slot]:=current_level+1;
    insert into astral_game_private.ami_character(user_id,character_id,xp,magic_rank,skills)
     values(actor,p_character,(g->>'xp')::bigint,0,new_skill_levels)
     on conflict(user_id,character_id) do update set skills=excluded.skills;
   elsif p_action='talent' then
    if g->'talents' @> jsonb_build_array(p_slot) then raise exception 'DIM_ALREADY_ACTIVATED';end if;
    select stones into stone_cost from astral_dimensions_private.talent_price where character_id=p_character and slot=p_slot;
    if not found then raise exception 'DIM_RULE_NOT_OPEN';end if;
    update astral_dimensions_private.heartstone_balance set quantity=quantity-stone_cost
     where user_id=actor and character_id=p_character and quantity>=stone_cost;
    if not found then raise exception 'DIM_INSUFFICIENT_STONES';end if;
    insert into astral_game_private.character_talent_unlock(user_id,character_id,slot,unlock_event)
     values(actor,p_character,p_slot,md5('astral-talent:'||actor::text||':'||p_request::text)::uuid);
   else
    select * into gear from astral_dimensions_private.magic_gear where user_id=actor and character_id=p_character and slot=p_slot;
    owned_gear:=found;
    if p_action='construct' and owned_gear then raise exception 'DIM_GEAR_EXISTS';end if;
    if p_action<>'construct' and not owned_gear then raise exception 'DIM_GEAR_MISSING';end if;
    if p_action='lock' then
     if p_index=any(gear.locks) then gear.locks:=array_remove(gear.locks,p_index);
     elsif cardinality(gear.locks)<2 then gear.locks:=array_append(gear.locks,p_index);
     else raise exception 'DIM_MAX_LOCKS';end if;
     update astral_dimensions_private.magic_gear set locks=gear.locks where user_id=actor and character_id=p_character and slot=p_slot;
    elsif p_action='equip' then
     update astral_dimensions_private.magic_gear set equipped=not equipped where user_id=actor and character_id=p_character and slot=p_slot;
    else
     select case when p_action='construct' then construct else reforge end into rental
      from astral_dimensions_private.magic_price where slot=p_slot;
     if not found then raise exception 'DIM_RULE_NOT_OPEN';end if;
     gear.affixes:=astral_dimensions_private.magic_affixes(p_slot,coalesce(gear.affixes,'[]'),coalesce(gear.locks,'{}'));
     select amount into before_qty from astral_game_private.material_balance
      where user_id=actor and material_id='020' for update;
     if coalesce(before_qty,0)<rental then raise exception 'AMI_INSUFFICIENT_MATERIALS';end if;
     debit_id:=md5('astral-dimensions:'||actor::text||':'||p_request::text)::uuid;
     update astral_game_private.material_balance set amount=before_qty-rental,updated_at=now()
      where user_id=actor and material_id='020';
     insert into astral_game_private.material_transaction(transaction_id,user_id,reason,changes,result)
      values(debit_id,actor,'MAGIC_GEAR_SPEND',jsonb_build_object('020',-rental),jsonb_build_object('020',before_qty-rental));
     insert into astral_game_private.material_ledger(transaction_id,user_id,material_id,reason,before_amount,after_amount)
      values(debit_id,actor,'020','MAGIC_GEAR_SPEND',before_qty,before_qty-rental);
     insert into astral_dimensions_private.magic_gear(user_id,character_id,slot,affixes)
      values(actor,p_character,p_slot,gear.affixes)
      on conflict(user_id,character_id,slot) do update set affixes=excluded.affixes;
    end if;
   end if;
   ver:=ver+1;
   insert into astral_dimensions_private.progress values(actor,p_character,ver)
    on conflict(user_id,character_id) do update set revision=excluded.revision;
   insert into astral_dimensions_private.receipt(user_id,request_id,input) values(actor,p_request,args);
   g:=public.astral_character_growth(p_character);
  end if;
 end if;
 dim_names:=array['attack','defense','speed'];
 return jsonb_build_object('schemaVersion',1,'growth',g,'revision',ver,
  'skillPrices',(select jsonb_agg(case when p.material is not null then jsonb_build_object('material',p.material,'inmana',p.inmana) end order by j)
   from generate_series(1,4) j left join astral_dimensions_private.skill_price p on
    p.character_id=p_character and p.slot=j and p.from_level=(g->'skills'->>(j-1))::integer),
  'talentPrices',(select jsonb_agg(p.stones order by j)
   from generate_series(1,4) j left join astral_dimensions_private.talent_price p on p.character_id=p_character and p.slot=j),
  'heartstones',coalesce((select quantity from astral_dimensions_private.heartstone_balance where user_id=actor and character_id=p_character),0),
  'hourglasses',coalesce((select amount from astral_game_private.material_balance where user_id=actor and material_id='020'),0),
  'gear',coalesce((select jsonb_object_agg(dim_names[slot],jsonb_build_object('equipped',equipped,'affixes',affixes,'locks',locks))
   from astral_dimensions_private.magic_gear where user_id=actor and character_id=p_character),'{}'),
  'magicPrices',coalesce((select jsonb_object_agg(dim_names[p.slot],jsonb_build_object('construct',p.construct,'reforge',p.reforge))
   from astral_dimensions_private.magic_price p where (select count(*) from astral_dimensions_private.affix_rule r where r.slot=p.slot)>=3),'{}'));
end $$;

-- No tables in this schema are exposed through the REST API.
revoke all on all tables in schema astral_dimensions_private from public,anon,authenticated,service_role;
revoke all on all functions in schema astral_dimensions_private from public,anon,authenticated,service_role;
grant usage on schema astral_dimensions_private to authenticated;
grant execute on function astral_dimensions_private.account_dimensions(text,text,uuid,smallint,smallint,integer) to authenticated;
create function public.astral_character_dimensions(
 p_character text,p_action text default 'read',p_request uuid default null,p_slot smallint default null,
 p_index smallint default null,p_expected integer default null
) returns jsonb language sql security invoker set search_path='' as $$
 select astral_dimensions_private.account_dimensions(p_character,p_action,p_request,p_slot,p_index,p_expected);
$$;
revoke all on function public.astral_character_dimensions(text,text,uuid,smallint,smallint,integer) from public,anon,authenticated,service_role;
grant execute on function public.astral_character_dimensions(text,text,uuid,smallint,smallint,integer) to authenticated;
notify pgrst,'reload schema';
