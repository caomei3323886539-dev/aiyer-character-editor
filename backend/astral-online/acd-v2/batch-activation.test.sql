-- The calling harness sets acd_test.verified_document from an offline verified
-- Felicia fixture (real signed assets and disposable test Owner key).
begin;
do $acl$
declare r text;
begin
 foreach r in array array['anon','authenticated','service_role','astral_publisher_worker'] loop
  if has_schema_privilege(r,'astral_acd_v2','usage')
   or has_table_privilege(r,'astral_acd_v2.batch_authorizations','select,insert,update')
   or has_function_privilege(r,'astral_acd_v2.authorize_acceptance_batch(uuid,uuid,uuid,text,timestamptz,jsonb)','execute')
   or has_function_privilege(r,'astral_acd_v2.activate_acceptance_batch(uuid,uuid,text)','execute')
   or has_function_privilege(r,'astral_acd_v2.revoke_acceptance_batch(uuid,uuid)','execute')
   or has_function_privilege(r,'astral_acd_v2.confirm_owner_review(jsonb,jsonb)','execute')
   or has_function_privilege(r,'astral_acd_v2.get_owner_review(uuid)','execute')
   or has_function_privilege(r,'astral_acd_v2.require_live_owner_session(uuid,uuid)','execute')
   or has_function_privilege(r,'astral_acd_v2.save_owner_review(jsonb,jsonb)','execute')
   or has_table_privilege(r,'astral_acd_v2.owner_reviews','select,insert,update') then
   raise exception 'Batch privilege leaked: %',r;
  end if;
 end loop;
end;$acl$;

do $suite$
declare
 owner_id constant uuid:='00000000-0000-4000-8000-000000000031';
 admin_id constant uuid:='00000000-0000-4000-8000-000000000032';
 first_try constant uuid:='00000000-0000-4000-8000-000000000041';
 second_try constant uuid:='00000000-0000-4000-8000-000000000042';
 revoked_try constant uuid:='00000000-0000-4000-8000-000000000043';
 authority_try constant uuid:='00000000-0000-4000-8000-000000000044';
 bad constant uuid:='00000000-0000-4000-8000-000000000045';
 req constant uuid:='00000000-0000-4000-8000-000000000046';
 stamp constant text:=repeat('e',64);
 doc jsonb:=convert_from(decode(current_setting('acd_test.verified_document'),'base64'),'UTF8')::jsonb;
 fp text:=doc->>'authority_key_fingerprint';
 std jsonb;
 mix jsonb;
 failed jsonb;
 receipt jsonb;
 review jsonb;
 confirm_result jsonb;
 stale_review jsonb;
 until_at timestamptz:=clock_timestamp()+interval '10 minutes';
