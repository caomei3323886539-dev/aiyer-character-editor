-- AMI RC2: additive inventory schema; no grants, rewards or deductions issued.
create schema astral_game_private;
revoke all on schema astral_game_private from public,anon,authenticated,service_role;
create table astral_game_private.material_balance (
 user_id uuid not null references astral_online.accounts(user_id),
 material_id text not null check(material_id ~ '^(00[1-9]|01[0-3])$'),
 amount bigint not null check(amount between 0 and 9007199254740991),
 updated_at timestamptz not null default now(),
 primary key(user_id,material_id)
);
create table astral_game_private.material_ledger (
 transaction_id uuid not null, user_id uuid not null references astral_online.accounts(user_id),
 material_id text not null check(material_id ~ '^(00[1-9]|01[0-3])$'),
 reason text not null check(reason in ('QUEST_REWARD','BOSS_REWARD','EVENT_REWARD','MAIL_CLAIM','CHARACTER_EXP','CHARACTER_ASCENSION','SKILL_UPGRADE','WEAPON_EXP','WEAPON_ASCENSION','ADMIN_GRANT')),
 before_amount bigint not null check(before_amount between 0 and 9007199254740991),
 after_amount bigint not null check(after_amount between 0 and 9007199254740991),
 created_at timestamptz not null default now(),
 check(before_amount<>after_amount), primary key(transaction_id,material_id)
);
alter table astral_game_private.material_balance enable row level security;
alter table astral_game_private.material_ledger enable row level security;
revoke all on all tables in schema astral_game_private from public,anon,authenticated,service_role;
create schema astral_inventory_gate;
revoke all on schema astral_inventory_gate from public,anon,authenticated,service_role;
create function astral_inventory_gate.read_materials() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid; claims jsonb; sid uuid;
begin
 actor:=auth.uid(); claims:=auth.jwt();
 if actor is null or claims->>'role' is distinct from 'authenticated' or coalesce(claims->>'session_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'INVENTORY_FORBIDDEN' using errcode='42501'; end if;
 sid:=(claims->>'session_id')::uuid;
 if not exists(select 1 from astral_online.accounts a join auth.users u on u.id=a.user_id join auth.sessions s on s.user_id=a.user_id where a.user_id=actor and a.status='active' and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,true) and s.id=sid and (s.not_after is null or s.not_after>statement_timestamp())) then raise exception 'INVENTORY_FORBIDDEN' using errcode='42501'; end if;
 return (select jsonb_build_object('schemaVersion',1,'user_id',actor,'materials',jsonb_agg(jsonb_build_object('id',i.id,'amount',coalesce(b.amount,0)) order by i.id)) from (select lpad(n::text,3,'0') id from generate_series(1,13) n) i left join astral_game_private.material_balance b on b.material_id=i.id and b.user_id=actor);
end $$;
revoke all on function astral_inventory_gate.read_materials() from public,anon,authenticated,service_role;
grant usage on schema astral_inventory_gate to authenticated;
grant execute on function astral_inventory_gate.read_materials() to authenticated;
create function public.astral_material_inventory() returns jsonb language sql stable security invoker set search_path='' as $$ select astral_inventory_gate.read_materials() $$;
revoke all on function public.astral_material_inventory() from public,anon,authenticated,service_role;
grant execute on function public.astral_material_inventory() to authenticated;
