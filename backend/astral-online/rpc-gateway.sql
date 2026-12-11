begin;
create function public.astral_catalog() returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(v) order by v.character_id),'[]'::jsonb)
 from (select character_id,revision,schema_version,display_name,element,role,profile,battle_config,asset_manifest from astral_online.character_versions order by character_id limit 1000) v
$$;
create function public.astral_account() returns jsonb language sql stable security invoker set search_path='' as $$
 select to_jsonb(a) from astral_online.accounts a where a.user_id=(select auth.uid())
$$;
create function public.astral_collection() returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(v) order by v.character_id),'[]'::jsonb)
 from (select character_id,acquired_at,acquired_via,level,breakthrough from astral_online.player_characters where user_id=(select auth.uid()) order by character_id limit 1000) v
$$;
create function public.astral_provision(p_user_id uuid,p_nickname text) returns void language sql security invoker set search_path='' as $$
 insert into astral_online.accounts(user_id,nickname) values(p_user_id,p_nickname) on conflict(user_id) do nothing
$$;
revoke all on function public.astral_catalog(),public.astral_account(),public.astral_collection(),public.astral_provision(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.astral_catalog() to anon,authenticated;
grant execute on function public.astral_account(),public.astral_collection() to authenticated;
grant execute on function public.astral_provision(uuid,text) to service_role;
notify pgrst,'reload schema';
commit;
