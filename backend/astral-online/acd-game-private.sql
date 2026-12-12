-- ACD RC2 isolated migration candidate. Do not apply to production before review.
begin;
-- Requires AMI inventory migration first.
create table astral_game_private.growth_policy (
 operation text not null check(operation in ('level','breakthrough')),
 level integer not null check(level between 1 and 90),
 breakthrough integer not null check(breakthrough between 0 and 8),
 material_id text not null,
 amount bigint not null check(amount>0),
 primary key(operation,level,breakthrough)
);
-- Reuse AMI material_balance.
create table astral_game_private.battle_ticket (
 ticket uuid primary key, user_id uuid not null references astral_online.accounts(user_id),
 snapshot jsonb not null check(jsonb_typeof(snapshot)='object'),
 digest text not null check(digest ~ '^[a-f0-9]{64}$'),
 expires_at timestamptz not null, consumed_at timestamptz,
 check(consumed_at is null or consumed_at<=expires_at)
);
create table astral_game_private.reward_ledger (
 ticket uuid primary key references astral_game_private.battle_ticket(ticket),
 result_digest text not null check(result_digest ~ '^[a-f0-9]{64}$'),
 created_at timestamptz not null default now()
);
alter table astral_game_private.growth_policy enable row level security;
alter table astral_game_private.material_balance enable row level security;
alter table astral_game_private.battle_ticket enable row level security;
alter table astral_game_private.reward_ledger enable row level security;
revoke all on all tables in schema astral_game_private from public,anon,authenticated,service_role;
-- Internal transaction primitive, deliberately not granted to any application role.
create function astral_game_private.grow(p_user uuid,p_character text,p_operation text,p_transaction uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare o astral_online.player_characters%rowtype; c astral_game_private.growth_policy%rowtype; l integer; b integer;
begin
 if p_transaction is null then raise exception 'transaction required'; end if;
 if p_operation not in ('level','breakthrough') or p_operation is null then raise exception 'invalid operation'; end if;
 perform 1 from astral_online.accounts where user_id=p_user and status='active' for update;
 if not found then raise exception 'inactive account'; end if;
 select * into strict o from astral_online.player_characters where user_id=p_user and character_id=p_character for update;
 perform 1 from astral_online.characters where character_id=p_character and status='published' and published_at<=now() for share;
 if not found then raise exception 'unpublished character'; end if;
 l:=o.level+case when p_operation='level' then 1 else 0 end;
 b:=o.breakthrough+case when p_operation='breakthrough' then 1 else 0 end;
 if l not between 1 and 90 or b not between 0 and 8 or l>10*(b+1) or l<greatest(1,10*b) then raise exception 'growth gate'; end if;
 -- Reject replays before changing progression. A trusted endpoint must return its saved receipt.
 if exists(select 1 from astral_game_private.material_transaction where transaction_id=p_transaction) then raise exception 'growth transaction already used';end if;
 select * into strict c from astral_game_private.growth_policy where operation=p_operation and level=o.level and breakthrough=o.breakthrough;
 perform astral_game_private.apply_material_transaction(p_user,p_transaction,case when p_operation='level' then 'CHARACTER_EXP' else 'CHARACTER_ASCENSION' end,jsonb_build_object(c.material_id,-c.amount));
 update astral_online.player_characters set level=l,breakthrough=b where user_id=p_user and character_id=p_character;
 return jsonb_build_object('level',l,'breakthrough',b);
end $$;
revoke all on function astral_game_private.grow(uuid,text,text,uuid) from public,anon,authenticated,service_role;
commit;
