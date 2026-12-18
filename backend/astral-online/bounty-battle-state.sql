begin;
alter table astral_bounty_private.attempt
 add column battle_snapshot jsonb,
 add column commands jsonb not null default '[]'::jsonb;

-- Only the authenticated Edge referee may read or write authoritative battle state.
create function public.astral_bounty_battle_state(
 p_user uuid,p_request uuid,p_action text,p_snapshot jsonb default null,
 p_index integer default null,p_command jsonb default null,p_result text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 a astral_bounty_private.attempt%rowtype;
 n integer;
begin
 perform 1 from astral_online.accounts where user_id=p_user and status='active' for update;
 if not found then raise exception 'ACCOUNT_INACTIVE'; end if;
 select * into strict a from astral_bounty_private.attempt
  where user_id=p_user and request_id=p_request and mode='challenge';
 if p_action='init' and a.battle_snapshot is null and a.receipt is null then
  if jsonb_typeof(p_snapshot) is distinct from 'object' then raise exception 'BOUNTY_INVALID_SNAPSHOT'; end if;
  update astral_bounty_private.attempt set battle_snapshot=p_snapshot
   where user_id=p_user and request_id=p_request returning * into a;
 elsif p_action='advance' then
  if a.battle_snapshot is null or p_index is null or p_index<0 or p_index>200
   or (p_result is not null and p_result not in ('win','lose','draw')) then
    raise exception 'BOUNTY_INVALID_COMMAND';
  end if;
  n:=jsonb_array_length(a.commands);
  if a.receipt is null then
   if p_index<n and a.commands->p_index is distinct from p_command then
    raise exception 'BOUNTY_REQUEST_CONFLICT';
   elsif p_index>n then
    raise exception 'BOUNTY_REQUEST_CONFLICT';
   elsif p_index=n then
    if exists(select 1 from astral_sta_private.battles where user_id=p_user and battle_id=p_request
      and (expires_at<=clock_timestamp() or state='cancelled')) then
     perform public.astral_bounty_settle(p_user,p_request,false);
    else
     if p_command is not null then
      if jsonb_typeof(p_command) is distinct from 'object' or n>=200 then
       raise exception 'BOUNTY_INVALID_COMMAND';
      end if;
      update astral_bounty_private.attempt set commands=commands||jsonb_build_array(p_command)
       where user_id=p_user and request_id=p_request;
     elsif p_result is null then
      raise exception 'BOUNTY_INVALID_COMMAND';
     end if;
     if p_result is not null then
      perform public.astral_bounty_settle(p_user,p_request,p_result='win');
     end if;
    end if;
   end if;
  end if;
  select * into strict a from astral_bounty_private.attempt where user_id=p_user and request_id=p_request;
 elsif p_action is distinct from 'read' and p_action is distinct from 'init' then
  raise exception 'BOUNTY_INVALID_REQUEST';
 end if;
 return jsonb_build_object('tier',a.tier,'snapshot',a.battle_snapshot,'commands',a.commands,'receipt',a.receipt);
end;
$$;
revoke all on function public.astral_bounty_battle_state(uuid,uuid,text,jsonb,integer,jsonb,text)
 from public,anon,authenticated,service_role;
grant execute on function public.astral_bounty_battle_state(uuid,uuid,text,jsonb,integer,jsonb,text)
 to service_role;
commit;
