begin;
-- Actual V1 registry and ownership tables; all rows here are fixtures.
insert into auth.users(id) values('00000000-0000-4000-8000-000000000090');
insert into astral_online.accounts(user_id,nickname) values('00000000-0000-4000-8000-000000000090','Fixture');
insert into astral_online.characters(character_id) values ('CHR-900001'),('CHR-900002'),('CHR-900003'),('CHR-900004');
insert into astral_online.character_versions(character_id,revision,schema_version,display_name,element,role,profile,battle_config,asset_manifest)
 values ('CHR-900001',2,1,'Slaytia','空数','输出','{}','{}','[]'),
 ('CHR-900002',1,1,'Felicia','暗','输出','{}','{}','[]'),
 ('CHR-900003',1,1,'Retired','火','输出','{}','{}','[]');
update astral_online.characters set status='published',current_revision=2,published_at=now() where character_id='CHR-900001';
update astral_online.characters set status='published',current_revision=1,published_at=now() where character_id='CHR-900002';
update astral_online.characters set status='retired',current_revision=1,published_at=now() where character_id='CHR-900003';
insert into astral_online.player_characters(user_id,character_id,level,breakthrough,acquired_via)
 values('00000000-0000-4000-8000-000000000090','CHR-900001',90,8,'gift');

do $tests$
declare
 request_id uuid := '00000000-0000-4000-8000-000000000001';
 other_id uuid := '00000000-0000-4000-8000-000000000002';
 roles jsonb := '[{"key":"slaytia","characterId":"CHR-900001","expectedRevision":2},{"key":"felicia","characterId":"CHR-900002","expectedRevision":1},{"key":"new-role","characterId":"CHR-920001","expectedRevision":0}]';
 output jsonb;
 bad jsonb;
 reason text;
 principal text;
begin
 foreach principal in array array['anon','authenticated','service_role','astral_publisher_worker'] loop
  if has_schema_privilege(principal,'astral_acd_v2','USAGE')
    or has_function_privilege(principal,'astral_acd_v2.reserve_batch(uuid,jsonb)','EXECUTE')
    or has_table_privilege(principal,'astral_acd_v2.reserved_identities','INSERT')
    or has_table_privilege(principal,'astral_acd_v2.reservation_requests','SELECT') then
   raise exception 'Unexpected registry access for %',principal;
  end if;
 end loop;
 raise notice 'PASS: client/service/publisher cannot reserve IDs';
 output:=astral_acd_v2.reserve_batch(request_id,roles);
 if output->>'replayed' is distinct from 'false' or output->'roles'->0->>'key' is distinct from 'felicia' then raise exception 'Unexpected reservation'; end if;
 raise notice 'PASS: batch reservation retains both historical IDs';
 output:=astral_acd_v2.reserve_batch(request_id,jsonb_build_array(roles->2,roles->1,roles->0));
 if output->>'replayed' is distinct from 'true' or (select count(*) from astral_acd_v2.reservation_requests) <>1 then raise exception 'Retry duplicated reservation'; end if;
 raise notice 'PASS: same request with reordered members is idempotent';
 begin
  perform astral_acd_v2.reserve_batch(request_id,jsonb_build_array(roles->0));
  raise exception 'Unexpected UUID reuse';
 exception when raise_exception then if sqlerrm<>'RESERVATION_REQUEST_CONFLICT' then raise; end if; end;
 raise notice 'PASS: same UUID with different content is rejected';
 for bad,reason in select payload,error from (values
  ('[{"key":"another","characterId":"CHR-920001","expectedRevision":0}]'::jsonb,'RESERVATION_ID_CONFLICT'),
  ('[{"key":"new-role","characterId":"CHR-920002","expectedRevision":0}]','RESERVATION_KEY_CONFLICT'),
  ('[{"key":"slaytia","characterId":"CHR-900001","expectedRevision":1}]','RESERVATION_CATALOG_CHANGED'),
  ('[{"key":"retired","characterId":"CHR-900003","expectedRevision":1}]','RESERVATION_CATALOG_CHANGED'),
  ('[{"key":"draft","characterId":"CHR-900004","expectedRevision":0}]','RESERVATION_CATALOG_CHANGED'),
  ('[{"key":"missing-history","characterId":"CHR-920002","expectedRevision":1}]','RESERVATION_CATALOG_CHANGED'),
  ('[{"key":"role","characterId":"CHR-920002","expectedRevision":2147483647}]','INVALID_RESERVATION'),
  ('[{"key":"role","characterId":"CHR-920002","expectedRevision":"0"}]','INVALID_RESERVATION'),
  ('[{"key":"role","characterId":"CHR-920002","expectedRevision":0,"publish":true}]','INVALID_RESERVATION'),
  ('[{"key":"role","characterId":"CHR-920002","expectedRevision":0},{"key":"other","characterId":"CHR-920002","expectedRevision":0}]','INVALID_RESERVATION')
 ) as expected(payload,error)
 loop
  begin
   perform astral_acd_v2.reserve_batch(other_id,bad);
   raise exception 'Unexpected accepted payload: %',bad;
  exception when raise_exception then if sqlerrm<>reason then raise; end if; end;
  raise notice 'PASS: rejected %: %',bad->0->>'key',reason;
 end loop;
 begin
  perform astral_acd_v2.reserve_batch(other_id,
    '[{"key":"partial","characterId":"CHR-910001","expectedRevision":0},{"key":"conflict","characterId":"CHR-920001","expectedRevision":0}]');
  raise exception 'Unexpected conflicting batch';
 exception when raise_exception then if sqlerrm<>'RESERVATION_ID_CONFLICT' then raise; end if; end;
 if exists(select 1 from astral_acd_v2.reserved_identities where role_key='partial')
  or exists(select 1 from astral_acd_v2.reservation_requests r where r.request_id=other_id) then raise exception 'Partial write survived'; end if;
 raise notice 'PASS: later member failure rolls back prior member and request';
 output:=astral_acd_v2.reserve_batch(other_id,'[{"key":"partial","characterId":"CHR-910001","expectedRevision":0}]');
 if output->>'replayed' is distinct from 'false' then raise exception 'Clean retry failed'; end if;
 raise notice 'PASS: corrected batch can be submitted after rollback';

 if (select count(*) from astral_online.characters)<>4
   or (select count(*) from astral_online.character_versions)<>3
   or (select count(*) from astral_online.release_history)<>0
   or (select count(*) from astral_online.player_characters
        where character_id='CHR-900001' and level=90 and breakthrough=8)<>1 then
   raise exception 'Modified V1 release or player data';
 end if;
 raise notice 'PASS: V1 catalog, ownership and player growth remain unchanged';
end;
$tests$;
rollback;
