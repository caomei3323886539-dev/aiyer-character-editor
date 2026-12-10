\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
set local role service_role;
insert into astral_online.accounts(user_id,nickname,authority) values ('00000000-0000-4000-8000-000000000001','Admin','admin'),('00000000-0000-4000-8000-000000000002','Player','player');
do $$
declare a uuid:='00000000-0000-4000-8000-000000000001'; b uuid:='00000000-0000-4000-8000-000000000002';
 p jsonb:='{"character_id":"CHR-000001","revision":1,"schema_version":1,"display_name":"CI only","element":"空数","role":"输出","profile":{},"battle_config":{"engine":"APB-1.0-RC1-static-v1","skills":[{},{},{},{}]},"asset_manifest":[{},{},{}]}';
begin
 begin perform public.astral_publish_character(b,p,0); raise exception 'player unexpectedly published'; exception when raise_exception then if sqlerrm<>'PUBLISH_FORBIDDEN' then raise; end if; end;
 if public.astral_publish_character(a,p,0)<>1 then raise exception 'publish failed'; end if;
 begin perform public.astral_publish_character(a,p,0); raise exception 'stale unexpectedly published'; exception when raise_exception then if sqlerrm<>'STALE_OR_RETIRED' then raise; end if; end;
 p:=jsonb_set(p,'{revision}','2');if public.astral_publish_character(a,p,1)<>2 then raise exception 'revision failed'; end if;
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
