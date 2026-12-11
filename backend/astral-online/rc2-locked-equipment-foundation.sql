-- Locked production foundation: no publisher execution, no enabled control, no public API.
begin;
do $$ begin if current_database() not in ('astral_test','postgres') then raise exception 'UNEXPECTED_DATABASE'; end if; if not exists(select 1 from astral_release_private.authority_control where singleton and enabled=false) then raise exception 'GLOBAL_ISSUANCE_NOT_LOCKED'; end if; end $$;
create table astral_release_private.equipment_control (
 singleton boolean primary key check(singleton), enabled boolean not null default false,
 fingerprint text check(fingerprint ~ '^[a-f0-9]{64}$'), check(not enabled or fingerprint is not null)
);
insert into astral_release_private.equipment_control(singleton) values(true);
create table astral_release_private.equipment_approvals (
 approval_id text primary key check(approval_id ~ '^[A-Za-z0-9_-]{8,100}$'),
 actor uuid not null references astral_online.accounts(user_id),
 equipment_id text not null check(equipment_id ~ '^[A-Za-z0-9_-]{1,80}$'),
 kind text not null check(kind in ('weapon','contract','gear')),
 slot text, check((kind='gear' and slot is not null and slot in ('attack','defense','speed')) or (kind<>'gear' and slot is null)),
 expected_revision integer not null check(expected_revision between 0 and 2147483646),
 source_commit text not null check(source_commit ~ '^[a-f0-9]{40}$'),
 ci_run_id bigint not null check(ci_run_id>0),
 expires_at timestamptz not null,
 fingerprint text not null check(fingerprint ~ '^[a-f0-9]{64}$'),
 package_hash text not null check(package_hash ~ '^[a-f0-9]{64}$'),
 envelope_hash text not null unique check(envelope_hash ~ '^[a-f0-9]{64}$'),
 signature_hash text not null check(signature_hash ~ '^[a-f0-9]{64}$'),
 resource_review_hash text not null check(resource_review_hash ~ '^[a-f0-9]{64}$'),
 battle_review_hash text not null check(battle_review_hash ~ '^[a-f0-9]{64}$'),
 reason text not null check(char_length(trim(reason)) between 1 and 500),
 revoked boolean not null default false
);
create table astral_release_private.equipment_catalog (
 equipment_id text primary key, kind text not null, slot text, current_revision integer not null check(current_revision>0)
);
create table astral_release_private.equipment_versions (
 equipment_id text not null references astral_release_private.equipment_catalog, revision integer not null check(revision>0),
 approval_id text not null unique references astral_release_private.equipment_approvals,
 package_bytes bytea not null check(octet_length(package_bytes) between 1 and 2097152),
 package_hash text not null check(package_hash ~ '^[a-f0-9]{64}$'),
 issued_at timestamptz not null default now(), primary key(equipment_id,revision)
);
alter table astral_release_private.equipment_catalog add constraint current_equipment_revision foreign key(equipment_id,current_revision) references astral_release_private.equipment_versions(equipment_id,revision) deferrable initially deferred;
create table astral_release_private.equipment_events (
 event_id bigint generated always as identity primary key, action text not null check(action in ('configure','approve','revoke','issue')),
 approval_id text references astral_release_private.equipment_approvals, operator_role text not null, reason text not null, created_at timestamptz not null default now()
);
alter table astral_release_private.equipment_control enable row level security;
alter table astral_release_private.equipment_approvals enable row level security;
alter table astral_release_private.equipment_catalog enable row level security;
alter table astral_release_private.equipment_versions enable row level security;
alter table astral_release_private.equipment_events enable row level security;
revoke all on astral_release_private.equipment_control,astral_release_private.equipment_approvals,astral_release_private.equipment_catalog,astral_release_private.equipment_versions,astral_release_private.equipment_events from public,anon,authenticated,service_role,astral_publisher_worker;
revoke all on sequence astral_release_private.equipment_events_event_id_seq from public,anon,authenticated,service_role,astral_publisher_worker;
grant select on astral_release_private.equipment_approvals to astral_publisher_worker;
create policy equipment_worker_read on astral_release_private.equipment_approvals for select to astral_publisher_worker using(true);
-- All controls serialize in global -> equipment -> approval -> catalog order.
create function astral_release_private.configure_equipment(p_enabled boolean,p_fingerprint text,p_reason text)
returns void language plpgsql security invoker set search_path='' as $$
declare g astral_release_private.authority_control%rowtype; e astral_release_private.equipment_control%rowtype;
begin
 if p_enabled is null or p_reason is null or char_length(trim(p_reason)) not between 1 and 500 or (p_fingerprint is not null and p_fingerprint !~ '^[a-f0-9]{64}$') then raise exception 'INVALID_CONTROL';end if;
 select * into g from astral_release_private.authority_control where singleton for share;
 select * into e from astral_release_private.equipment_control where singleton for update;
 if e.enabled and p_fingerprint is distinct from e.fingerprint then raise exception 'LOCK_BEFORE_KEY_ROTATION';end if;
 if p_enabled and (not g.enabled or p_fingerprint is null or p_fingerprint is distinct from g.authority_key_fingerprint) then raise exception 'AUTHORITY_LOCKED';end if;
 if p_fingerprint is distinct from e.fingerprint or not p_enabled then update astral_release_private.equipment_approvals a set revoked=true where not a.revoked and not exists(select 1 from astral_release_private.equipment_versions v where v.approval_id=a.approval_id);end if;
 update astral_release_private.equipment_control set enabled=p_enabled,fingerprint=p_fingerprint where singleton;
 insert into astral_release_private.equipment_events(action,operator_role,reason) values('configure',session_user,trim(p_reason));
