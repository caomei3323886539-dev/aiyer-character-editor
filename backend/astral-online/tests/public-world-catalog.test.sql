begin;
insert into astral_online.characters(character_id) values
 ('CHR-900001'),('CHR-900002'),('CHR-900003'),('CHR-900004');
insert into astral_online.character_versions(character_id,revision,schema_version,display_name,element,role,profile,battle_config,asset_manifest)
select id,rev,1,id||'-'||rev,'空数','输出',
 '{"race":"天翼族","description":"公开介绍","privateMemo":"HIDDEN_MARK"}',
 '{"base":{"hp":100},"skills":[{"name":"技能名","cost":10,"effects":[{"type":"damage"}]}],"privateMemo":"HIDDEN_MARK"}',
 jsonb_build_array(jsonb_build_object('kind','portrait','path','assets/character/official/'||id||'/r'||rev||'/portrait.png','bytes',200,'sha256',repeat('a',64),'unused','HIDDEN_MARK'))
from (values ('CHR-900001',1),('CHR-900001',2),('CHR-900002',1),('CHR-900003',1),('CHR-900004',1)) as src(id,rev);
update astral_online.characters set current_revision=2,status='published',published_at=now()-interval '1 day' where character_id='CHR-900001';
update astral_online.characters set current_revision=1,status='retired',published_at=now()-interval '1 day' where character_id='CHR-900003';
update astral_online.characters set current_revision=1,status='published',published_at=now()+interval '1 day' where character_id='CHR-900004';

set local role anon;
do $test$ declare x jsonb := public.astral_world_catalog(); begin
 if jsonb_array_length(x)<>1 or x->0->>'display_name'<>'CHR-900001-2' then raise exception 'anon catalog leaked a row or wrong revision'; end if;
 if x::text ~ 'HIDDEN_MARK|"base"|"cost"|"effects"' then raise exception 'anon catalog leaked private or runtime fields'; end if;
 if x->0->'battle_config'->'skills'->0->>'name'<>'技能名' then raise exception 'skill name missing'; end if;
end $test$;
reset role;
set local role authenticated;
do $test$ declare x jsonb := public.astral_world_catalog(); begin
 if jsonb_array_length(x)<>1 or x->0->>'display_name'<>'CHR-900001-2' or x::text like '%HIDDEN_MARK%' then raise exception 'authenticated catalog differs'; end if;
end $test$;
reset role;
update astral_online.characters set status='retired' where character_id='CHR-900001';
set local role anon;
do $test$ begin
 if public.astral_world_catalog()<>'[]'::jsonb then raise exception 'retired role remains visible'; end if;
end $test$;
rollback;
