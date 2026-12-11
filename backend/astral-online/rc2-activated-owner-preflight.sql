-- RC2 read-only preflight for an activated owner environment. Never unlock issuance.
begin read only;
set local statement_timeout='10s';
do $gate$
declare g record; w record; login record; owners integer; factors integer; t text; r text;
begin
 select * into g from astral_release_private.authority_control where singleton;
 if not found or g.enabled is distinct from false then raise exception 'GLOBAL_ISSUANCE_NOT_LOCKED';end if;
 select count(*) into owners from astral_online.accounts where authority='owner' and status='active';
 if owners<1 then raise exception 'ACTIVE_OWNER_MISSING';end if;
 select count(distinct a.user_id) into factors from astral_online.accounts a join auth.users u on u.id=a.user_id join auth.mfa_factors f on f.user_id=a.user_id where a.authority='owner' and a.status='active' and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,true) and f.factor_type='totp' and f.status='verified';
 if factors<>owners then raise exception 'OWNER_TOTP_NOT_READY';end if;
 select * into w from pg_roles where rolname='astral_publisher_worker';
 if not found or w.rolcanlogin or w.rolsuper or w.rolbypassrls or w.rolcreaterole or w.rolcreatedb then raise exception 'WORKER_ROLE_UNSAFE';end if;
 select * into login from pg_roles where rolname='astral_publisher_login';
 if not found or not login.rolcanlogin or login.rolsuper or login.rolbypassrls or login.rolinherit or login.rolcreaterole or login.rolcreatedb then raise exception 'LOGIN_ROLE_NOT_READY';end if;
 if not exists(select 1 from pg_auth_members where roleid=w.oid and member=login.oid and set_option and not inherit_option and not admin_option) then raise exception 'LOGIN_MEMBERSHIP_INVALID';end if;
 if exists(select 1 from pg_auth_members where roleid=w.oid and member<>login.oid and (set_option or inherit_option)) then raise exception 'UNEXPECTED_WORKER_MEMBERSHIP';end if;
 foreach t in array array['approvals','issuance','resource_floor','authority_control','approval_events'] loop
 if not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='astral_release_private' and c.relname=t and c.relkind='r' and c.relrowsecurity) then raise exception 'PRIVATE_RLS_MISSING: %',t;end if;
 foreach r in array array['anon','authenticated','service_role','authenticator'] loop
 if has_schema_privilege(r,'astral_release_private','usage') or has_table_privilege(r,'astral_release_private.'||t,'insert,update,delete,select') then raise exception 'PRIVATE_PRIVILEGE_LEAK';end if;
 end loop;
 end loop;
 foreach r in array array['anon','authenticated','service_role','authenticator'] loop
 if has_function_privilege(r,'astral_release_private.issue(uuid,text,jsonb,text,text,text,bigint,bigint,bigint,text)','execute') or has_function_privilege(r,'astral_release_private.issue_bound_internal(uuid,text,jsonb,text,text,text,bigint,bigint,bigint,text)','execute') then raise exception 'ISSUE_EXECUTE_LEAK';end if;
 end loop;
 if has_function_privilege('astral_publisher_worker','astral_release_private.issue_bound_internal(uuid,text,jsonb,text,text,text,bigint,bigint,bigint,text)','execute') then raise exception 'WORKER_BYPASS';end if;
 if has_column_privilege('service_role','astral_online.accounts','authority','insert,update') then raise exception 'AUTHORITY_WRITE_LEAK';end if;
 if to_regclass('astral_release_private.equipment_control') is not null then
 execute 'select enabled from astral_release_private.equipment_control where singleton' into g;
 if g.enabled is distinct from false then raise exception 'EQUIPMENT_ISSUANCE_NOT_LOCKED';end if;
 end if;
end;$gate$;
select 'RC2_ACTIVATED_OWNER_LOCKED_PREFLIGHT_PASS' as result;
rollback;