end $$;
create function astral_release_private.approve_equipment(p jsonb,p_resource_review text,p_battle_review text)
returns text language plpgsql security invoker set search_path='' as $$
declare g astral_release_private.authority_control%rowtype; e astral_release_private.equipment_control%rowtype; c astral_release_private.equipment_catalog%rowtype; a astral_release_private.equipment_approvals%rowtype;
begin
 select * into g from astral_release_private.authority_control where singleton for share;
 select * into e from astral_release_private.equipment_control where singleton for share;
 if not g.enabled or not e.enabled or e.fingerprint is distinct from g.authority_key_fingerprint then raise exception 'AUTHORITY_LOCKED';end if;
 if jsonb_typeof(p) is distinct from 'object' or p->>'policy' is distinct from 'astral-official-equipment-release-v1' or p->>'authorityKeyFingerprint' is distinct from e.fingerprint then raise exception 'INVALID_APPROVAL';end if;
 a.approval_id:=p->>'approvalId';a.actor:=(p->>'actor')::uuid;a.equipment_id:=p->>'equipmentId';a.kind:=p->>'type';a.slot:=p->>'slot';a.expected_revision:=(p->>'expectedRevision')::int;a.source_commit:=p->>'sourceCommit';a.ci_run_id:=(p->>'ciRunId')::bigint;a.expires_at:=(p->>'expiresAt')::timestamptz;a.fingerprint:=p->>'authorityKeyFingerprint';a.package_hash:=p->>'packageSha256';a.envelope_hash:=p->>'envelopeSha256';a.signature_hash:=p->>'signatureSha256';a.resource_review_hash:=p_resource_review;a.battle_review_hash:=p_battle_review;a.reason:=p->>'reason';a.revoked:=false;
 if a.expires_at is null or a.expires_at<=clock_timestamp() or a.expires_at>clock_timestamp()+interval '24 hours' or (a.expected_revision+1)::text is distinct from p->>'revision' then raise exception 'INVALID_APPROVAL';end if;
 perform 1 from astral_online.accounts where user_id=a.actor and status='active' and authority in ('owner','admin') for share;if not found then raise exception 'PUBLISH_FORBIDDEN';end if;
 select * into c from astral_release_private.equipment_catalog where equipment_id=a.equipment_id for share;
 if coalesce(c.current_revision,0) is distinct from a.expected_revision or (c.equipment_id is not null and (c.kind is distinct from a.kind or c.slot is distinct from a.slot)) then raise exception 'STALE_OR_TYPE_CONFLICT';end if;
 insert into astral_release_private.equipment_approvals select a.*;
 insert into astral_release_private.equipment_events(action,approval_id,operator_role,reason) values('approve',a.approval_id,session_user,a.reason);
 return a.approval_id;
