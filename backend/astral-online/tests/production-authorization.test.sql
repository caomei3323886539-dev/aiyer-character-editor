\set ON_ERROR_STOP on
begin;
do $t$ declare a astral_release_private.approvals%rowtype; p jsonb; actor_id uuid; begin
 if (select enabled from astral_release_private.authority_control where singleton) is distinct from false then raise exception 'not locked';end if;
 select * into a from astral_release_private.approvals where approval_id='runtime-approval-01';
 actor_id:=a.actor;
 begin perform astral_release_private.issue(actor_id,a.approval_id,a.payload,a.envelope_sha256,a.package_sha256,a.source_commit,a.ci_run_id,a.client_version_code,a.resource_version,a.manifest_sha256);raise exception 'locked issue passed';exception when raise_exception then if sqlerrm<>'AUTHORITY_LOCKED' then raise;end if;end;
 perform astral_release_private.configure_authority(false,repeat('e',64),'CI configure');
 perform astral_release_private.configure_authority(true,repeat('e',64),'CI enable');
 p:=to_jsonb(a)||jsonb_build_object('approval_id','runtime-approval-02','expected_revision',1,'payload',jsonb_set(a.payload,'{revision}','2'),'expires_at',now()+interval '1 hour','authority_key_fingerprint',repeat('e',64),'envelope_sha256',repeat('f',64));
 if astral_release_private.create_approval(p,'CI review')<>'runtime-approval-02' then raise exception 'approval not created';end if;
 perform astral_release_private.revoke_approval('runtime-approval-02','CI revoke');
 if not (select revoked from astral_release_private.approvals where approval_id='runtime-approval-02') then raise exception 'revoke missing';end if;
 begin perform astral_release_private.issue(actor_id,'runtime-approval-02',p->'payload',p->>'envelope_sha256',a.package_sha256,a.source_commit,a.ci_run_id,a.client_version_code,a.resource_version,a.manifest_sha256);raise exception 'revoked issued';exception when raise_exception then if sqlerrm<>'APPROVAL_INVALID' then raise;end if;end;
 p:=p||jsonb_build_object('approval_id','runtime-approval-03');
 perform astral_release_private.create_approval(p,'CI second review');
 if astral_release_private.issue(actor_id,'runtime-approval-03',p->'payload',p->>'envelope_sha256',a.package_sha256,a.source_commit,a.ci_run_id,a.client_version_code,a.resource_version,a.manifest_sha256)<>2 then raise exception 'issue failed';end if;
 begin perform astral_release_private.revoke_approval('runtime-approval-03','CI illegal');raise exception 'consumed revoked';exception when raise_exception then if sqlerrm<>'APPROVAL_USED' then raise;end if;end;
 perform astral_release_private.configure_authority(false,repeat('e',64),'CI lock');
 if (select count(*) from astral_release_private.approval_events)<>6 then raise exception 'audit mismatch';end if;
 if has_function_privilege('astral_publisher_worker','astral_release_private.issue_bound_internal(uuid,text,jsonb,text,text,text,bigint,bigint,bigint,text)','execute') or has_function_privilege('astral_publisher_worker','astral_release_private.create_approval(jsonb,text)','execute') or has_function_privilege('service_role','astral_release_private.configure_authority(boolean,text,text)','execute') then raise exception 'control bypass';end if;
end;$t$;
rollback;
