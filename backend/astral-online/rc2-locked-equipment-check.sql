begin read only;
do $gate$ declare t text;r text;f text; begin
if not exists(select 1 from astral_release_private.authority_control where singleton and not enabled) or not exists(select 1 from astral_release_private.equipment_control where singleton and not enabled) then raise exception 'NOT_LOCKED';end if;
if not exists(select 1 from pg_constraint where conrelid='astral_release_private.equipment_control'::regclass and conname='equipment_rc2_deployment_lock' and convalidated) then raise exception 'HARD_LOCK_MISSING';end if;
foreach t in array array['equipment_control','equipment_approvals','equipment_catalog','equipment_versions','equipment_events','equipment_revocations'] loop
if not exists(select 1 from pg_class where oid=to_regclass('astral_release_private.'||t) and relrowsecurity) then raise exception 'RLS_MISSING';end if;
foreach r in array array['anon','authenticated','service_role','authenticator','astral_publisher_worker'] loop
if has_table_privilege(r,'astral_release_private.'||t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') then raise exception 'TABLE_ACL_LEAK % %',r,t;end if;
end loop;
end loop;
foreach r in array array['anon','authenticated','service_role','authenticator','astral_publisher_worker'] loop
foreach f in array array['configure_equipment(boolean,text,text)','approve_equipment(jsonb,text,text)','revoke_equipment(text,text)','issue_equipment(uuid,text,bytea,text,text,text,text)','withdraw_equipment(uuid,text,integer,text)'] loop
if has_function_privilege(r,'astral_release_private.'||f,'EXECUTE') then raise exception 'FUNCTION_ACL_LEAK % %',r,f;end if;
end loop;
if has_table_privilege(r,'astral_release_private.equipment_feed_candidates','SELECT') then raise exception 'VIEW_ACL_LEAK';end if;
end loop;
if exists(select 1 from astral_release_private.equipment_versions) or exists(select 1 from astral_release_private.equipment_approvals) then raise exception 'UNEXPECTED_ISSUANCE';end if;
end;$gate$;
select 'RC2_LOCKED_EQUIPMENT_FOUNDATION_PASS' as result;
rollback;