end $$;
create function astral_release_private.revoke_equipment(p_id text,p_reason text)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if p_reason is null or char_length(trim(p_reason)) not between 1 and 500 then raise exception 'INVALID_REASON';end if;
 perform 1 from astral_release_private.equipment_approvals where approval_id=p_id and not revoked for update;if not found then raise exception 'APPROVAL_INVALID';end if;
 if exists(select 1 from astral_release_private.equipment_versions where approval_id=p_id) then raise exception 'APPROVAL_USED';end if;
 update astral_release_private.equipment_approvals set revoked=true where approval_id=p_id;
 insert into astral_release_private.equipment_events(action,approval_id,operator_role,reason) values('revoke',p_id,session_user,trim(p_reason));
end $$;
-- Private worker boundary only. Production runtime must additionally verify Auth/MFA, CI, signature and review artifacts.
create function astral_release_private.issue_equipment(p_actor uuid,p_id text,p_bytes bytea,p_envelope_hash text,p_signature_hash text,p_resource_review text,p_battle_review text)
returns integer language plpgsql security definer set search_path='' as $$
declare g astral_release_private.authority_control%rowtype; e astral_release_private.equipment_control%rowtype; a astral_release_private.equipment_approvals%rowtype; c astral_release_private.equipment_catalog%rowtype; m jsonb; v integer;
begin
 select * into g from astral_release_private.authority_control where singleton for share;
 select * into e from astral_release_private.equipment_control where singleton for share;
 if not g.enabled or not e.enabled or e.fingerprint is distinct from g.authority_key_fingerprint then raise exception 'AUTHORITY_LOCKED';end if;
 select * into a from astral_release_private.equipment_approvals where approval_id=p_id for update;
 if not found or a.revoked or a.expires_at<=clock_timestamp() or a.fingerprint is distinct from e.fingerprint then raise exception 'APPROVAL_INVALID';end if;
 if a.actor is distinct from p_actor or a.envelope_hash is distinct from p_envelope_hash or a.signature_hash is distinct from p_signature_hash or a.resource_review_hash is distinct from p_resource_review or a.battle_review_hash is distinct from p_battle_review or p_bytes is null or octet_length(p_bytes) not between 1 and 2097152 or a.package_hash is distinct from encode(sha256(p_bytes),'hex') then raise exception 'APPROVAL_MISMATCH';end if;
 perform 1 from astral_online.accounts where user_id=p_actor and status='active' and authority in ('owner','admin') for share;if not found then raise exception 'PUBLISH_FORBIDDEN';end if;
 if exists(select 1 from astral_release_private.equipment_versions where approval_id=p_id) then raise exception 'APPROVAL_USED';end if;
 m:=convert_from(p_bytes,'UTF8')::jsonb->'manifest';v:=a.expected_revision+1;
 if m->>'format' is distinct from 'astral-equipment-package' or m->>'schema' is distinct from '1' or m->>'id' is distinct from a.equipment_id or m->>'type' is distinct from a.kind or m->>'slot' is distinct from a.slot or m->>'revision' is distinct from v::text then raise exception 'PACKAGE_IDENTITY';end if;
 -- Advisory transaction lock serializes first insertion as well as subsequent updates.
 perform pg_advisory_xact_lock(hashtextextended('ael:'||a.equipment_id,0));
 select * into c from astral_release_private.equipment_catalog where equipment_id=a.equipment_id for update;
 if coalesce(c.current_revision,0)<>a.expected_revision or (c.equipment_id is not null and (c.kind is distinct from a.kind or c.slot is distinct from a.slot)) then raise exception 'STALE_OR_TYPE_CONFLICT';end if;
 if c.equipment_id is null then insert into astral_release_private.equipment_catalog values(a.equipment_id,a.kind,a.slot,v);end if;
 insert into astral_release_private.equipment_versions(equipment_id,revision,approval_id,package_bytes,package_hash) values(a.equipment_id,v,p_id,p_bytes,a.package_hash);
 update astral_release_private.equipment_catalog set current_revision=v where equipment_id=a.equipment_id;
 insert into astral_release_private.equipment_events(action,approval_id,operator_role,reason) values('issue',p_id,session_user,a.reason);
 return v;
