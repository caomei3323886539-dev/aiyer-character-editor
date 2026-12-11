\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
-- Fault injection: failure at the last write must roll back version and catalog pointer.
create function astral_online.test_fail_release() returns trigger language plpgsql as $fault_injection$
begin if new.revision=3 or new.character_id='CHR-000003' then raise exception 'TEST_AUDIT_FAILURE'; end if; return new; end; $fault_injection$;
create trigger test_fail_release before insert on astral_online.release_history for each row execute function astral_online.test_fail_release();
set local role service_role;
insert into astral_online.accounts(user_id,nickname,authority) values ('00000000-0000-4000-8000-000000000001','Admin','admin'),('00000000-0000-4000-8000-000000000002','Player','player');
do $$
declare a uuid:='00000000-0000-4000-8000-000000000001'; b uuid:='00000000-0000-4000-8000-000000000002';
 p jsonb:='{"character_id":"CHR-000001","revision":1,"schema_version":1,"display_name":"CI only","element":"空数","role":"输出","profile":{},"battle_config":{"engine":"APB-1.0-RC1-growth-v4","growth":{"policy":"actual-core-3.5.4-cap-only-v1","levels":[]},"dynamic":{"talents":[],"weapon":null},"advanced":{"critRate":5,"critDamage":150,"energyEfficiency":100,"healingBonus":0,"elements":{"火":{"elementDamage":0,"elementResistance":0,"elementPen":0,"neutralResistance":0},"水":{"elementDamage":0,"elementResistance":0,"elementPen":0,"neutralResistance":0},"风":{"elementDamage":0,"elementResistance":0,"elementPen":0,"neutralResistance":0},"雷":{"elementDamage":0,"elementResistance":0,"elementPen":0,"neutralResistance":0},"冰":{"elementDamage":0,"elementResistance":0,"elementPen":0,"neutralResistance":0},"草":{"elementDamage":0,"elementResistance":0,"elementPen":0,"neutralResistance":0},"地":{"elementDamage":0,"elementResistance":0,"elementPen":0,"neutralResistance":0},"光":{"elementDamage":0,"elementResistance":0,"elementPen":0,"neutralResistance":0},"暗":{"elementDamage":0,"elementResistance":0,"elementPen":0,"neutralResistance":0},"空数":{"elementDamage":15,"elementResistance":15,"elementPen":0,"neutralResistance":0}}},"skills":[{},{},{},{}]},"asset_manifest":[{},{},{}]}';
begin
 p:=jsonb_set(p,'{battle_config,growth,levels}',(select jsonb_agg(jsonb_build_object('level',i) order by i) from generate_series(1,90) i));
 begin perform public.astral_publish_character(b,p,0); raise exception 'player unexpectedly published'; exception when raise_exception then if sqlerrm<>'PUBLISH_FORBIDDEN' then raise; end if; end;
 begin perform public.astral_publish_character(a,jsonb_set(p,'{battle_config,engine}','"APB-1.0-RC1-static-v1"'),0); raise exception 'legacy published'; exception when raise_exception then if sqlerrm<>'INVALID_PAYLOAD' then raise; end if; end;
 begin perform public.astral_publish_character(a,p #- '{battle_config,advanced,elements,空数}',0); raise exception 'incomplete elements published'; exception when raise_exception then if sqlerrm<>'INVALID_PAYLOAD' then raise; end if; end;
 begin perform public.astral_publish_character(a,p #- '{battle_config,dynamic}',0); raise exception 'missing dynamic published'; exception when raise_exception then if sqlerrm<>'INVALID_PAYLOAD' then raise; end if; end;
 begin perform public.astral_publish_character(a,p #- '{battle_config,growth}',0); raise exception 'missing growth published'; exception when raise_exception then if sqlerrm<>'INVALID_PAYLOAD' then raise; end if; end;
 if public.astral_publish_character(a,p,0)<>1 then raise exception 'publish failed'; end if;
 begin perform public.astral_publish_character(a,p,0); raise exception 'stale unexpectedly published'; exception when raise_exception then if sqlerrm<>'STALE_OR_RETIRED' then raise; end if; end;
 p:=jsonb_set(p,'{revision}','2');if public.astral_publish_character(a,p,1)<>2 then raise exception 'revision failed'; end if;
 p:=jsonb_set(p,'{revision}','3');
 begin perform public.astral_publish_character(a,p,2); raise exception 'fault injection not triggered'; exception when raise_exception then if sqlerrm<>'TEST_AUDIT_FAILURE' then raise; end if; end;
 if (select current_revision from astral_online.characters where character_id='CHR-000001') is distinct from 2 or exists(select 1 from astral_online.character_versions where character_id='CHR-000001' and revision=3) then raise exception 'partial revision write'; end if;
 p:=jsonb_set(jsonb_set(p,'{character_id}','"CHR-000003"'),'{revision}','1');
 begin perform public.astral_publish_character(a,p,0); raise exception 'first publication fault not triggered'; exception when raise_exception then if sqlerrm<>'TEST_AUDIT_FAILURE' then raise; end if; end;
 if exists(select 1 from astral_online.characters where character_id='CHR-000003') then raise exception 'orphan catalog row'; end if;
 update astral_online.accounts set status='suspended' where user_id=a;
 begin perform public.astral_publish_character(a,p,0); raise exception 'suspended administrator published'; exception when raise_exception then if sqlerrm<>'PUBLISH_FORBIDDEN' then raise; end if; end;
 update astral_online.accounts set status='active' where user_id=a;
 update astral_online.characters set status='retired' where character_id='CHR-000001';
 p:=jsonb_set(jsonb_set(p,'{character_id}','"CHR-000001"'),'{revision}','3');
 begin perform public.astral_publish_character(a,p,2); raise exception 'retired character published'; exception when raise_exception then if sqlerrm<>'STALE_OR_RETIRED' then raise; end if; end;
 if (select battle_config->'advanced' from astral_online.character_versions where character_id='CHR-000001' and revision=2) is distinct from p->'battle_config'->'advanced' then raise exception 'advanced data changed'; end if;
 if (select battle_config->'dynamic' from astral_online.character_versions where character_id='CHR-000001' and revision=2) is distinct from p->'battle_config'->'dynamic' then raise exception 'dynamic data changed'; end if;
 if (select battle_config->'growth' from astral_online.character_versions where character_id='CHR-000001' and revision=2) is distinct from p->'battle_config'->'growth' then raise exception 'growth data changed'; end if;
 if (select count(*) from astral_online.release_history)<>2 then raise exception 'audit mismatch'; end if;
 if (select count(*) from astral_online.character_versions)<>2 then raise exception 'history mismatch'; end if;
end $$;
reset role;
set local role anon;
do $$ begin
 if (select count(*) from astral_online.character_versions)<>1 or (select max(revision) from astral_online.character_versions)<>2 then raise exception 'public revision mismatch'; end if;
 if has_function_privilege(current_user,'public.astral_publish_character(uuid,jsonb,integer)','execute') then raise exception 'guest write access'; end if;
end $$;
reset role;
set local role authenticated;
do $$ begin if has_function_privilege(current_user,'public.astral_publish_character(uuid,jsonb,integer)','execute') then raise exception 'player write access'; end if; end $$;
reset role;
rollback;
