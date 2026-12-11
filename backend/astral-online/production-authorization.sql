-- Alpha 3C.3B: owner-only approval controls, default locked.
begin;
create table astral_release_private.authority_control (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 authority_key_fingerprint text check(authority_key_fingerprint ~ '^[a-f0-9]{64}$'),
 updated_at timestamptz not null default now(),
 check(not enabled or authority_key_fingerprint is not null)
);
insert into astral_release_private.authority_control(singleton) values(true);
create table astral_release_private.approval_events (
 event_id bigint generated always as identity primary key,
 approval_id text references astral_release_private.approvals,
 action text not null check(action in ('create','revoke','lock','unlock','configure_key')),
 operator_role text not null,
 reason text not null check(char_length(reason) between 1 and 500),
 created_at timestamptz not null default now()
);
alter table astral_release_private.authority_control enable row level security;
alter table astral_release_private.approval_events enable row level security;
revoke all on astral_release_private.authority_control,astral_release_private.approval_events from public,anon,authenticated,service_role,astral_publisher_worker;
-- Owner-only control. Lock serializes with issuance; rotate keys only while locked.
create function astral_release_private.configure_authority(p_enabled boolean,p_fingerprint text,p_reason text)
returns void language plpgsql security invoker set search_path='' as $config$
declare old astral_release_private.authority_control%rowtype;
begin
 if p_enabled is null or p_reason is null or char_length(trim(p_reason)) not between 1 and 500 or (p_fingerprint is not null and p_fingerprint !~ '^[a-f0-9]{64}$') then raise exception 'INVALID_CONTROL'; end if;
 select * into old from astral_release_private.authority_control where singleton for update;
 if not found then raise exception 'CONTROL_MISSING'; end if;
 if old.enabled and p_fingerprint is distinct from old.authority_key_fingerprint then raise exception 'LOCK_BEFORE_KEY_ROTATION'; end if;
 if p_enabled and (p_fingerprint is null or not exists(select 1 from astral_online.accounts where status='active' and authority in ('admin','owner'))) then raise exception 'AUTHORITY_NOT_READY'; end if;
 if p_fingerprint is distinct from old.authority_key_fingerprint then
  update astral_release_private.approvals a set revoked=true where not a.revoked and not exists(select 1 from astral_release_private.issuance i where i.approval_id=a.approval_id);
 end if;
 update astral_release_private.authority_control set enabled=p_enabled,authority_key_fingerprint=p_fingerprint,updated_at=now() where singleton;
 insert into astral_release_private.approval_events(action,operator_role,reason) values(case when p_enabled then 'unlock' when p_fingerprint is distinct from old.authority_key_fingerprint then 'configure_key' else 'lock' end,session_user,trim(p_reason));
end; $config$;
alter table astral_release_private.approvals add column authority_key_fingerprint text check(authority_key_fingerprint ~ '^[a-f0-9]{64}$');
create function astral_release_private.create_approval(p jsonb,p_reason text)
returns text language plpgsql security invoker set search_path='' as $approval$
declare c astral_release_private.authority_control%rowtype; actor_id uuid; expected integer; expiry timestamptz; cid text; old_rev integer; old_status text;
begin
 if p_reason is null or char_length(trim(p_reason)) not between 1 and 500 or jsonb_typeof(p) is distinct from 'object' then raise exception 'INVALID_APPROVAL';end if;
 select * into c from astral_release_private.authority_control where singleton for share;
 if not found or not c.enabled then raise exception 'AUTHORITY_LOCKED';end if;
 actor_id:=(p->>'actor')::uuid;expected:=(p->>'expected_revision')::integer;expiry:=(p->>'expires_at')::timestamptz;cid:=p->>'character_id';
 if expiry is null or expiry<=clock_timestamp() or expiry>clock_timestamp()+interval '24 hours' or expected is null or expected not between 0 and 2147483646 or cid is null or cid !~ '^CHR-[0-9]{6}$' or p->>'authority_key_fingerprint' is distinct from c.authority_key_fingerprint or p->'payload'->>'character_id' is distinct from cid or p->'payload'->>'revision' is distinct from (expected+1)::text then raise exception 'INVALID_APPROVAL';end if;
 perform 1 from astral_online.accounts where user_id=actor_id and status='active' and authority in ('admin','owner') for share;
 if not found then raise exception 'PUBLISH_FORBIDDEN';end if;
 select current_revision,status into old_rev,old_status from astral_online.characters where character_id=cid for share;
 if coalesce(old_rev,0)<>expected or old_status='retired' then raise exception 'STALE_OR_RETIRED';end if;
 insert into astral_release_private.approvals(approval_id,actor,character_id,expected_revision,source_commit,ci_run_id,client_version_code,resource_version,manifest_sha256,envelope_sha256,package_sha256,payload,expires_at,authority_key_fingerprint)
 values(p->>'approval_id',actor_id,cid,expected,p->>'source_commit',(p->>'ci_run_id')::bigint,(p->>'client_version_code')::bigint,(p->>'resource_version')::bigint,p->>'manifest_sha256',p->>'envelope_sha256',p->>'package_sha256',p->'payload',expiry,c.authority_key_fingerprint);
 insert into astral_release_private.approval_events(approval_id,action,operator_role,reason) values(p->>'approval_id','create',session_user,trim(p_reason));
 return p->>'approval_id';
