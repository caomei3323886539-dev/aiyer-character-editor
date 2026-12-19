-- Isolated acceptance only. The operator reads a current snapshot, not a release receipt.
begin;
create function astral_acd_v2.get_reservation_snapshot(p_request_id uuid)
returns jsonb language sql stable security invoker set search_path='' as $snapshot$
 select jsonb_build_object(
  'requestId',r.request_id,'roles',r.proposed_roles,
  'registry',coalesce((
   select jsonb_agg(jsonb_build_object(
    'characterId',coalesce(c.character_id,i.character_id),
    'key',case when c.status='draft' then null else i.role_key end,
    'status',case when c.status is null or c.status='draft' then 'reserved' else c.status end,
    'revision',coalesce(c.current_revision,0))
    order by coalesce(c.character_id,i.character_id) collate "C")
   from astral_online.characters c
   full join astral_acd_v2.reserved_identities i on c.character_id=i.character_id
  ),'[]'::jsonb))
 from astral_acd_v2.reservation_requests r where r.request_id=p_request_id;
$snapshot$;
revoke all on function astral_acd_v2.get_reservation_snapshot(uuid)
 from public,anon,authenticated,service_role,astral_publisher_worker;
commit;
