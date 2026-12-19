-- Isolated acceptance only. Apply after batch-activation.sql.
begin;
create table astral_acd_v2.owner_reviews (
 review_id uuid primary key,
 request_id uuid not null references astral_acd_v2.reservation_requests,
 owner_id uuid not null,
 session_id uuid not null,
 authority_generation bigint not null,
 review_sha256 text not null check(review_sha256 ~ '^[a-f0-9]{64}$'),
 expires_at timestamptz not null,
 approval_document jsonb not null,
 confirmed_at timestamptz
);
alter table astral_acd_v2.owner_reviews enable row level security;
revoke all on astral_acd_v2.owner_reviews from public,anon,authenticated,service_role,astral_publisher_worker;

-- Serialize with revocation, AAL downgrade or factor removal inside the
-- same transaction as the review write. Identity comes from server-verified
-- Auth, never from the request body.
create function astral_acd_v2.require_live_owner_session(p_owner uuid,p_session uuid)
returns void language plpgsql security invoker set search_path='' as $live$
begin
 perform 1 from auth.users where id=p_owner and email_confirmed_at is not null and not is_anonymous for share;
 if not found then raise exception 'BATCH_OWNER_SESSION_CHANGED';end if;
 perform 1 from auth.sessions where id=p_session and user_id=p_owner and aal::text='aal2'
  and (not_after is null or not_after>clock_timestamp()) for share;
 if not found then raise exception 'BATCH_OWNER_SESSION_CHANGED';end if;
 perform 1 from auth.mfa_factors where user_id=p_owner and factor_type='totp' and status='verified'
  order by id limit 1 for share;
 if not found then raise exception 'BATCH_OWNER_SESSION_CHANGED';end if;
end;$live$;
revoke all on function astral_acd_v2.require_live_owner_session(uuid,uuid)
 from public,anon,authenticated,service_role,astral_publisher_worker;

-- Authenticated Identity and validated artifact enter only from trusted server
-- code; these remain operator-only and do not authenticate JWTs themselves.
create function astral_acd_v2.save_owner_review(p_record jsonb,p_document jsonb)
returns void language plpgsql security invoker set search_path='' as $save$
declare expiry timestamptz:=to_timestamp((p_record->>'expiresAt')::double precision/1000);
begin
 if expiry is null or expiry<=clock_timestamp() or expiry>clock_timestamp()+interval '5 minutes'
  or p_document->>'request_id' is distinct from p_record->>'requestId'
  or (p_document->>'target') is distinct from 'isolated-acceptance'
  or octet_length(p_document::text)>32000000 then raise exception 'INVALID_OWNER_REVIEW';end if;
 perform 1 from astral_release_private.authority_control where singleton and enabled
  and authority_key_fingerprint=p_document->>'authority_key_fingerprint' for share;
 if not found then raise exception 'BATCH_AUTHORITY_CHANGED';end if;
 perform 1 from astral_online.accounts where user_id=(p_record->>'ownerId')::uuid and authority='owner' and status='active' for share;
 if not found then raise exception 'BATCH_OWNER_REQUIRED';end if;
 perform astral_acd_v2.require_live_owner_session((p_record->>'ownerId')::uuid,(p_record->>'sessionId')::uuid);
 insert into astral_acd_v2.owner_reviews(review_id,request_id,owner_id,session_id,authority_generation,review_sha256,expires_at,approval_document)
 values((p_record->>'reviewId')::uuid,(p_record->>'requestId')::uuid,(p_record->>'ownerId')::uuid,
  (p_record->>'sessionId')::uuid,(select coalesce(max(event_id),0) from astral_release_private.approval_events
   where action in ('lock','unlock','configure_key')),p_record->>'reviewSha256',expiry,p_document);
end;$save$;

create function astral_acd_v2.get_owner_review(p_id uuid)
returns jsonb language sql stable security invoker set search_path='' as $get$
 select jsonb_build_object('reviewId',review_id,'requestId',request_id,'ownerId',owner_id,'sessionId',session_id,
   'reviewSha256',review_sha256,'expiresAt',floor(extract(epoch from expires_at)*1000)::bigint)
 from astral_acd_v2.owner_reviews where review_id=p_id;
$get$;

create function astral_acd_v2.confirm_owner_review(p_record jsonb,p_document jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $confirm$
declare r astral_acd_v2.owner_reviews%rowtype; auth_row astral_acd_v2.batch_authorizations%rowtype;
begin
 -- Share authority lock before account and review locks to agree with activation/key rotation.
 perform 1 from astral_release_private.authority_control where singleton and enabled for share;
 if not found then raise exception 'AUTHORITY_LOCKED';end if;
 perform 1 from astral_online.accounts where user_id=(p_record->>'ownerId')::uuid and authority='owner' and status='active' for share;
 if not found then raise exception 'BATCH_OWNER_REQUIRED';end if;
 perform astral_acd_v2.require_live_owner_session((p_record->>'ownerId')::uuid,(p_record->>'sessionId')::uuid);
 select * into r from astral_acd_v2.owner_reviews where review_id=(p_record->>'reviewId')::uuid for update;
 if not found or r.request_id::text is distinct from p_record->>'requestId'
  or r.owner_id::text is distinct from p_record->>'ownerId'
  or r.session_id::text is distinct from p_record->>'sessionId'
  or r.review_sha256 is distinct from p_record->>'reviewSha256'
  or floor(extract(epoch from r.expires_at)*1000)::bigint is distinct from (p_record->>'expiresAt')::bigint
  or r.expires_at<=clock_timestamp() or r.approval_document is distinct from p_document
 then raise exception 'BATCH_REVIEW_INVALID';end if;
 if r.authority_generation is distinct from (select coalesce(max(event_id),0) from astral_release_private.approval_events
   where action in ('lock','unlock','configure_key')) then raise exception 'BATCH_AUTHORITY_CHANGED';end if;
 if r.confirmed_at is null then
  perform astral_acd_v2.authorize_acceptance_batch(r.review_id,r.request_id,r.owner_id,
   p_document->>'candidate_sha256',r.expires_at,r.approval_document);
  update astral_acd_v2.owner_reviews set confirmed_at=clock_timestamp() where review_id=r.review_id;
 else
  select * into auth_row from astral_acd_v2.batch_authorizations where authorization_id=r.review_id for share;
  if not found or auth_row.revoked_at is not null or auth_row.receipt is not null or auth_row.expires_at<=clock_timestamp()
    or auth_row.authority_generation is distinct from
      (select coalesce(max(event_id),0) from astral_release_private.approval_events where action in ('lock','unlock','configure_key'))
   then raise exception 'BATCH_AUTHORIZATION_INACTIVE';end if;
 end if;
 return jsonb_build_object('authorizationId',r.review_id,'status','AUTHORIZED_NOT_ACTIVATED');
end;$confirm$;
revoke all on function astral_acd_v2.save_owner_review(jsonb,jsonb),astral_acd_v2.get_owner_review(uuid),
 astral_acd_v2.confirm_owner_review(jsonb,jsonb)
 from public,anon,authenticated,service_role,astral_publisher_worker;
commit;
