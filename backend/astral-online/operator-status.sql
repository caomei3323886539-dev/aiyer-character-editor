-- Read-only status projection; no public issuance or credential API.
begin;
create function public.astral_operator_status()
returns jsonb language plpgsql stable security definer set search_path='' as $operator$
declare actor uuid; sid uuid; claims jsonb; authority text; c astral_release_private.authority_control%rowtype; factor_ready boolean; session_aal text; login_ready boolean;
begin
 actor:=auth.uid(); claims:=auth.jwt();
 if actor is null or claims->>'role' is distinct from 'authenticated' or coalesce(claims->>'session_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'OPERATOR_FORBIDDEN' using errcode='42501';end if;
 sid:=(claims->>'session_id')::uuid;
 select a.authority into authority from astral_online.accounts a join auth.users u on u.id=a.user_id where a.user_id=actor and a.status='active' and a.authority in ('admin','owner') and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,true);
 if not found then raise exception 'OPERATOR_FORBIDDEN' using errcode='42501';end if;
 select s.aal::text into session_aal from auth.sessions s where s.id=sid and s.user_id=actor and (s.not_after is null or s.not_after>statement_timestamp());
 if not found then raise exception 'OPERATOR_SESSION_REVOKED' using errcode='42501';end if;
 select exists(select 1 from auth.mfa_factors f where f.user_id=actor and f.factor_type='totp' and f.status='verified') into factor_ready;
 select * into c from astral_release_private.authority_control where singleton;
 if not found then raise exception 'OPERATOR_CONTROL_MISSING';end if;
 select exists(select 1 from pg_catalog.pg_roles r join pg_catalog.pg_auth_members m on m.member=r.oid join pg_catalog.pg_roles w on w.oid=m.roleid where r.rolname='astral_publisher_login' and r.rolcanlogin and not r.rolsuper and not r.rolbypassrls and not r.rolcreaterole and not r.rolcreatedb and not r.rolinherit and w.rolname='astral_publisher_worker' and m.set_option and not m.inherit_option and not m.admin_option) into login_ready;
 return jsonb_build_object('schemaVersion',1,'authority',authority,'sessionActive',true,'totpBound',factor_ready,'mfaSession',factor_ready and coalesce(session_aal='aal2',false) and coalesce(claims->>'aal'='aal2',false),'authorityKeyConfigured',c.authority_key_fingerprint is not null,'publisherLoginConfigured',login_ready,'issuanceEnabled',c.enabled);
end;$operator$;
revoke all on function public.astral_operator_status() from public,anon,authenticated,service_role;
grant execute on function public.astral_operator_status() to authenticated;
notify pgrst,'reload schema';
commit;