end;$approval$;
create function astral_release_private.revoke_approval(p_id text,p_reason text)
returns void language plpgsql security invoker set search_path='' as $revoke$
begin
 if p_reason is null or char_length(trim(p_reason)) not between 1 and 500 then raise exception 'INVALID_REASON';end if;
 perform 1 from astral_release_private.approvals where approval_id=p_id and not revoked for update;
 if not found then raise exception 'APPROVAL_INVALID';end if;
 if exists(select 1 from astral_release_private.issuance where approval_id=p_id) then raise exception 'APPROVAL_USED';end if;
 update astral_release_private.approvals set revoked=true where approval_id=p_id;
 insert into astral_release_private.approval_events(approval_id,action,operator_role,reason) values(p_id,'revoke',session_user,trim(p_reason));
end;$revoke$;
-- Wrap existing atomic transaction; the old function is now inaccessible to workers.
alter function astral_release_private.issue(uuid,text,jsonb,text,text,text,bigint,bigint,bigint,text) rename to issue_bound_internal;
revoke all on function astral_release_private.issue_bound_internal(uuid,text,jsonb,text,text,text,bigint,bigint,bigint,text) from public,anon,authenticated,service_role,astral_publisher_worker;
create function astral_release_private.issue(p_actor uuid,p_approval_id text,p_payload jsonb,p_envelope_sha256 text,p_package_sha256 text,p_source_commit text,p_ci_run_id bigint,p_client_version_code bigint,p_resource_version bigint,p_manifest_sha256 text)
returns integer language plpgsql security definer set search_path='' as $issue$
declare c astral_release_private.authority_control%rowtype;
begin
 select * into c from astral_release_private.authority_control where singleton for share;
 if not found or not c.enabled then raise exception 'AUTHORITY_LOCKED';end if;
 if not exists(select 1 from astral_release_private.approvals where approval_id=p_approval_id and authority_key_fingerprint=c.authority_key_fingerprint) then raise exception 'APPROVAL_KEY_MISMATCH';end if;
 return astral_release_private.issue_bound_internal(p_actor,p_approval_id,p_payload,p_envelope_sha256,p_package_sha256,p_source_commit,p_ci_run_id,p_client_version_code,p_resource_version,p_manifest_sha256);
end;$issue$;
revoke all on function astral_release_private.configure_authority(boolean,text,text),astral_release_private.create_approval(jsonb,text),astral_release_private.revoke_approval(text,text) from public,anon,authenticated,service_role,astral_publisher_worker;
revoke all on function astral_release_private.issue(uuid,text,jsonb,text,text,text,bigint,bigint,bigint,text) from public,anon,authenticated,service_role;
grant execute on function astral_release_private.issue(uuid,text,jsonb,text,text,text,bigint,bigint,bigint,text) to astral_publisher_worker;
commit;
