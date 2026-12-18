begin;
do $$
begin
 if (select count(*) from astral_bounty_private.stage)<>18
  or has_function_privilege('authenticated','public.astral_bounty_settle(uuid,uuid,boolean)','EXECUTE')
  or has_function_privilege('authenticated','public.astral_bounty_battle_state(uuid,uuid,text,jsonb,integer,jsonb,text)','EXECUTE')
  or not has_function_privilege('service_role','public.astral_bounty_battle_state(uuid,uuid,text,jsonb,integer,jsonb,text)','EXECUTE')
 then
  raise exception 'BOUNTY_ACTIVATION_CHECK_FAILED';
 end if;
end;
$$;
update astral_bounty_private.switch set enabled=true where singleton;
commit;
