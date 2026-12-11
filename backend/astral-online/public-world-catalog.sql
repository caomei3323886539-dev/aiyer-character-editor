-- Read-only world catalog. Apply after schema.sql/rpc-gateway.sql.
-- The existing RLS policies stay unchanged; this narrower projection additionally
-- excludes retired characters so old clients can keep their historical semantics.
begin;
create or replace function public.astral_world_catalog()
returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(result) order by result.character_id),'[]'::jsonb)
 from (
  select v.character_id,v.revision,v.schema_version,v.display_name,v.element,v.role,
   jsonb_build_object('race',v.profile->>'race','description',v.profile->>'description') as profile,
   jsonb_build_object('skills',coalesce((
    select jsonb_agg(jsonb_build_object('name',s.value->>'name') order by s.slot)
    from jsonb_array_elements(case when jsonb_typeof(v.battle_config->'skills')='array'
      then v.battle_config->'skills' else '[]'::jsonb end) with ordinality as s(value,slot)
    where s.slot<=4),'[]'::jsonb)) as battle_config,
   coalesce((
    select jsonb_agg(jsonb_build_object('kind',a.value->>'kind','path',a.value->>'path',
      'sha256',a.value->>'sha256','bytes',a.value->'bytes') order by a.value->>'kind')
    from jsonb_array_elements(v.asset_manifest) as a(value)
    where a.value->>'kind' in ('avatar','portrait','battle-portrait')
      and a.value->>'path' = 'assets/character/official/'||v.character_id||'/r'||v.revision::text||'/'||(a.value->>'kind')||'.png'
   ),'[]'::jsonb) as asset_manifest
  from astral_online.characters as c
  join astral_online.character_versions as v on (v.character_id,v.revision)=(c.character_id,c.current_revision)
  where c.status='published' and c.published_at<=now()
  order by v.character_id
  limit 1000
 ) as result
$$;
revoke all on function public.astral_world_catalog() from public,anon,authenticated,service_role;
grant execute on function public.astral_world_catalog() to anon,authenticated;
notify pgrst,'reload schema';
commit;
