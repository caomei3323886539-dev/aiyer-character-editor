-- Astral Online Foundation 0.1. PostgreSQL + trusted Auth identity adapter.
-- Apply only to an isolated Astral Archive database; not the radio project.
-- Requires auth.users(id uuid), auth.uid(), anon/authenticated/service_role.
begin;
create schema astral_online;
revoke all on schema astral_online from public;
grant usage on schema astral_online to anon, authenticated, service_role;
create table astral_online.accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  uid bigint generated always as identity (start with 10000001) unique,
  nickname text not null check (char_length(nickname) between 1 and 40),
  status text not null default 'active' check (status in ('active','suspended')),
  authority text not null default 'player' check (authority in ('player','tester','admin','owner')),
  created_at timestamptz not null default now()
);
create table astral_online.characters (
  character_id text primary key check (character_id ~ '^CHR-[0-9]{6}$'),
  status text not null default 'draft' check (status in ('draft','published','retired')),
  current_revision integer check (current_revision > 0),
  published_at timestamptz,
  check ((status='draft' and published_at is null and current_revision is null)
    or (status in ('published','retired') and published_at is not null and current_revision is not null))
);
create table astral_online.character_versions (
  character_id text not null references astral_online.characters(character_id),
  revision integer not null check (revision > 0),
  schema_version integer not null check (schema_version = 1),
  display_name text not null check (char_length(display_name) between 1 and 100),
  element text not null check (element in ('火','水','风','雷','冰','草','地','光','暗','空数')),
  role text not null check (role in ('输出','坦克','辅助','治疗','召唤')),
  profile jsonb not null check (jsonb_typeof(profile)='object'),
  battle_config jsonb not null check (jsonb_typeof(battle_config)='object'),
  asset_manifest jsonb not null check (jsonb_typeof(asset_manifest)='array'),
  created_at timestamptz not null default now(),
  primary key(character_id,revision)
);
alter table astral_online.characters add constraint current_character_version
  foreign key(character_id,current_revision) references astral_online.character_versions(character_id,revision);
create table astral_online.player_characters (
  user_id uuid not null references astral_online.accounts(user_id) on delete cascade,
  character_id text not null references astral_online.characters(character_id),
  acquired_at timestamptz not null default now(),
  acquired_via text not null check (acquired_via in ('test_grant','gift','recruitment','exchange')),
  level integer not null default 1 check (level between 1 and 90),
  breakthrough integer not null default 0 check (breakthrough between 0 and 8),
  primary key(user_id,character_id)
);
create table astral_online.release_history (
  release_id bigint generated always as identity primary key,
  character_id text not null,
  revision integer not null,
  action text not null check (action in ('publish','retire','restore')),
  created_at timestamptz not null default now(),
  foreign key(character_id,revision) references astral_online.character_versions(character_id,revision)
);
-- Historical versions and release audit are insert-only for the application service.
revoke all on all tables in schema astral_online from public, anon, authenticated, service_role;
revoke all on all sequences in schema astral_online from public, anon, authenticated, service_role;
grant select on astral_online.characters,astral_online.character_versions to anon,authenticated;
grant select on astral_online.accounts,astral_online.player_characters to authenticated;
grant select,insert,update on astral_online.accounts,astral_online.characters,astral_online.player_characters to service_role;
grant select,insert on astral_online.character_versions,astral_online.release_history to service_role;
grant usage,select on all sequences in schema astral_online to service_role;
alter table astral_online.accounts enable row level security;
alter table astral_online.characters enable row level security;
alter table astral_online.character_versions enable row level security;
alter table astral_online.player_characters enable row level security;
alter table astral_online.release_history enable row level security;
create policy account_self on astral_online.accounts for select to authenticated
  using ((select auth.uid())=user_id);
create policy public_catalog on astral_online.characters for select to anon,authenticated
  using (status in ('published','retired') and published_at<=now());
create policy public_current_version on astral_online.character_versions for select to anon,authenticated
  using (exists (select 1 from astral_online.characters c where c.character_id=character_versions.character_id
    and c.current_revision=character_versions.revision and c.status in ('published','retired') and c.published_at<=now()));
create policy own_collection on astral_online.player_characters for select to authenticated
  using ((select auth.uid())=user_id and exists (select 1 from astral_online.accounts a where a.user_id=player_characters.user_id and a.status='active'));
-- No client write policies, no public privileged RPCs, no client credentials.
-- Service role is a trusted backend only; it must not be embedded in APK/Web.
commit;
