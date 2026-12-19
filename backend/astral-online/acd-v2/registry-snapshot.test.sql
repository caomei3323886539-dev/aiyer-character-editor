begin;
insert into astral_online.characters(character_id) values ('CHR-900001'),('CHR-900003');
insert into astral_online.character_versions(character_id,revision,schema_version,display_name,element,role,profile,battle_config,asset_manifest)
 values ('CHR-900001',2,1,'Slaytia','空数','输出','{}','{}','[]');
update astral_online.characters set status='published',current_revision=2,published_at=now() where character_id='CHR-900001';
do $tests$
declare
 request_id uuid := '00000000-0000-4000-8000-000000000008';
 principal text;
 snap jsonb;
begin
 foreach principal in array array['anon','authenticated','service_role','astral_publisher_worker'] loop
  if has_function_privilege(principal,'astral_acd_v2.get_reservation_snapshot(uuid)','EXECUTE') then
   raise exception 'Snapshot access for %',principal;
  end if;
 end loop;
 if astral_acd_v2.get_reservation_snapshot(request_id) is not null then raise exception 'Unreserved request returned';end if;
 perform astral_acd_v2.reserve_batch(request_id,'[
  {"key":"felicia","characterId":"CHR-900002","expectedRevision":0},
  {"key":"new-role","characterId":"CHR-920015","expectedRevision":0}]');
 snap:=astral_acd_v2.get_reservation_snapshot(request_id);
 if snap->'registry'->0 is distinct from '{"key":null,"characterId":"CHR-900001","status":"published","revision":2}'::jsonb
  or snap->'registry'->1 is distinct from '{"key":"felicia","characterId":"CHR-900002","status":"reserved","revision":0}'::jsonb
  or snap->'registry'->2 is distinct from '{"key":null,"characterId":"CHR-900003","status":"reserved","revision":0}'::jsonb then
  raise exception 'Wrong snapshot projection: %',snap;
 end if;
 begin
  -- Simulate a V1 draft taking the same number after a V2 reservation.
  insert into astral_online.characters(character_id) values ('CHR-900002');
  snap:=astral_acd_v2.get_reservation_snapshot(request_id);
  if snap->'registry'->1->'key' is distinct from 'null'::jsonb then raise exception 'Draft collision was hidden';end if;
  raise exception 'FIXTURE_RESET';
 exception when raise_exception then if sqlerrm<>'FIXTURE_RESET' then raise;end if;end;
 raise notice 'PASS: reserved snapshot checks request, current registry, draft collisions and privileges';
end;
$tests$;
select astral_acd_v2.get_reservation_snapshot('00000000-0000-4000-8000-000000000008');
rollback;
