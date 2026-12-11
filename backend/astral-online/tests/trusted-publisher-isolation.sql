\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into astral_online.accounts(user_id,nickname,authority) values ('00000000-0000-4000-8000-000000000001','Admin','admin'),('00000000-0000-4000-8000-000000000002','Player','player');
insert into astral_release_private.approvals(approval_id,actor,character_id,expected_revision,source_commit,ci_run_id,client_version_code,resource_version,manifest_sha256,envelope_sha256,package_sha256,payload,expires_at)
select 'approval-01','00000000-0000-4000-8000-000000000001','CHR-000001',0,repeat('a',40),123,150,3,repeat('b',64),repeat('c',64),repeat('d',64),jsonb_set('{"character_id":"CHR-000001","revision":1,"schema_version":1,"display_name":"CI only","element":"空数","role":"输出","profile":{},"battle_config":{"engine":"APB-1.0-RC1-growth-v4","growth":{"policy":"actual-core-3.5.4-cap-only-v1","levels":[]},"dynamic":{"talents":[],"weapon":null},"advanced":{"critRate":5,"critDamage":150,"energyEfficiency":100,"healingBonus":0,"elements":{"火":{"elementDamage":0,"elementResistance":0,"elementPen":0,"neutralResistance":0},"水":{"elementDamage":0,"elementResistance":0,"elementPen":0,"neutralResistance":0},"风":{"elementDamage":0,"elementResistance":0,"elementPen":0,"neutralResistance":0},"雷":{"elementDamage":0,"elementResistance":0,"elementPen":0,"neutralResistance":0},"冰":{"elementDamage":0,"elementResistance":0,"elementPen":0,"neutralResistance":0},"草":{"elementDamage":0,"elementResistance":0,"elementPen":0,"neutralResistance":0},"地":{"elementDamage":0,"elementResistance":0,"elementPen":0,"neutralResistance":0},"光":{"elementDamage":0,"elementResistance":0,"elementPen":0,"neutralResistance":0},"暗":{"elementDamage":0,"elementResistance":0,"elementPen":0,"neutralResistance":0},"空数":{"elementDamage":15,"elementResistance":15,"elementPen":0,"neutralResistance":0}}},"skills":[{},{},{},{}]},"asset_manifest":[{},{},{}]}'::jsonb,'{battle_config,growth,levels}',(select jsonb_agg(jsonb_build_object('level',i) order by i) from generate_series(1,90) i)),now()+interval '1 hour';
set local role service_role;
do $test$ begin
 if has_function_privilege(current_user,'public.astral_publish_character(uuid,jsonb,integer)','execute') or has_table_privilege(current_user,'astral_online.characters','insert') or has_schema_privilege(current_user,'astral_release_private','usage') then raise exception 'service bypass'; end if;
end; $test$;
reset role;
set local role astral_publisher_worker;
do $test$ declare a astral_release_private.approvals%rowtype; rev integer; begin
 select * into a from astral_release_private.approvals where approval_id='approval-01';
 begin perform astral_release_private.issue('00000000-0000-4000-8000-000000000002',a.approval_id,a.payload,a.envelope_sha256,a.package_sha256,a.source_commit,a.ci_run_id,a.client_version_code,a.resource_version,a.manifest_sha256);raise exception 'wrong actor accepted';exception when raise_exception then if sqlerrm<>'APPROVAL_MISMATCH' then raise;end if;end;
 begin perform astral_release_private.issue(a.actor,a.approval_id,a.payload||'{"display_name":"tampered"}',a.envelope_sha256,a.package_sha256,a.source_commit,a.ci_run_id,a.client_version_code,a.resource_version,a.manifest_sha256);raise exception 'wrong payload accepted';exception when raise_exception then if sqlerrm<>'APPROVAL_MISMATCH' then raise;end if;end;
 rev:=astral_release_private.issue(a.actor,a.approval_id,a.payload,a.envelope_sha256,a.package_sha256,a.source_commit,a.ci_run_id,a.client_version_code,a.resource_version,a.manifest_sha256);
 if rev<>1 then raise exception 'wrong receipt';end if;
 begin perform astral_release_private.issue(a.actor,a.approval_id,a.payload,a.envelope_sha256,a.package_sha256,a.source_commit,a.ci_run_id,a.client_version_code,a.resource_version,a.manifest_sha256);raise exception 'replay accepted';exception when raise_exception then if sqlerrm<>'APPROVAL_USED' then raise;end if;end;
end; $test$;
reset role;
do $test$ begin
 if (select count(*) from astral_release_private.issuance)<>1 or (select count(*) from astral_online.release_history)<>1 or (select current_revision from astral_online.characters where character_id='CHR-000001') is distinct from 1 then raise exception 'atomic audit mismatch';end if;
end; $test$;
rollback;
