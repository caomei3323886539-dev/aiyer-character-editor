-- Acceptance only. No public RPC, no grants and no live Owner-session bridge.
begin;
create table astral_acd_v2.batch_authorizations (
 authorization_id uuid primary key,
 request_id uuid not null references astral_acd_v2.reservation_requests,
 owner_id uuid not null,
 candidate_sha256 text not null check(candidate_sha256 ~ '^[a-f0-9]{64}$'),
 authority_fingerprint text not null,
 authority_generation bigint not null,
 expires_at timestamptz not null,
 approval_document jsonb not null,
 authorized_at timestamptz not null default clock_timestamp(),
 revoked_at timestamptz,
 receipt jsonb,
 check(revoked_at is null or receipt is null)
);
alter table astral_acd_v2.batch_authorizations enable row level security;
revoke all on astral_acd_v2.batch_authorizations from public,anon,authenticated,service_role,astral_publisher_worker;

-- Invoker is the trusted DB operator. This is NOT authentication or MFA;
-- an eventual trusted bridge must authenticate the Owner and verify both
-- the exact batch review and V1 signatures before invoking this function.
create function astral_acd_v2.authorize_acceptance_batch(p_id uuid,p_request uuid,p_owner uuid,p_candidate text,p_expiry timestamptz,p_document jsonb)
returns void language plpgsql security invoker set search_path='' as $authorize$
declare
 c astral_release_private.authority_control%rowtype;
 reserved jsonb;
 items jsonb;
 produced jsonb;
 m jsonb;
begin
 if p_id is null or p_candidate is null or p_candidate !~ '^[a-f0-9]{64}$'
   or p_expiry is null or p_expiry<=clock_timestamp() or p_expiry>clock_timestamp()+interval '15 minutes'
   or jsonb_typeof(p_document) is distinct from 'object' or octet_length(p_document::text)>32000000
   or p_document->>'target' is distinct from 'isolated-acceptance'
   or p_document->>'schema' is distinct from 'acd-activation/2'
   or p_document->'pools' is distinct from '[]'::jsonb
   or p_document->>'request_id' is distinct from p_request::text
   or p_document->>'candidate_sha256' is distinct from p_candidate
   or coalesce(p_document->>'source_commit','') !~ '^[a-f0-9]{40}$'
   or coalesce(p_document->>'manifest_sha256','') !~ '^[a-f0-9]{64}$'
   or coalesce(p_document->>'ci_run_id','') !~ '^[1-9][0-9]{0,15}$'
   or coalesce(p_document->>'client_version_code','') !~ '^[1-9][0-9]{0,15}$'
   or coalesce(p_document->>'resource_version','') !~ '^[1-9][0-9]{0,15}$'
   or jsonb_typeof(p_document->'members') is distinct from 'array'
   then raise exception 'INVALID_BATCH_AUTHORIZATION'; end if;
 items:=p_document->'members';
 if jsonb_array_length(items) not between 1 and 100 then raise exception 'INVALID_BATCH_AUTHORIZATION'; end if;
 select * into c from astral_release_private.authority_control where singleton for share;
 if not found or not c.enabled then raise exception 'AUTHORITY_LOCKED'; end if;
 if p_document->>'authority_key_fingerprint' is distinct from c.authority_key_fingerprint then
  raise exception 'BATCH_AUTHORITY_KEY_MISMATCH'; end if;
 perform 1 from astral_online.accounts where user_id=p_owner and status='active' and authority='owner' for share;
 if not found then raise exception 'BATCH_OWNER_REQUIRED'; end if;
 select proposed_roles into reserved from astral_acd_v2.reservation_requests where request_id=p_request;
 select jsonb_agg(jsonb_build_object('key',v->'key','characterId',v->'character_id',
  'expectedRevision',v->'expected_revision') order by (v->>'key') collate "C")
  into produced from jsonb_array_elements(items) v;
 if reserved is null or produced is distinct from reserved then raise exception 'BATCH_MEMBERSHIP_MISMATCH'; end if;
 if exists(select 1 from jsonb_array_elements(items) v group by v->>'approval_id' having count(*)>1)
    or exists(select 1 from jsonb_array_elements(items) v group by v->>'envelope_sha256' having count(*)>1)
    then raise exception 'DUPLICATE_BATCH_RECEIPT'; end if;
 for m in select value from jsonb_array_elements(items) loop
  if coalesce(m->>'approval_id','') !~ '^[A-Za-z0-9_-]{8,100}$'
     or coalesce(m->>'envelope_sha256','') !~ '^[a-f0-9]{64}$'
     or coalesce(m->>'package_sha256','') !~ '^[a-f0-9]{64}$'
     or m->'pool_ids' is distinct from '[]'::jsonb
     or m->'payload'->>'character_id' is distinct from m->>'character_id'
     or m->'payload'->>'revision' is distinct from ((m->>'expected_revision')::integer+1)::text
     then raise exception 'INVALID_BATCH_MEMBER'; end if;
 end loop;
 insert into astral_acd_v2.batch_authorizations(authorization_id,request_id,owner_id,candidate_sha256,authority_fingerprint,authority_generation,expires_at,approval_document)
 values(p_id,p_request,p_owner,p_candidate,c.authority_key_fingerprint,(select coalesce(max(event_id),0) from astral_release_private.approval_events where action in ('lock','unlock','configure_key')),p_expiry,p_document);
