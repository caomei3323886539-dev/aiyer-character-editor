-- Account growth shares the authoritative AMI inventory and wallet.
begin;
create schema astral_growth_private;
revoke all on schema astral_growth_private from public,anon,authenticated;
create table astral_growth_private.level_cost(level integer primary key,xp integer not null check(xp>0));
insert into astral_growth_private.level_cost values
 (2,1310),
 (3,2180),
 (4,3700),
 (5,4000),
 (6,4400),
 (7,4800),
 (8,5200),
 (9,5500),
 (10,5700),
 (11,6270),
 (12,7440),
 (13,8620),
 (14,9790),
 (15,10960),
 (16,12140),
 (17,13310),
 (18,14480),
 (19,15660),
 (20,16830),
 (21,17000),
 (22,17150),
 (23,17300),
 (24,17440),
 (25,17590),
 (26,17740),
 (27,17890),
 (28,18040),
 (29,18190),
 (30,18330),
 (31,18510),
 (32,19970),
 (33,21430),
 (34,22890),
 (35,24350),
 (36,25820),
 (37,27280),
 (38,28740),
 (39,30200),
 (40,31660),
 (41,31980),
 (42,32020),
 (43,32070),
 (44,32120),
 (45,32170),
 (46,32210),
 (47,32260),
 (48,32310),
 (49,32360),
 (50,32400),
 (51,32720),
 (52,37000),
 (53,40980),
 (54,45110),
 (55,49240),
 (56,53360),
 (57,57490),
 (58,61620),
 (59,65750),
 (60,69880),
 (61,70580),
 (62,72330),
 (63,74090),
 (64,75840),
 (65,77600),
 (66,79350),
 (67,81110),
 (68,82860),
 (69,84620),
 (70,86370),
 (71,87230),
 (72,93850),
 (73,100460),
 (74,107080),
 (75,113690),
 (76,120310),
 (77,126920),
 (78,133540),
 (79,140150),
 (80,146770),
 (81,147280),
 (82,147670),
 (83,148060),
 (84,148450),
 (85,148840),
 (86,149240),
 (87,149630),
 (88,150020),
 (89,150400),
 (90,150800);
create table astral_growth_private.ascension_cost(stage integer primary key,verdant integer,azure integer,sacred integer,inmana integer);
insert into astral_growth_private.ascension_cost values
 (1,5,0,0,8000),
 (2,5,10,0,19800),
 (3,10,15,0,44000),
 (4,15,25,0,66500),
 (5,20,40,0,146100),
 (6,30,55,20,291600),
 (7,0,75,30,560200),
 (8,0,95,50,1121300);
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
  if not credit and not ((p_reason='CHARACTER_EXP' and item.key in ('001','002','003')) or (p_reason='CHARACTER_ASCENSION' and item.key in ('011','012','013','017','018','019')) or (p_reason='SKILL_UPGRADE' and item.key='004') or (p_reason='WEAPON_EXP' and item.key in ('006','007','008')) or (p_reason='WEAPON_ASCENSION' and item.key='005')) then raise exception 'AMI_MATERIAL_USE_DENIED';end if;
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

create table astral_growth_private.receipt (
 user_id uuid not null references astral_online.accounts(user_id) on delete cascade,
 request_id uuid not null,
 input jsonb not null,
 result jsonb not null,
 primary key(user_id,request_id)
);

