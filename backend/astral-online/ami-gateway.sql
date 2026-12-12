-- AMI RC4, requires RC2 and RC3. No production policy, issuer, or write grant.
-- A source is a stable server event ID (including recurrence period), not a client request ID.
create table astral_game_private.ami_control (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false
);
insert into astral_game_private.ami_control default values;

-- Only the trusted publisher can register a verified weapon instance and its owner.
create table astral_game_private.ami_weapon (
 instance_id uuid primary key, user_id uuid not null references astral_online.accounts(user_id),
 level integer not null check(level between 1 and 50),
 stage integer not null check(stage between 0 and 2),
 xp bigint not null default 0 check(xp between 0 and 9007199254740991),
 active boolean not null default true,
 check(level between (case when stage=0 then 1 else 20+stage*10 end) and 30+stage*10)
);
create index ami_weapon_owner on astral_game_private.ami_weapon(user_id);
create table astral_game_private.ami_character (
 user_id uuid not null, character_id text not null,
 xp bigint not null default 0 check(xp between 0 and 9007199254740991),
 magic_rank integer check(magic_rank between 0 and 6),
 skills integer[] check(array_ndims(skills)=1 and array_lower(skills,1)=1 and cardinality(skills)=4 and array_position(skills,null) is null and 1<=all(skills)),
 primary key(user_id,character_id),
 foreign key(user_id,character_id) references astral_online.player_characters(user_id,character_id)
);
-- A policy is an immutable approved step for one target state. No seed prices.
-- The same policy can back many source entitlements. Approval is revocable.
create table astral_game_private.ami_policy (
 policy_id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in ('QUEST_REWARD','BOSS_REWARD','EVENT_REWARD','MAIL_CLAIM','ADMIN_GRANT',
  'CHARACTER_EXP','CHARACTER_ASCENSION','MAGIC_RANK','SKILL_UPGRADE','WEAPON_EXP','WEAPON_ASCENSION')),
 label text not null check(char_length(btrim(label)) between 1 and 120),
 changes jsonb not null check(jsonb_typeof(changes)='object' and changes<>'{}'),
 from_step integer check(from_step>=0),
 required_xp bigint check(required_xp between 1 and 9007199254740991),
 enabled boolean not null default false,
 check((kind in ('QUEST_REWARD','BOSS_REWARD','EVENT_REWARD','MAIL_CLAIM','ADMIN_GRANT'))=(from_step is null)),
 check((kind in ('CHARACTER_EXP','WEAPON_EXP'))=(required_xp is not null))
);
create table astral_game_private.ami_breakthrough_approval (
 policy_id uuid primary key references astral_game_private.ami_policy(policy_id),
 approved_snapshot jsonb not null check(jsonb_typeof(approved_snapshot)='object')
);
alter table astral_game_private.ami_breakthrough_approval enable row level security;
revoke all on astral_game_private.ami_breakthrough_approval from public,anon,authenticated,service_role;
create table astral_game_private.ami_action (
 action_id uuid primary key default gen_random_uuid(),
 user_id uuid not null references astral_online.accounts(user_id),
 source_id text not null check(char_length(btrim(source_id)) between 1 and 160),
 policy_id uuid not null references astral_game_private.ami_policy(policy_id),
 -- bind the exact approved policy and expected target state to the offer
 snapshot jsonb not null, target text, slot integer check(slot between 1 and 4), expected jsonb,
 expires_at timestamptz not null, revoked boolean not null default false,
 created_at timestamptz not null default now(), settled_at timestamptz, receipt jsonb,
 unique(user_id,source_id),check((receipt is null)=(settled_at is null))
);
create index ami_actions_owner on astral_game_private.ami_action(user_id,created_at desc);
create index ami_actions_policy on astral_game_private.ami_action(policy_id);
create index ami_receipts_owner on astral_game_private.ami_action(user_id,settled_at desc) where receipt is not null;
alter table astral_game_private.ami_control enable row level security;
alter table astral_game_private.ami_weapon enable row level security;
alter table astral_game_private.ami_character enable row level security;
alter table astral_game_private.ami_policy enable row level security;
alter table astral_game_private.ami_action enable row level security;
revoke all on astral_game_private.ami_control,astral_game_private.ami_weapon,astral_game_private.ami_character,
 astral_game_private.ami_policy,astral_game_private.ami_action from public,anon,authenticated,service_role;