begin
 insert into auth.users(id,email_confirmed_at) values(owner_id,clock_timestamp()),(admin_id,clock_timestamp());
 insert into auth.sessions values(req,owner_id,'aal2',null),(first_try,owner_id,'aal2',null);
 insert into auth.mfa_factors values(req,owner_id,'totp','verified');
 insert into astral_online.accounts(user_id,nickname,authority) values(owner_id,'CI Owner','owner'),(admin_id,'CI Admin','admin');
 perform astral_release_private.configure_authority(false,fp,'Acceptance only');
 perform astral_release_private.configure_authority(true,fp,'Acceptance only');
 perform astral_acd_v2.reserve_batch(req,'[{"key":"standard","characterId":"CHR-900001","expectedRevision":0},{"key":"felicia","characterId":"CHR-900002","expectedRevision":0}]');
 std:= jsonb_build_object('key','standard','character_id','CHR-900001','expected_revision',0,'pool_ids','[]'::jsonb,
   'approval_id','test-standard-approval','envelope_sha256',repeat('a',64),'package_sha256',repeat('b',64),
   'payload',jsonb_build_object('character_id','CHR-900001','revision',1,'schema_version',1,
    'display_name','CI standard','element','火','role','输出','profile','{}'::jsonb,'asset_manifest','[{},{},{}]'::jsonb,
    'battle_config',jsonb_build_object('engine','APB-1.0-RC1-growth-v4','growth',
     jsonb_build_object('policy','actual-core-3.5.4-cap-only-v1','levels',(select jsonb_agg(l order by l) from generate_series(1,90) l)),
     'dynamic','{"talents":[],"weapon":null}'::jsonb, 'skills','[{},{},{},{}]'::jsonb,
     'advanced',jsonb_build_object('critRate',5,'critDamage',150,'energyEfficiency',100,'healingBonus',0,'elements',
      '{"火":{},"水":{},"风":{},"雷":{},"冰":{},"草":{},"地":{},"光":{},"暗":{},"空数":{}}'::jsonb))));
 -- Compose for DB rollback fixtures only. Not a signed mixed batch.
 mix:=doc||jsonb_build_object('request_id',req,'candidate_sha256',stamp,'members',jsonb_build_array(std,doc->'members'->0));
 failed:=jsonb_set(mix,'{members,1,payload,display_name}','"CI unauthorized extension"');
 begin
  perform astral_acd_v2.authorize_acceptance_batch(bad,req,admin_id,stamp,until_at,mix);
  raise exception 'unexpected admin authorization';
 exception when raise_exception then if sqlerrm<>'BATCH_OWNER_REQUIRED' then raise; end if; end;
 begin
  perform astral_acd_v2.authorize_acceptance_batch(bad,req,owner_id,stamp,until_at,jsonb_set(mix,'{pools}','["wrong-pool"]'));
  raise exception 'unexpected pool activation';
 exception when raise_exception then if sqlerrm<>'INVALID_BATCH_AUTHORIZATION' then raise; end if; end;
 begin
  perform astral_acd_v2.authorize_acceptance_batch(bad,req,owner_id,stamp,until_at,jsonb_set(mix,'{members}',jsonb_build_array(std)));
  raise exception 'unexpected subset acceptance';
 exception when raise_exception then if sqlerrm<>'BATCH_MEMBERSHIP_MISMATCH' then raise; end if; end;
 perform astral_acd_v2.authorize_acceptance_batch(first_try,req,owner_id,stamp,until_at,failed);
 if exists(select 1 from astral_release_private.approvals where approval_id in ('test-standard-approval','ci-owner-fixture-felicia'))
  then raise exception 'standalone V1 approval exposed early'; end if;
 begin
  perform astral_acd_v2.activate_acceptance_batch(first_try,owner_id,stamp);
  raise exception 'unexpected invalid extension activation';
 exception when raise_exception then if sqlerrm<>'INVALID_PAYLOAD' then raise; end if; end;
 if exists(select 1 from astral_release_private.approvals where approval_id in ('test-standard-approval','ci-owner-fixture-felicia'))
  or exists(select 1 from astral_release_private.resource_floor where client_version_code=292)
  or exists(select 1 from astral_online.characters where character_id in ('CHR-900001','CHR-900002'))
  or (select a.receipt from astral_acd_v2.batch_authorizations a where authorization_id=first_try) is not null
  then raise exception 'partial batch activation committed'; end if;
 perform astral_acd_v2.authorize_acceptance_batch(revoked_try,req,owner_id,stamp,until_at,mix);
 perform astral_acd_v2.revoke_acceptance_batch(revoked_try,owner_id);
 begin
  perform astral_acd_v2.activate_acceptance_batch(revoked_try,owner_id,stamp);
  raise exception 'unexpected revoked activation';
 exception when raise_exception then if sqlerrm<>'BATCH_AUTHORIZATION_INACTIVE' then raise; end if; end;
 perform astral_acd_v2.authorize_acceptance_batch(authority_try,req,owner_id,stamp,until_at,mix);
 perform astral_release_private.configure_authority(false,fp,'CI revocation');
 begin
  perform astral_acd_v2.activate_acceptance_batch(authority_try,owner_id,stamp);
  raise exception 'unexpected activation while locked';
 exception when raise_exception then if sqlerrm<>'BATCH_AUTHORITY_CHANGED' then raise; end if; end;
 perform astral_release_private.configure_authority(true,fp,'CI unlock');
 begin
  perform astral_acd_v2.activate_acceptance_batch(authority_try,owner_id,stamp);
  raise exception 'old authorization revived after unlock';
 exception when raise_exception then if sqlerrm<>'BATCH_AUTHORITY_CHANGED' then raise; end if; end;
 perform astral_acd_v2.authorize_acceptance_batch(bad,req,owner_id,stamp,until_at,mix);
 update astral_acd_v2.batch_authorizations set expires_at=clock_timestamp()-interval '1 second' where authorization_id=bad;
 begin
  perform astral_acd_v2.activate_acceptance_batch(bad,owner_id,stamp);
  raise exception 'unexpected expired activation';
 exception when raise_exception then if sqlerrm<>'BATCH_AUTHORIZATION_INACTIVE' then raise; end if; end;

 review:=jsonb_build_object('reviewId',second_try,'requestId',req,'ownerId',owner_id,'sessionId',req,
  'reviewSha256',stamp,'expiresAt',floor(extract(epoch from clock_timestamp()+interval '4 minutes')*1000)::bigint);
 stale_review:=review||jsonb_build_object('reviewId','00000000-0000-4000-8000-000000000049');
 perform astral_acd_v2.save_owner_review(stale_review,mix);
 perform astral_release_private.configure_authority(false,fp,'CI lock after review');
 perform astral_release_private.configure_authority(true,fp,'CI restore after review');
 begin
  perform astral_acd_v2.confirm_owner_review(stale_review,mix);
  raise exception 'review revived after authority generation changed';
 exception when raise_exception then if sqlerrm<>'BATCH_AUTHORITY_CHANGED' then raise;end if;end;
 perform astral_acd_v2.save_owner_review(review,mix);
 if astral_acd_v2.get_owner_review(second_try) is distinct from review then raise exception 'review round trip mismatch';end if;
 begin
  perform astral_acd_v2.confirm_owner_review(review||jsonb_build_object('sessionId',first_try),mix);
  raise exception 'unexpected session allowed';
 exception when raise_exception then if sqlerrm<>'BATCH_REVIEW_INVALID' then raise;end if;end;
 begin
  perform astral_acd_v2.confirm_owner_review(review,failed);
  raise exception 'changed body accepted';
 exception when raise_exception then if sqlerrm<>'BATCH_REVIEW_INVALID' then raise;end if;end;
 update auth.sessions set aal='aal1' where id=req;
 begin
  perform astral_acd_v2.confirm_owner_review(review,mix);
  raise exception 'AAL1 review accepted';
 exception when raise_exception then if sqlerrm<>'BATCH_OWNER_SESSION_CHANGED' then raise;end if;end;
 update auth.sessions set aal='aal2',not_after=clock_timestamp()-interval '1 second' where id=req;
 begin
  perform astral_acd_v2.confirm_owner_review(review,mix);
  raise exception 'expired session review accepted';
 exception when raise_exception then if sqlerrm<>'BATCH_OWNER_SESSION_CHANGED' then raise;end if;end;
 update auth.sessions set not_after=null where id=req;
 delete from auth.mfa_factors where id=req;
 begin
  perform astral_acd_v2.confirm_owner_review(review,mix);
  raise exception 'removed factor review accepted';
 exception when raise_exception then if sqlerrm<>'BATCH_OWNER_SESSION_CHANGED' then raise;end if;end;
 insert into auth.mfa_factors values(req,owner_id,'totp','verified');
 delete from auth.sessions where id=req;
 begin
  perform astral_acd_v2.confirm_owner_review(review,mix);
  raise exception 'revoked session review accepted';
 exception when raise_exception then if sqlerrm<>'BATCH_OWNER_SESSION_CHANGED' then raise;end if;end;
 if exists(select 1 from astral_acd_v2.batch_authorizations where authorization_id=second_try)
 then raise exception 'inactive session left authorization';end if;
 insert into auth.sessions values(req,owner_id,'aal2',null);
 confirm_result:=astral_acd_v2.confirm_owner_review(review,mix);
 if confirm_result is distinct from astral_acd_v2.confirm_owner_review(review,mix)
  or confirm_result->>'status' is distinct from 'AUTHORIZED_NOT_ACTIVATED'
  or exists(select 1 from astral_online.characters where character_id in ('CHR-900001','CHR-900002'))
 then raise exception 'review confirmation not idempotent or mutated catalog';end if;
 begin
  perform astral_acd_v2.activate_acceptance_batch(second_try,owner_id,repeat('c',64));
  raise exception 'unexpected cross-candidate activation';
 exception when raise_exception then if sqlerrm<>'BATCH_AUTHORIZATION_MISMATCH' then raise; end if; end;
 receipt:=astral_acd_v2.activate_acceptance_batch(second_try,owner_id,stamp);
 if receipt is distinct from astral_acd_v2.activate_acceptance_batch(second_try,owner_id,stamp)
  or jsonb_array_length(receipt->'roles')<>2
  or (select count(*) from astral_release_private.issuance where character_id in ('CHR-900001','CHR-900002'))<>2
  or (select count(*) from astral_online.release_history where character_id in ('CHR-900001','CHR-900002'))<>2
  or exists(select 1 from astral_online.player_characters)
  or (select battle_config#>>'{extension,soulRules,schema}' from astral_online.character_versions where character_id='CHR-900002' and revision=1)
    is distinct from 'soul-link-v1'
  then raise exception 'batch result mismatch'; end if;
 perform astral_acd_v2.authorize_acceptance_batch('a0000000-0000-4000-8000-000000000045',req,owner_id,stamp,until_at,mix);
 begin
  perform astral_acd_v2.activate_acceptance_batch('a0000000-0000-4000-8000-000000000045',owner_id,stamp);
  raise exception 'unexpected stale activation';
 exception when raise_exception then if sqlerrm<>'BATCH_CATALOG_CHANGED' then raise; end if; end;
 raise notice 'ACD acceptance: grants, owner, pools, exact membership, atomic rollback, revocation, authority lock, digest, replay, sealed extension and no player grants passed';
end;$suite$;
rollback;
