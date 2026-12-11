\set ON_ERROR_STOP on
begin;
insert into auth.users values('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
insert into astral_online.accounts(user_id,nickname,authority) values('00000000-0000-0000-0000-000000000001','CI owner','owner'),('00000000-0000-0000-0000-000000000002','CI player','player');
do $t$ declare uid uuid:='00000000-0000-0000-0000-000000000001';p jsonb;b bytea;k text:=repeat('a',64);h text:=repeat('b',64);r text:=repeat('c',64);s text:=repeat('d',64);e text;rev integer;
begin
 if has_function_privilege('astral_publisher_worker','astral_release_private.withdraw_equipment(uuid,text,integer,text)','execute') or has_table_privilege('service_role','astral_release_private.equipment_revocations','insert') then raise exception 'ACL bypass';end if;
 perform astral_release_private.configure_authority(true,k,'test');perform astral_release_private.configure_equipment(true,k,'test');
 for rev in 1..2 loop
 b:=convert_to(jsonb_build_object('manifest',jsonb_build_object('format','astral-equipment-package','schema',1,'id','fixture-weapon','type','weapon','slot',null,'revision',rev))::text,'UTF8');e:=encode(sha256(convert_to(rev::text,'UTF8')),'hex');
 p:=jsonb_build_object('policy','astral-official-equipment-release-v1','approvalId','withdraw-fixture-'||rev,'actor',uid,'equipmentId','fixture-weapon','type','weapon','slot',null,'expectedRevision',rev-1,'revision',rev,'sourceCommit',k,'ciRunId',1,'expiresAt',now()+interval '1 hour','authorityKeyFingerprint',k,'packageSha256',encode(sha256(b),'hex'),'envelopeSha256',e,'signatureSha256',s,'reason','CI');
 p:=jsonb_set(p,'{sourceCommit}',to_jsonb(repeat('a',40)));
 perform astral_release_private.approve_equipment(p,r,h);perform astral_release_private.issue_equipment(uid,p->>'approvalId',b,e,s,r,h);
 end loop;
 perform astral_release_private.configure_authority(false,k,'lock');
 begin perform astral_release_private.withdraw_equipment('00000000-0000-0000-0000-000000000002','fixture-weapon',2,'test');raise exception 'player withdrew';exception when raise_exception then if sqlerrm<>'WITHDRAW_FORBIDDEN' then raise;end if;end;
 perform astral_release_private.withdraw_equipment(uid,'fixture-weapon',2,'test withdrawal');
 if (select count(*) from astral_release_private.equipment_feed_candidates)<>0 or (select current_revision from astral_release_private.equipment_catalog where equipment_id='fixture-weapon')<>2 or (select count(*) from astral_release_private.equipment_versions)<>2 then raise exception 'withdrawal changed history';end if;
end $t$;
rollback;