-- Resolve from the authoritative collection only. State is read under the account lock.
create function astral_game_private.ami_state(u uuid,k text,t text,s integer)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare o record; v record;
begin
 if k in ('QUEST_REWARD','BOSS_REWARD','EVENT_REWARD','MAIL_CLAIM','ADMIN_GRANT') then
  if t is not null or s is not null then raise exception 'AMI_INVALID_TARGET';end if;
  return null;
 end if;
 if t is null or (k='SKILL_UPGRADE')<>(s is not null) or s not between 1 and 4 then raise exception 'AMI_INVALID_TARGET';end if;
 if k in ('WEAPON_EXP','WEAPON_ASCENSION') then
  select level,stage,xp into o from astral_game_private.ami_weapon where instance_id=t::uuid and user_id=u and active for update;
  if not found then raise exception 'AMI_NOT_OWNED';end if;
  return to_jsonb(o);
 end if;
 select p.level,p.breakthrough as stage,c.current_revision as revision into o
 from astral_online.player_characters p join astral_online.characters c using(character_id)
 where p.user_id=u and p.character_id=t and c.status='published' and c.published_at<=now()
 for update of p for share of c;
 if not found then raise exception 'AMI_NOT_OWNED';end if;
 if o.level>10*(o.stage+1) or o.level<greatest(1,o.stage*10) then raise exception 'AMI_INVALID_LEVEL';end if;
 select xp,magic_rank,skills[s] as skill into v from astral_game_private.ami_character where user_id=u and character_id=t for update;
 return to_jsonb(o)||jsonb_build_object('xp',coalesce(v.xp,0),'rank',v.magic_rank,'skill',v.skill);
end $$;

-- Only verified upstream event handlers may call this inside their own transaction.
create function astral_game_private.ami_issue(u uuid,source_key text,policy uuid,expiry timestamptz,t text default null,s integer default null)
returns uuid language plpgsql security invoker set search_path='' as $$
declare a astral_game_private.ami_action%rowtype; p astral_game_private.ami_policy%rowtype; state jsonb;
begin
 perform 1 from astral_online.accounts where user_id=u and status='active' for update;
 if not found then raise exception 'AMI_ACCOUNT_INACTIVE';end if;
 select * into a from astral_game_private.ami_action where user_id=u and source_id=source_key;
 if found then
  if row(a.policy_id,a.target,a.slot) is distinct from row(policy,t,s) then raise exception 'AMI_SOURCE_CONFLICT';end if;
  return a.action_id;
 end if;
 select * into p from astral_game_private.ami_policy where policy_id=policy and enabled for share;
 if not found or expiry is null or expiry<=clock_timestamp() then raise exception 'AMI_POLICY_UNAVAILABLE';end if;
 state:=astral_game_private.ami_state(u,p.kind,t,s);
 if p.from_step is distinct from (state->>case p.kind when 'SKILL_UPGRADE' then 'skill' when 'MAGIC_RANK' then 'rank'
  when 'CHARACTER_ASCENSION' then 'stage' when 'WEAPON_ASCENSION' then 'stage' else 'level' end)::integer then
  raise exception 'AMI_WRONG_STEP';
 end if;
 insert into astral_game_private.ami_action(user_id,source_id,policy_id,snapshot,target,slot,expected,expires_at)
 values(u,source_key,policy,to_jsonb(p),t,s,state,expiry) returning action_id into a.action_id;
 return a.action_id;
end $$;

create function astral_inventory_gate.material_actions() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid; ready boolean; offers jsonb; history jsonb;
begin
 perform astral_inventory_gate.read_materials();u:=auth.uid();
 select enabled into ready from astral_game_private.ami_control where singleton;
 select jsonb_agg(x) into offers from (
  select a.action_id id,p.kind,p.label,p.changes,a.target,a.slot from astral_game_private.ami_action a
   join astral_game_private.ami_policy p using(policy_id)
   where ready and a.user_id=u and a.receipt is null and not a.revoked and a.expires_at>now() and p.enabled and a.snapshot=to_jsonb(p)
   order by a.created_at desc,a.action_id limit 100
 ) x;
 select jsonb_agg(r.receipt) into history from (
  select receipt from astral_game_private.ami_action where user_id=u and receipt is not null order by settled_at desc,action_id limit 50
 ) r;
 return jsonb_build_object('schemaVersion',1,'user_id',u,'enabled',coalesce(ready,false),'actions',coalesce(offers,'[]'),'history',coalesce(history,'[]'));
end $$;

