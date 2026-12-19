-- Apply to isolated acceptance only. No LOGIN, password, identity promotion,
-- activation permission, grants to existing roles, or legacy changes.
begin;
do $guard$
begin
 if to_regprocedure('public.astral_publish_character(uuid,jsonb,integer)') is not null
  or not exists(select from astral_release_private.authority_control
                where singleton and not enabled and authority_key_fingerprint is null)
  then raise exception 'STUDIO_LOCKED_ACCEPTANCE_REQUIRED';end if;
end;$guard$;
create role astral_acd_studio_worker nologin noinherit;
create schema astral_acd_studio_private;
revoke all on schema astral_acd_studio_private from public,anon,authenticated,service_role,astral_publisher_worker;
grant usage on schema astral_acd_studio_private to astral_acd_studio_worker;

-- This is an intentionally narrow trusted bridge, not a way around RLS.
-- Only the server-side worker uses it after verified Owner Auth. Underlying
-- writes lock and recheck the same Owner session and authority in the DB.
create function astral_acd_studio_private.snapshot(p_id uuid)
returns jsonb language sql stable security definer set search_path='' as $fn$
 select astral_acd_v2.get_reservation_snapshot(p_id);
$fn$;
create function astral_acd_studio_private.save_review(p_record jsonb,p_document jsonb)
returns void language sql security definer set search_path='' as $fn$
 select astral_acd_v2.save_owner_review(p_record,p_document);
$fn$;
create function astral_acd_studio_private.read_review(p_id uuid,p_owner uuid,p_session uuid)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare record jsonb;
begin
 perform astral_acd_v2.require_live_owner_session(p_owner,p_session);
 perform 1 from astral_online.accounts where user_id=p_owner and status='active' and authority='owner';
 if not found then raise exception 'BATCH_OWNER_REQUIRED';end if;
 record:=astral_acd_v2.get_owner_review(p_id);
 if record->>'ownerId' is distinct from p_owner::text or
    record->>'sessionId' is distinct from p_session::text then return null;end if;
 return record;
end;$fn$;
create function astral_acd_studio_private.confirm_review(p_record jsonb,p_document jsonb)
returns jsonb language sql security definer set search_path='' as $fn$
 select astral_acd_v2.confirm_owner_review(p_record,p_document);
$fn$;
revoke all on all functions in schema astral_acd_studio_private from public,anon,authenticated,service_role,astral_publisher_worker;
grant execute on function astral_acd_studio_private.snapshot(uuid),astral_acd_studio_private.save_review(jsonb,jsonb),
 astral_acd_studio_private.read_review(uuid,uuid,uuid),astral_acd_studio_private.confirm_review(jsonb,jsonb)
 to astral_acd_studio_worker;
commit;
