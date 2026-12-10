-- Candidate only. Apply after publisher.sql in isolated CI; no live deployment.
begin;
create role astral_publisher_worker nologin noinherit;
create schema astral_release_private;
revoke all on schema astral_release_private from public,anon,authenticated,service_role;
grant usage on schema astral_release_private to astral_publisher_worker;
create table astral_release_private.approvals (
 approval_id text primary key check(approval_id ~ '^[A-Za-z0-9_-]{8,100}$'),
 actor uuid not null,
 character_id text not null check(character_id ~ '^CHR-[0-9]{6}$'),
 expected_revision integer not null check(expected_revision between 0 and 2147483646),
 source_commit text not null check(source_commit ~ '^[a-f0-9]{40}$'),
 ci_run_id bigint not null check(ci_run_id>0),
 client_version_code bigint not null check(client_version_code>=131),
 resource_version bigint not null check(resource_version>0),
 manifest_sha256 text not null check(manifest_sha256 ~ '^[a-f0-9]{64}$'),
 envelope_sha256 text not null check(envelope_sha256 ~ '^[a-f0-9]{64}$'),
 package_sha256 text not null check(package_sha256 ~ '^[a-f0-9]{64}$'),
 payload jsonb not null check(jsonb_typeof(payload)='object'),
 expires_at timestamptz not null,
 revoked boolean not null default false
);
create table astral_release_private.resource_floor (
 client_version_code bigint primary key,
 resource_version bigint not null check(resource_version>0),
 manifest_sha256 text not null check(manifest_sha256 ~ '^[a-f0-9]{64}$')
);
create table astral_release_private.issuance (
 approval_id text primary key references astral_release_private.approvals,
 actor uuid not null,
 character_id text not null,
 revision integer not null,
 envelope_sha256 text not null unique,
 source_commit text not null,
 ci_run_id bigint not null,
 client_version_code bigint not null,
 resource_version bigint not null,
 created_at timestamptz not null default now(),
 foreign key(character_id,revision) references astral_online.character_versions(character_id,revision),
 unique(character_id,revision)
);
alter table astral_release_private.approvals enable row level security;
alter table astral_release_private.resource_floor enable row level security;
alter table astral_release_private.issuance enable row level security;
revoke all on all tables in schema astral_release_private from public,anon,authenticated,service_role,astral_publisher_worker;
grant select on astral_release_private.approvals to astral_publisher_worker;
create policy read_approval on astral_release_private.approvals for select to astral_publisher_worker using (true);
-- Disable legacy shortcut and direct catalog mutations for the normal account service.
revoke execute on function public.astral_publish_character(uuid,jsonb,integer) from service_role;
revoke insert,update,delete,truncate on astral_online.characters,astral_online.character_versions,astral_online.release_history from service_role;
-- Private definer is intentionally restricted to the dedicated server-only worker.
-- The trusted worker authenticates the actor upstream; database checks approved identity and current authority.
create function astral_release_private.issue(p_actor uuid,p_approval_id text,p_payload jsonb,p_envelope_sha256 text,p_package_sha256 text,p_source_commit text,p_ci_run_id bigint,p_client_version_code bigint,p_resource_version bigint,p_manifest_sha256 text)
returns integer language plpgsql security definer set search_path='' as $issue$
declare a astral_release_private.approvals%rowtype; f astral_release_private.resource_floor%rowtype; rev integer;
begin
 select * into a from astral_release_private.approvals where approval_id=p_approval_id for update;
 if not found or a.revoked or a.expires_at<=clock_timestamp() then raise exception 'APPROVAL_INVALID'; end if;
 if a.actor is distinct from p_actor or a.payload is distinct from p_payload or a.envelope_sha256 is distinct from p_envelope_sha256
 or a.package_sha256 is distinct from p_package_sha256 or a.source_commit is distinct from p_source_commit or a.ci_run_id is distinct from p_ci_run_id
 or a.client_version_code is distinct from p_client_version_code or a.resource_version is distinct from p_resource_version or a.manifest_sha256 is distinct from p_manifest_sha256
 or a.character_id is distinct from p_payload->>'character_id' or (a.expected_revision+1)::text is distinct from p_payload->>'revision' then raise exception 'APPROVAL_MISMATCH'; end if;
 if exists(select 1 from astral_release_private.issuance where approval_id=a.approval_id) then raise exception 'APPROVAL_USED'; end if;
 insert into astral_release_private.resource_floor values(a.client_version_code,a.resource_version,a.manifest_sha256) on conflict(client_version_code) do nothing;
 select * into f from astral_release_private.resource_floor where client_version_code=a.client_version_code for update;
 if a.resource_version<f.resource_version or (a.resource_version=f.resource_version and a.manifest_sha256<>f.manifest_sha256) then raise exception 'RESOURCE_STALE_OR_CONFLICT'; end if;
 rev:=public.astral_publish_character(p_actor,p_payload,a.expected_revision);
 insert into astral_release_private.issuance(approval_id,actor,character_id,revision,envelope_sha256,source_commit,ci_run_id,client_version_code,resource_version)
 values(a.approval_id,p_actor,a.character_id,rev,a.envelope_sha256,a.source_commit,a.ci_run_id,a.client_version_code,a.resource_version);
 update astral_release_private.resource_floor set resource_version=a.resource_version,manifest_sha256=a.manifest_sha256 where client_version_code=a.client_version_code;
 return rev;
end; $issue$;
revoke all on function astral_release_private.issue(uuid,text,jsonb,text,text,text,bigint,bigint,bigint,text) from public,anon,authenticated,service_role;
grant execute on function astral_release_private.issue(uuid,text,jsonb,text,text,text,bigint,bigint,bigint,text) to astral_publisher_worker;
commit;
