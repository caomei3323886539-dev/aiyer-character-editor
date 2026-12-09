\set ON_ERROR_STOP on
begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
set local role service_role;
insert into astral_online.accounts(user_id,nickname) values
 ('00000000-0000-4000-8000-000000000001','测试A'),('00000000-0000-4000-8000-000000000002','测试B');
insert into astral_online.characters(character_id) values ('CHR-000001'),('CHR-000002'),('CHR-000003');
insert into astral_online.character_versions(character_id,revision,schema_version,display_name,element,role,profile,battle_config,asset_manifest)
 values ('CHR-000001',1,1,'斯蕾缇娅·测试占位','空数','输出','{}','{}','[]'),
 ('CHR-000001',2,1,'未公开版本','空数','输出','{}','{}','[]'),
 ('CHR-000002',1,1,'未公开角色','火','输出','{}','{}','[]'),
 ('CHR-000003',1,1,'未来角色','水','辅助','{}','{}','[]');
update astral_online.characters set status='published',current_revision=1,published_at=now()-interval '1 day' where character_id='CHR-000001';
update astral_online.characters set status='published',current_revision=1,published_at=now()+interval '1 day' where character_id='CHR-000003';
insert into astral_online.release_history(character_id,revision,action) values ('CHR-000001',1,'publish');
insert into astral_online.player_characters(user_id,character_id,acquired_via,level) values ('00000000-0000-4000-8000-000000000001','CHR-000001','test_grant',20);
do $$ begin
  begin update astral_online.character_versions set display_name='tampered'; raise exception 'version mutation unexpectedly permitted'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role anon;
do $$ begin
  if (select count(*) from astral_online.characters)<>1 or (select count(*) from astral_online.character_versions)<>1 then raise exception 'draft/future/revision leaked'; end if;
  begin perform * from astral_online.player_characters; raise exception 'guest collection leak'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$ begin
  if (select count(*) from astral_online.accounts)<>1 or (select count(*) from astral_online.player_characters)<>1 or (select max(level) from astral_online.player_characters)<>20 then raise exception 'A isolation failed'; end if;
  if (select count(*) from astral_online.character_versions)<>1 then raise exception 'A catalog failed'; end if;
  begin update astral_online.accounts set authority='owner'; raise exception 'self escalation permitted'; exception when insufficient_privilege then null; end;
  begin update astral_online.player_characters set level=90; raise exception 'growth tampering permitted'; exception when insufficient_privilege then null; end;
  begin update astral_online.characters set status='retired'; raise exception 'catalog tampering permitted'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
do $$ begin
  if (select count(*) from astral_online.accounts)<>1 or (select count(*) from astral_online.player_characters)<>0 or (select count(*) from astral_online.character_versions)<>1 then raise exception 'B isolation failed'; end if;
  begin insert into astral_online.player_characters(user_id,character_id,acquired_via) values ('00000000-0000-4000-8000-000000000002','CHR-000001','gift'); raise exception 'self grant permitted'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role service_role;
update astral_online.characters set status='retired' where character_id='CHR-000001';
insert into astral_online.release_history(character_id,revision,action) values ('CHR-000001',1,'retire');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$ begin
  if (select count(*) from astral_online.player_characters)<>1 or (select count(*) from astral_online.characters where status='retired')<>1 then raise exception 'retirement revoked collection'; end if;
end $$;
reset role;
set local role service_role;
update astral_online.accounts set status='suspended' where user_id='00000000-0000-4000-8000-000000000001';
reset role;
set local role authenticated;
do $$ begin
  if (select count(*) from astral_online.player_characters)<>0 then raise exception 'suspended account collection access'; end if;
end $$;
reset role;
rollback;
select 'Astral Online two-account isolation checks passed' as result;
