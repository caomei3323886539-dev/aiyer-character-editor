-- Disposable CI database: unlike the legacy fixture, staging has no public
-- publisher. Move the fixture's implementation, then install the same bridge.
alter function public.astral_publish_character(uuid,jsonb,integer) set schema astral_release_private;
\ir studio-db.sql
begin;
do $acl$
declare r text; isolated name:='astral_acd_studio_worker';
begin
 foreach r in array array['anon','authenticated','service_role','astral_publisher_worker'] loop
  if has_schema_privilege(r,'astral_acd_studio_private','usage')
   or exists(select from pg_proc p where p.pronamespace='astral_acd_studio_private'::regnamespace and has_function_privilege(r,p.oid,'execute'))
  then raise exception 'STUDIO_BRIDGE_PRIVILEGE_LEAK';end if;
 end loop;
 if has_schema_privilege(isolated,'astral_acd_v2','usage')
  or has_schema_privilege(isolated,'astral_release_private','usage')
  or has_schema_privilege(isolated,'astral_online','usage')
  or has_table_privilege(isolated,'astral_online.player_characters','select,insert,update,delete')
  or has_function_privilege(isolated,'astral_acd_v2.activate_acceptance_batch(uuid,uuid,text)','execute')
  or exists(select from pg_roles where rolname=isolated and (rolcanlogin or rolsuper or rolbypassrls or rolcreatedb or rolcreaterole))
  or (select count(*) from pg_proc p where p.pronamespace='astral_acd_studio_private'::regnamespace
       and has_function_privilege(isolated,p.oid,'execute'))<>4
 then raise exception 'STUDIO_WORKER_SCOPE_CHANGED';end if;
end;$acl$;
set local role astral_acd_studio_worker;
do $unknown$ begin
 if astral_acd_studio_private.snapshot('00000000-0000-4000-8000-000000000099') is not null
 then raise exception 'STUDIO_UNKNOWN_CANDIDATE';end if;
end;$unknown$;
reset role;
rollback;