end $$;
revoke all on function astral_release_private.configure_equipment(boolean,text,text),astral_release_private.approve_equipment(jsonb,text,text),astral_release_private.revoke_equipment(text,text),astral_release_private.issue_equipment(uuid,text,bytea,text,text,text,text) from public,anon,authenticated,service_role,astral_publisher_worker;
grant execute on function astral_release_private.issue_equipment(uuid,text,bytea,text,text,text,text) to astral_publisher_worker;
create table astral_release_private.equipment_revocations(
 equipment_id text not null,revision integer not null,actor uuid not null references astral_online.accounts(user_id),reason text not null check(char_length(trim(reason)) between 1 and 500),revoked_at timestamptz not null default clock_timestamp(),primary key(equipment_id,revision),foreign key(equipment_id,revision) references astral_release_private.equipment_versions(equipment_id,revision)
);
alter table astral_release_private.equipment_revocations enable row level security;
revoke all on astral_release_private.equipment_revocations from public,anon,authenticated,service_role,astral_publisher_worker;
-- Emergency withdrawal can occur while publishing is locked. It never deletes immutable history.
create function astral_release_private.withdraw_equipment(p_actor uuid,p_id text,p_revision integer,p_reason text)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if p_reason is null or char_length(trim(p_reason)) not between 1 and 500 then raise exception 'INVALID_REASON';end if;
 perform 1 from astral_online.accounts where user_id=p_actor and status='active' and authority='owner' for share;
 if not found then raise exception 'WITHDRAW_FORBIDDEN';end if;
 perform pg_advisory_xact_lock(hashtextextended('ael:'||p_id,0));
 perform 1 from astral_release_private.equipment_versions where equipment_id=p_id and revision=p_revision;
 if not found then raise exception 'VERSION_NOT_FOUND';end if;
 insert into astral_release_private.equipment_revocations(equipment_id,revision,actor,reason) values(p_id,p_revision,p_actor,trim(p_reason));
end $$;
-- Owner-controlled read projection, not a public endpoint. A withdrawn latest revision is omitted;
-- never silently point current_revision at an older version.
create view astral_release_private.equipment_feed_candidates with (security_invoker=true) as
select v.equipment_id,v.revision,v.package_bytes,v.package_hash,v.approval_id
from astral_release_private.equipment_catalog c join astral_release_private.equipment_versions v on v.equipment_id=c.equipment_id and v.revision=c.current_revision
where not exists(select 1 from astral_release_private.equipment_revocations r where r.equipment_id=v.equipment_id and r.revision=v.revision);
revoke all on astral_release_private.equipment_feed_candidates from public,anon,authenticated,service_role,astral_publisher_worker;
revoke all on function astral_release_private.withdraw_equipment(uuid,text,integer,text) from public,anon,authenticated,service_role,astral_publisher_worker;

alter table astral_release_private.equipment_control add constraint equipment_rc2_deployment_lock check (enabled=false);
revoke all on astral_release_private.equipment_approvals from astral_publisher_worker;
drop policy equipment_worker_read on astral_release_private.equipment_approvals;
revoke all on function astral_release_private.issue_equipment(uuid,text,bytea,text,text,text,text) from astral_publisher_worker;
revoke all on astral_release_private.equipment_control,astral_release_private.equipment_approvals,astral_release_private.equipment_catalog,astral_release_private.equipment_versions,astral_release_private.equipment_events,astral_release_private.equipment_revocations,astral_release_private.equipment_feed_candidates from authenticator;
revoke all on sequence astral_release_private.equipment_events_event_id_seq from authenticator;
revoke all on function astral_release_private.configure_equipment(boolean,text,text),astral_release_private.approve_equipment(jsonb,text,text),astral_release_private.revoke_equipment(text,text),astral_release_private.issue_equipment(uuid,text,bytea,text,text,text,text),astral_release_private.withdraw_equipment(uuid,text,integer,text) from authenticator;
commit;
