-- Move the privileged read into a non-exposed schema; keep REST endpoint invoker-only.
begin;
create schema astral_operator_gate;
revoke all on schema astral_operator_gate from public,anon,authenticated,service_role,astral_publisher_worker;
grant usage on schema astral_operator_gate to authenticated;
alter function public.astral_operator_status() set schema astral_operator_gate;
revoke all on function astral_operator_gate.astral_operator_status() from public,anon,service_role,astral_publisher_worker;
grant execute on function astral_operator_gate.astral_operator_status() to authenticated;
create function public.astral_operator_status()
returns jsonb language sql stable security invoker set search_path='' as $status$
 select astral_operator_gate.astral_operator_status()
$status$;
revoke all on function public.astral_operator_status() from public,anon,authenticated,service_role,astral_publisher_worker;
grant execute on function public.astral_operator_status() to authenticated;
notify pgrst,'reload schema';
commit;