end;$authorize$;

create function astral_acd_v2.revoke_acceptance_batch(p_id uuid,p_owner uuid)
returns void language plpgsql security invoker set search_path='' as $revoke$
begin
 perform 1 from astral_online.accounts where user_id=p_owner and status='active' and authority='owner' for share;
 if not found then raise exception 'BATCH_OWNER_REQUIRED'; end if;
 update astral_acd_v2.batch_authorizations set revoked_at=clock_timestamp()
  where authorization_id=p_id and owner_id=p_owner and receipt is null and revoked_at is null;
 if not found then raise exception 'BATCH_NOT_REVOCABLE'; end if;
end;$revoke$;

create function astral_acd_v2.activate_acceptance_batch(p_id uuid,p_owner uuid,p_candidate text)
returns jsonb language plpgsql security invoker set search_path='' as $activate$
declare
 c astral_release_private.authority_control%rowtype;
 a astral_acd_v2.batch_authorizations%rowtype;
 m jsonb;
 p jsonb;
 src text;
 manifest text;
 run bigint;
 build bigint;
 resource bigint;
 rev integer;
 old_revision integer;
 old_status text;
 published jsonb:='[]'::jsonb;
begin
 -- Serialize with V1 issuance and key rotation before locking account or release rows.
 select * into c from astral_release_private.authority_control where singleton for update;
 perform 1 from astral_online.accounts where user_id=p_owner and status='active' and authority='owner' for share;
 if not found then raise exception 'BATCH_OWNER_REQUIRED'; end if;
 select * into a from astral_acd_v2.batch_authorizations where authorization_id=p_id for update;
 if not found or a.owner_id is distinct from p_owner or a.candidate_sha256 is distinct from p_candidate then
  raise exception 'BATCH_AUTHORIZATION_MISMATCH'; end if;
 -- The exact committed receipt is safe to return after a lost response. It does
 -- not certify that the current catalog still points to these revisions.
 if a.receipt is not null then return a.receipt; end if;
 if a.revoked_at is not null or a.expires_at<=clock_timestamp() then raise exception 'BATCH_AUTHORIZATION_INACTIVE'; end if;
 if c.enabled is distinct from true or a.authority_fingerprint is distinct from c.authority_key_fingerprint
   or a.authority_generation is distinct from (select coalesce(max(event_id),0) from astral_release_private.approval_events where action in ('lock','unlock','configure_key')) then raise exception 'BATCH_AUTHORITY_CHANGED'; end if;
 src:=a.approval_document->>'source_commit';
 manifest:=a.approval_document->>'manifest_sha256';
 run:=(a.approval_document->>'ci_run_id')::bigint;
 build:=(a.approval_document->>'client_version_code')::bigint;
 resource:=(a.approval_document->>'resource_version')::bigint;
 for m in select value from jsonb_array_elements(a.approval_document->'members') order by (value->>'character_id') collate "C" loop
  select current_revision,status into old_revision,old_status from astral_online.characters
   where character_id=m->>'character_id' for update;
  if ((m->>'expected_revision')::integer=0 and found)
    or ((m->>'expected_revision')::integer>0 and
      (old_status is distinct from 'published' or old_revision is distinct from (m->>'expected_revision')::integer))
    then raise exception 'BATCH_CATALOG_CHANGED'; end if;
  p:=m||jsonb_build_object('actor',p_owner,'expires_at',a.expires_at,'authority_key_fingerprint',a.authority_fingerprint,
     'source_commit',src,'ci_run_id',run,'client_version_code',build,'resource_version',resource,'manifest_sha256',manifest);
  -- Create the V1 approval INSIDE this transaction. No pre-authorized
  -- V1 entries can be individually consumed by another worker.
  perform astral_release_private.create_approval(p,'ACD V2 isolated batch '||a.authorization_id::text);
  rev:=astral_release_private.issue(p_owner,p->>'approval_id',p->'payload',p->>'envelope_sha256',
     p->>'package_sha256',src,run,build,resource,manifest);
  published:=published||jsonb_build_array(jsonb_build_object('characterId',m->>'character_id','revision',rev));
 end loop;
 if a.expires_at<=clock_timestamp() then raise exception 'BATCH_AUTHORIZATION_INACTIVE'; end if;
 a.receipt:=jsonb_build_object('authorizationId',p_id,'requestId',a.request_id,'candidateSha256',p_candidate,'roles',published,
   'target','isolated-acceptance');
 update astral_acd_v2.batch_authorizations set receipt=a.receipt where authorization_id=p_id;
 return a.receipt;
end;$activate$;

revoke all on function astral_acd_v2.authorize_acceptance_batch(uuid,uuid,uuid,text,timestamptz,jsonb),
 astral_acd_v2.revoke_acceptance_batch(uuid,uuid),astral_acd_v2.activate_acceptance_batch(uuid,uuid,text)
 from public,anon,authenticated,service_role,astral_publisher_worker;
commit;