create function public.astral_character_growth(p_character text,p_action text default 'read',
 p_request uuid default null,p_material text default null,p_quantity integer default null,
 p_level integer default null,p_stage integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid;
 c astral_online.player_characters%rowtype;
 g astral_game_private.ami_character%rowtype;
 price astral_growth_private.ascension_cost%rowtype;
 prior astral_growth_private.receipt%rowtype;
 args jsonb;
 changes jsonb:='{}'::jsonb;
 envelope jsonb;
 funds bigint;
 points bigint;
 need integer;
 cap integer;
 next_level integer;
 next_stage integer;
 experience_per_book integer;
begin
 -- Existing inventory authorization verifies the confirmed account and active session.
 perform astral_inventory_gate.read_materials();
 actor:=auth.uid();
 if p_character is distinct from 'CHR-900001' or p_action is null
   or p_action not in ('read','train','ascend') then raise exception 'GROWTH_INVALID_REQUEST';end if;
 perform 1 from astral_online.accounts where user_id=actor and status='active' for update;
 if not found then raise exception 'GROWTH_NOT_OWNED' using errcode='42501';end if;
 select p.* into c from astral_online.player_characters p
  join astral_online.characters v on v.character_id=p.character_id
  where p.user_id=actor and p.character_id=p_character
   and v.status='published' and v.current_revision in (1,2) and v.published_at<=clock_timestamp()
  for update of p;
 if not found then raise exception 'GROWTH_NOT_OWNED' using errcode='42501';end if;
 select * into g from astral_game_private.ami_character where user_id=actor and character_id=p_character;
 next_level:=c.level;next_stage:=c.breakthrough;
 points:=coalesce(g.xp,0);
 cap:=10*(next_stage+1);
 if next_level>cap then raise exception 'GROWTH_INVALID_LEVEL';end if;
 if p_action<>'read' then
  if p_request is null then raise exception 'GROWTH_INVALID_REQUEST';end if;
  args:=jsonb_build_object('character',p_character,'action',p_action,'material',p_material,'quantity',p_quantity,
    'level',p_level,'stage',p_stage);
  select * into prior from astral_growth_private.receipt where user_id=actor and request_id=p_request;
  if found then
   if prior.input is distinct from args then raise exception 'GROWTH_REQUEST_CONFLICT';end if;
   return prior.result;
  end if;
  if p_level is distinct from next_level or p_stage is distinct from next_stage then raise exception 'GROWTH_STALE';end if;
  if p_action='train' then
   experience_per_book:=case p_material when '001' then 8000 when '002' then 12000 when '003' then 25000 end;
   if experience_per_book is null or p_quantity is null or p_quantity not between 1 and 999
     then raise exception 'GROWTH_INVALID_REQUEST';end if;
   if next_level>=cap then raise exception 'GROWTH_LEVEL_CAP';end if;
   changes:=jsonb_build_object(p_material,-p_quantity);
   points:=points+experience_per_book*p_quantity;
  else
   if next_stage>=8 or next_level<>cap or p_material is not null or p_quantity is not null
    then raise exception 'GROWTH_ASCENSION_LOCKED';end if;
   select * into strict price from astral_growth_private.ascension_cost where stage=next_stage+1;
   select jsonb_object_agg(id,-qty) into changes
    from (values ('017',price.verdant),('018',price.azure),('019',price.sacred)) v(id,qty) where qty>0;
   perform astral_wallet_private.post_entry(actor,'inmana',-price.inmana,
    'character-growth:'||p_request::text,'spend');
   next_stage:=next_stage+1;
   cap:=10*(next_stage+1);
  end if;
  perform astral_game_private.apply_material_transaction(actor,
   md5('astral-growth:'||actor::text||':'||p_request::text)::uuid,
   case when p_action='train' then 'CHARACTER_EXP' else 'CHARACTER_ASCENSION' end,changes);
  while next_level<cap loop
   select xp into strict need from astral_growth_private.level_cost where level=next_level+1;
   exit when points<need;
   points:=points-need;
   next_level:=next_level+1;
  end loop;
  if next_level=90 then points:=0;end if;
  insert into astral_game_private.ami_character(user_id,character_id,xp,magic_rank,skills)
   values(actor,p_character,points,0,array[1,1,1,1])
   on conflict(user_id,character_id) do update set xp=excluded.xp;
  update astral_online.player_characters set level=next_level,breakthrough=next_stage
   where user_id=actor and character_id=p_character;
 end if;
 select balance_after into funds from astral_online.wallet_entries
  where user_id=actor and currency='inmana' order by entry_id desc limit 1;
 select jsonb_build_object('schemaVersion',1,'user_id',actor,'characterId',p_character,
   'level',next_level,'stage',next_stage,'xp',points,'skills',coalesce(g.skills,array[1,1,1,1]),
   'talents',coalesce((select jsonb_agg(slot order by slot) from astral_game_private.character_talent_unlock
      where user_id=actor and character_id=p_character),'[]'::jsonb),
   'inmana',coalesce(funds,0)::text,'materials',coalesce((select jsonb_object_agg(material_id,amount)
      from astral_game_private.material_balance where user_id=actor and material_id in ('001','002','003','004','017','018','019')),'{}'::jsonb))
  into envelope;
 if p_action<>'read' then
  insert into astral_growth_private.receipt values(actor,p_request,args,envelope);
 end if;
 return envelope;
end;
$$;
revoke all on function public.astral_character_growth(text,text,uuid,text,integer,integer,integer)
 from public,anon,authenticated,service_role;
grant execute on function public.astral_character_growth(text,text,uuid,text,integer,integer,integer) to authenticated;
notify pgrst,'reload schema';
commit;
