\set ON_ERROR_STOP on
begin;
insert into auth.users values('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
insert into astral_online.accounts(user_id,nickname,authority) values('00000000-0000-0000-0000-000000000001','CI Owner','owner'),('00000000-0000-0000-0000-000000000002','CI Player','player');
do $t$ declare uid uuid:='00000000-0000-0000-0000-000000000001'; player uuid:='00000000-0000-0000-0000-000000000002'; p jsonb; b bytea; k text:=repeat('a',64); r text:=repeat('b',64); h text:=repeat('c',64); s text:=repeat('d',64); e text:=repeat('e',64); typ text; slot text; id text; rev integer;
begin
 if has_function_privilege('anon','astral_release_private.issue_equipment(uuid,text,bytea,text,text,text,text)','execute') or has_function_privilege('service_role','astral_release_private.issue_equipment(uuid,text,bytea,text,text,text,text)','execute') or has_function_privilege('authenticated','astral_release_private.approve_equipment(jsonb,text,text)','execute') or has_function_privilege('astral_publisher_worker','astral_release_private.configure_equipment(boolean,text,text)','execute') or has_table_privilege('astral_publisher_worker','astral_release_private.equipment_approvals','update') then raise exception 'ACL bypass';end if;
 begin perform astral_release_private.configure_equipment(true,k,'CI');raise exception 'unlocked unexpectedly';exception when raise_exception then if sqlerrm<>'AUTHORITY_LOCKED' then raise;end if;end;
 perform astral_release_private.configure_authority(true,k,'CI global enable');
 begin perform astral_release_private.approve_equipment('{}',r,h);raise exception 'unlocked unexpectedly';exception when raise_exception then if sqlerrm<>'AUTHORITY_LOCKED' then raise;end if;end;
 perform astral_release_private.configure_equipment(true,k,'CI equipment enable');
 foreach typ in array array['weapon','contract','gear'] loop
  slot:=case when typ='gear' then 'attack' else null end;id:='fixture-'||typ;
  for rev in 1..2 loop
   b:=convert_to(jsonb_build_object('manifest',jsonb_build_object('format','astral-equipment-package','schema',1,'id',id,'type',typ,'slot',slot,'revision',rev))::text,'UTF8');
   e:=encode(sha256(convert_to(id||rev,'UTF8')),'hex');
   p:=jsonb_build_object('policy','astral-official-equipment-release-v1','approvalId',id||'-'||rev,'actor',uid,'equipmentId',id,'type',typ,'slot',slot,'expectedRevision',rev-1,'revision',rev,'sourceCommit',repeat('a',40),'ciRunId',1,'expiresAt',now()+interval '1 hour','authorityKeyFingerprint',k,'packageSha256',encode(sha256(b),'hex'),'envelopeSha256',e,'signatureSha256',s,'reason','isolated review');
   if rev=1 then
    begin perform astral_release_private.approve_equipment(p||jsonb_build_object('actor',player),r,h);raise exception 'player approved';exception when raise_exception then if sqlerrm<>'PUBLISH_FORBIDDEN' then raise;end if;end;
   end if;
   perform astral_release_private.approve_equipment(p,r,h);
   begin perform astral_release_private.issue_equipment(uid,p->>'approvalId',b,e,s,h,r);raise exception 'review swap accepted';exception when raise_exception then if sqlerrm<>'APPROVAL_MISMATCH' then raise;end if;end;
   if astral_release_private.issue_equipment(uid,p->>'approvalId',b,e,s,r,h)<>rev then raise exception 'wrong revision';end if;
   begin perform astral_release_private.issue_equipment(uid,p->>'approvalId',b,e,s,r,h);raise exception 'replay accepted';exception when raise_exception then if sqlerrm<>'APPROVAL_USED' then raise;end if;end;
  end loop;
 end loop;
 if (select count(*) from astral_release_private.equipment_versions)<>6 or (select count(*) from astral_release_private.equipment_catalog where current_revision=2)<>3 or (select count(*) from astral_online.characters)<>0 then raise exception 'wrong issuance totals';end if;
 perform astral_release_private.configure_authority(false,k,'CI global lock');
 begin perform astral_release_private.issue_equipment(uid,p->>'approvalId',b,e,s,r,h);raise exception 'global lock bypass';exception when raise_exception then if sqlerrm<>'AUTHORITY_LOCKED' then raise;end if;end;
 perform astral_release_private.configure_equipment(false,k,'CI equipment lock');
end $t$;
rollback;
