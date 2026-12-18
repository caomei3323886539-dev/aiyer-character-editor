-- ACD V2 draft ID reservations. No activation, public RPC, account data, or V1 changes.
begin;
create schema astral_acd_v2;
revoke all on schema astral_acd_v2 from public, anon, authenticated, service_role, astral_publisher_worker;

create table astral_acd_v2.reserved_identities (
 role_key text primary key check(role_key ~ '^[a-z0-9][a-z0-9-]{0,62}$'),
 character_id text not null unique check(character_id ~ '^CHR-[0-9]{6}$' and character_id <> 'CHR-000000')
);
create table astral_acd_v2.reservation_requests (
 request_id uuid primary key,
 proposed_roles jsonb not null,
 created_at timestamptz not null default now()
);
alter table astral_acd_v2.reserved_identities enable row level security;
alter table astral_acd_v2.reservation_requests enable row level security;
revoke all on all tables in schema astral_acd_v2 from public, anon, authenticated, service_role, astral_publisher_worker;

-- A trusted DB operator only. A digest or reservation is not release approval.
-- Exact-request replay acknowledges the original reservation, not current readiness.
create function astral_acd_v2.reserve_batch(p_request_id uuid, p_roles jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $reserve$
declare
 normalized jsonb;
 prior jsonb;
 role_row record;
 mapped_id text;
 current_rev integer;
 current_status text;
begin
 if p_request_id is null or jsonb_typeof(p_roles) is distinct from 'array' then
  raise exception 'INVALID_RESERVATION';
 end if;
 if jsonb_array_length(p_roles) not between 1 and 100 then
  raise exception 'INVALID_RESERVATION';
 end if;
 if exists (select 1 from jsonb_array_elements(p_roles) r(value) where
  jsonb_typeof(value) is distinct from 'object'
  or jsonb_typeof(value->'key') is distinct from 'string'
  or (value->>'key') !~ '^[a-z0-9][a-z0-9-]{0,62}$'
  or jsonb_typeof(value->'characterId') is distinct from 'string'
  or (value->>'characterId') !~ '^CHR-[0-9]{6}$'
  or value->>'characterId' = 'CHR-000000'
  or jsonb_typeof(value->'expectedRevision') is distinct from 'number'
  or (value->>'expectedRevision') !~ '^(0|[1-9][0-9]{0,9})$'
  or (value - 'key' - 'characterId' - 'expectedRevision') <> '{}'::jsonb) then
  raise exception 'INVALID_RESERVATION';
 end if;
 if exists (select 1 from jsonb_array_elements(p_roles) r
   where (r->>'expectedRevision')::bigint > 2147483646)
  or exists (select 1 from jsonb_array_elements(p_roles) r group by r->>'key' having count(*)>1)
  or exists (select 1 from jsonb_array_elements(p_roles) r group by r->>'characterId' having count(*)>1) then
  raise exception 'INVALID_RESERVATION';
 end if;
 select jsonb_agg(value order by (value->>'key') collate "C") into normalized from jsonb_array_elements(p_roles);

 -- Serializes all V2 reservations. Uniqueness constraints remain the final guard.
 lock table astral_acd_v2.reserved_identities in share row exclusive mode;
 select proposed_roles into prior from astral_acd_v2.reservation_requests where request_id=p_request_id;
 if found then
  if prior is distinct from normalized then raise exception 'RESERVATION_REQUEST_CONFLICT'; end if;
  return jsonb_build_object('requestId',p_request_id,'roles',prior,'replayed',true);
 end if;
 for role_row in
  select r->>'key' as role_key,r->>'characterId' as character_id,(r->>'expectedRevision')::integer as expected
  from jsonb_array_elements(normalized) r order by (r->>'characterId') collate "C"
 loop
  select current_revision,status into current_rev,current_status from astral_online.characters
   where character_id=role_row.character_id for share;
  if current_status='retired'
     or (role_row.expected=0 and current_status is not null)
     or (role_row.expected>0 and (current_status is distinct from 'published' or current_rev is distinct from role_row.expected)) then
   raise exception 'RESERVATION_CATALOG_CHANGED';
  end if;
  select character_id into mapped_id from astral_acd_v2.reserved_identities where role_key=role_row.role_key;
  if found and mapped_id<>role_row.character_id then raise exception 'RESERVATION_KEY_CONFLICT'; end if;
  if exists(select 1 from astral_acd_v2.reserved_identities i where i.character_id=role_row.character_id and i.role_key<>role_row.role_key) then
   raise exception 'RESERVATION_ID_CONFLICT';
  end if;
  insert into astral_acd_v2.reserved_identities(role_key,character_id)
   values(role_row.role_key,role_row.character_id) on conflict(role_key) do nothing;
 end loop;
 insert into astral_acd_v2.reservation_requests(request_id,proposed_roles) values(p_request_id,normalized);
 return jsonb_build_object('requestId',p_request_id,'roles',normalized,'replayed',false);
end;
$reserve$;
revoke all on function astral_acd_v2.reserve_batch(uuid,jsonb) from public, anon, authenticated, service_role, astral_publisher_worker;
commit;
