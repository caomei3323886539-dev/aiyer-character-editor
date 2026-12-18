-- Review candidate, not a standalone release or role grant.
CREATE OR REPLACE FUNCTION public.astral_world_catalog()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select coalesce(jsonb_agg(to_jsonb(result) order by result.character_id),'[]'::jsonb)
 from (
  select v.character_id,v.revision,v.schema_version,v.display_name,v.element,v.role,
   (jsonb_build_object('race',v.profile->>'race','description',v.profile->>'description') ||
    case when v.character_id='CHR-900002' and v.revision=1 and v.battle_config->>'engine'='APB-extension/1' and v.battle_config->>'candidateSha256'='6fa086aec2556c9bd5ed15394bc10e7a72f4586fba2d83f811da54d281aed775' and v.battle_config->>'engineSha256'='024678bf0a54f5dcf4b9e630276e34a62fab6c249c504f82a5bc17c77b898b09' then jsonb_build_object('region',v.profile->>'region','rarity',5) else '{}'::jsonb end) as profile,
   jsonb_build_object('skills',coalesce((
    select jsonb_agg((jsonb_build_object('name',s.value->>'name') ||
      case when v.character_id='CHR-900002' and v.revision=1 and v.battle_config->>'engine'='APB-extension/1' and v.battle_config->>'candidateSha256'='6fa086aec2556c9bd5ed15394bc10e7a72f4586fba2d83f811da54d281aed775' and v.battle_config->>'engineSha256'='024678bf0a54f5dcf4b9e630276e34a62fab6c249c504f82a5bc17c77b898b09' then jsonb_build_object('effect',s.value->>'effect') else '{}'::jsonb end) order by s.slot)
    from jsonb_array_elements(case when jsonb_typeof(v.battle_config->'skills')='array'
      then v.battle_config->'skills' else '[]'::jsonb end) with ordinality as s(value,slot)
    where s.slot<=4),'[]'::jsonb)) ||
   case when v.character_id='CHR-900002' and v.revision=1 and v.battle_config->>'engine'='APB-extension/1' and v.battle_config->>'candidateSha256'='6fa086aec2556c9bd5ed15394bc10e7a72f4586fba2d83f811da54d281aed775' and v.battle_config->>'engineSha256'='024678bf0a54f5dcf4b9e630276e34a62fab6c249c504f82a5bc17c77b898b09' then jsonb_build_object(
    'engine','APB-extension/1','candidateSha256','6fa086aec2556c9bd5ed15394bc10e7a72f4586fba2d83f811da54d281aed775','engineSha256','024678bf0a54f5dcf4b9e630276e34a62fab6c249c504f82a5bc17c77b898b09',
    'progression',jsonb_build_object('levelCap',90,'breakthroughEvery',10,
     'base','{"hp":612,"mp":864,"attack":648,"defense":24,"speed":118}'::jsonb,
     'increments','{"hp":62,"mp":15,"attack":27,"defense":3,"speed":2}'::jsonb),
    'talentDisplay',coalesce((select jsonb_agg(jsonb_build_object('name',t.x->>'name','effect',t.x->>'effect') order by t.ord)
      from jsonb_array_elements(case when jsonb_typeof(v.battle_config->'talentDisplay')='array' then v.battle_config->'talentDisplay' else '[]'::jsonb end) with ordinality t(x,ord)
      where t.ord<=4),'[]'::jsonb)
   ) else '{}'::jsonb end as battle_config,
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
$function$
;
