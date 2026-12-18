import {readFile} from 'node:fs/promises';
import {readApprovedResourcePackage} from '../official-resource-authority.mjs';
const raw=await readFile(new URL('../../../official-characters/CHR-900002/r1/package.json',import.meta.url));
const p=readApprovedResourcePackage(raw);
const payload={character_id:p.characterId,revision:p.revision,schema_version:p.schemaVersion,
 display_name:p.displayName,element:p.element,role:p.role,profile:p.profile,
 battle_config:p.battleConfig,asset_manifest:p.assets};
const hex=Buffer.from(JSON.stringify(payload)).toString('hex');
process.stdout.write(`
begin;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into astral_online.accounts(user_id,nickname,authority) values
 ('00000000-0000-4000-8000-000000000001','Fixture Owner','owner'),
 ('00000000-0000-4000-8000-000000000002','Fixture Player','player');
insert into astral_release_private.approvals
 (approval_id,actor,character_id,expected_revision,source_commit,ci_run_id,client_version_code,resource_version,manifest_sha256,envelope_sha256,package_sha256,payload,expires_at)
 values ('ci-felicia-r1','00000000-0000-4000-8000-000000000001','CHR-900002',0,repeat('a',40),123,292,1,
 repeat('b',64),repeat('c',64),repeat('d',64),convert_from(decode('${hex}','hex'),'utf8')::jsonb,now()+interval '1 hour');
set local role anon;
do $test$ begin
 if public.astral_world_catalog()<>'[]'::jsonb
 or has_function_privilege(current_user,'public.astral_publish_character(uuid,jsonb,integer)','execute')
 then raise exception 'draft visible or guest publish allowed';end if;
end $test$;
reset role;
set local role service_role;
do $test$ begin
 if has_function_privilege(current_user,'public.astral_publish_character(uuid,jsonb,integer)','execute')
 or has_table_privilege(current_user,'astral_online.characters','insert')
 then raise exception 'account service got publishing access';end if;
end $test$;
reset role;
set local role astral_publisher_worker;
do $test$
declare a astral_release_private.approvals%rowtype; rev integer;
begin
 select * into strict a from astral_release_private.approvals where approval_id='ci-felicia-r1';
 begin
  perform astral_release_private.issue(a.actor,a.approval_id,a.payload||'{"display_name":"tampered"}',
    a.envelope_sha256,a.package_sha256,a.source_commit,a.ci_run_id,a.client_version_code,a.resource_version,a.manifest_sha256);
  raise exception 'changed payload accepted';
 exception when raise_exception then if sqlerrm<>'APPROVAL_MISMATCH' then raise;end if;end;
 rev:=astral_release_private.issue(a.actor,a.approval_id,a.payload,a.envelope_sha256,a.package_sha256,
   a.source_commit,a.ci_run_id,a.client_version_code,a.resource_version,a.manifest_sha256);
 if rev is distinct from 1 then raise exception 'missing receipt';end if;
 begin
  perform astral_release_private.issue(a.actor,a.approval_id,a.payload,a.envelope_sha256,a.package_sha256,
    a.source_commit,a.ci_run_id,a.client_version_code,a.resource_version,a.manifest_sha256);
  raise exception 'replay accepted';
 exception when raise_exception then if sqlerrm<>'APPROVAL_USED' then raise;end if;end;
end $test$;
reset role;
set local role anon;
do $test$ declare r jsonb:=public.astral_world_catalog(); begin
 if jsonb_array_length(r) is distinct from 1 or r->0->>'character_id' is distinct from 'CHR-900002'
 or jsonb_array_length(r->0->'asset_manifest') is distinct from 3
 or jsonb_array_length(r->0->'battle_config'->'talentDisplay') is distinct from 4
 or r->0->'battle_config'?'extension' then raise exception 'incorrect guest projection';end if;
end $test$;
reset role;
do $test$ begin
 if (select count(*) from astral_online.player_characters)<>0 or (select count(*) from astral_release_private.issuance)<>1
 then raise exception 'catalog publishing granted ownership or receipt mismatch';end if;
end $test$;
rollback;
`);