create function astral_inventory_gate.material_execute(p_action uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid; a astral_game_private.ami_action%rowtype; p astral_game_private.ami_policy%rowtype;
 state jsonb; after_state jsonb; balances jsonb; env jsonb; k text; l int; b int; cap int; r int;
 earned numeric; remain numeric; at_time timestamptz;
begin
 u:=auth.uid();
 perform 1 from astral_online.accounts where user_id=u and status='active' for update;
 if not found then raise exception 'INVENTORY_FORBIDDEN' using errcode='42501';end if;
 perform astral_inventory_gate.read_materials();
 perform 1 from auth.sessions where user_id=u and id=(auth.jwt()->>'session_id')::uuid
  and (not_after is null or not_after>clock_timestamp()) for share;
 if not found then raise exception 'INVENTORY_FORBIDDEN' using errcode='42501';end if;
 select * into a from astral_game_private.ami_action where action_id=p_action and user_id=u for update;
 if not found then raise exception 'AMI_UNAVAILABLE';end if;
 env:=jsonb_build_object('schemaVersion',1,'user_id',u);
 if a.receipt is not null then return env||jsonb_build_object('receipt',a.receipt);end if;
 perform 1 from astral_game_private.ami_control where singleton and enabled for share;
 if not found or a.revoked or a.expires_at<=clock_timestamp() then raise exception 'AMI_UNAVAILABLE';end if;
 select * into p from astral_game_private.ami_policy where policy_id=a.policy_id and enabled for share;
 if not found or a.snapshot is distinct from to_jsonb(p) then raise exception 'AMI_POLICY_CHANGED';end if;
 k:=p.kind;
 state:=astral_game_private.ami_state(u,k,a.target,a.slot);
 if state is distinct from a.expected then raise exception 'AMI_STALE_PROGRESS';end if;
 -- Never advance a second time if an older writer has already used this ID.
 if exists(select 1 from astral_game_private.material_transaction where transaction_id=p_action) then raise exception 'AMI_TRANSACTION_CONFLICT';end if;
 l:=(state->>'level')::integer;b:=(state->>'stage')::integer;r:=(state->>'rank')::integer;
 cap:=case when k like 'WEAPON%' then 30+10*b else 10*(b+1) end;
 if k in ('CHARACTER_EXP','WEAPON_EXP') then
  if l>=cap then raise exception 'AMI_LEVEL_CAP';end if;
  select sum(-value::numeric * case key when '001' then 8000 when '002' then 12000 when '003' then 25000
   when '006' then 2000 when '007' then 7500 when '008' then 20000 else 0 end) into earned from jsonb_each_text(p.changes);
  remain:=(state->>'xp')::numeric+earned-p.required_xp;
  if remain<0 or remain>9007199254740991 or (l+1=cap and remain>0) then raise exception 'AMI_XP_MISMATCH';end if;
 elsif k in ('CHARACTER_ASCENSION','WEAPON_ASCENSION') then
  if l<>cap or b>=(case when k='CHARACTER_ASCENSION' then 8 else 2 end) then raise exception 'AMI_ASCENSION_GATE';end if;
  -- Level breakthrough needs its own explicit approval, independent of magic rank.
  if k='CHARACTER_ASCENSION' and not exists(
   select 1 from astral_game_private.ami_breakthrough_approval g
   where g.policy_id=p.policy_id and g.approved_snapshot=to_jsonb(p) for share
  ) then raise exception 'AMI_BREAKTHROUGH_POLICY_REQUIRED';end if;
 elsif k='SKILL_UPGRADE' and state->>'skill' is null then raise exception 'AMI_SKILL_UNREGISTERED';
 elsif k='MAGIC_RANK' then
  if r is null or r>=6 or jsonb_strip_nulls(p.changes)<>p.changes or
    p.changes - (case when r<4 then '011' when r=4 then '012' else '013' end) <> '{}'::jsonb then raise exception 'AMI_RANK_GATE';end if;
 end if;
 balances:=astral_game_private.apply_material_transaction(u,p_action,case when k='MAGIC_RANK' then 'CHARACTER_ASCENSION' else k end,p.changes);
 if k='CHARACTER_EXP' then
  insert into astral_game_private.ami_character(user_id,character_id,xp) values(u,a.target,remain::bigint)
   on conflict(user_id,character_id) do update set xp=excluded.xp;
  update astral_online.player_characters set level=l+1 where user_id=u and character_id=a.target;
 elsif k='CHARACTER_ASCENSION' then
  update astral_online.player_characters set breakthrough=b+1 where user_id=u and character_id=a.target;
 elsif k='MAGIC_RANK' then
  update astral_game_private.ami_character set magic_rank=r+1 where user_id=u and character_id=a.target;
 elsif k='SKILL_UPGRADE' then
  update astral_game_private.ami_character set skills[a.slot]=skills[a.slot]+1 where user_id=u and character_id=a.target;
 elsif k='WEAPON_EXP' then
  update astral_game_private.ami_weapon set level=l+1,xp=remain::bigint where user_id=u and instance_id=a.target::uuid;
 elsif k='WEAPON_ASCENSION' then
  update astral_game_private.ami_weapon set stage=b+1 where user_id=u and instance_id=a.target::uuid;
 end if;
 after_state:=astral_game_private.ami_state(u,k,a.target,a.slot);
 at_time:=clock_timestamp();
 a.receipt:=jsonb_build_object('id',p_action,'kind',k,'label',p.label,'changes',p.changes,'balances',balances,
  'target',a.target,'slot',a.slot,'before',state,'after',after_state,'at',at_time);
 update astral_game_private.ami_action set settled_at=at_time,receipt=a.receipt where action_id=p_action;
 return env||jsonb_build_object('receipt',a.receipt);
end $$;

create function public.astral_material_actions() returns jsonb language sql stable security invoker set search_path='' as $$
 select astral_inventory_gate.material_actions()
$$;
create function public.astral_material_execute(p_action uuid) returns jsonb language sql security invoker set search_path='' as $$
 select astral_inventory_gate.material_execute(p_action)
$$;
revoke all on function astral_game_private.ami_state(uuid,text,text,integer),
 astral_game_private.ami_issue(uuid,text,uuid,timestamptz,text,integer),
 astral_inventory_gate.material_actions(),astral_inventory_gate.material_execute(uuid),
 public.astral_material_actions(),public.astral_material_execute(uuid) from public,anon,authenticated,service_role;
grant execute on function astral_inventory_gate.material_actions(),public.astral_material_actions() to authenticated;
