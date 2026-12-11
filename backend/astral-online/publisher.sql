-- Alpha 3A candidate. DO NOT deploy until review and CI pass.
-- Only a trusted server service may call; no client-facing publication endpoint.
begin;
create function public.astral_publish_character(p_actor uuid,p_payload jsonb,p_expected_revision integer)
returns integer language plpgsql security invoker set search_path='' as $$
declare
  cid text := p_payload->>'character_id';
  rev integer := (p_payload->>'revision')::integer;
  old_rev integer;
  old_status text;
begin
  if p_expected_revision is null or p_expected_revision<0 or rev is null or rev<>p_expected_revision+1 then raise exception 'INVALID_REVISION'; end if;
  perform 1 from astral_online.accounts where user_id=p_actor and status='active' and authority in ('admin','owner') for share;
  if not found then raise exception 'PUBLISH_FORBIDDEN'; end if;
  if cid is null or cid !~ '^CHR-[0-9]{6}$' or (p_payload->>'schema_version') is distinct from '1'
    or jsonb_typeof(p_payload->'profile') is distinct from 'object'
    or jsonb_typeof(p_payload->'battle_config') is distinct from 'object'
    or jsonb_typeof(p_payload->'asset_manifest') is distinct from 'array'
    or (p_payload->'battle_config'->>'engine') is distinct from 'APB-1.0-RC1-growth-v4'
    or jsonb_typeof(p_payload->'battle_config'->'growth') is distinct from 'object'
    or (p_payload->'battle_config'->'growth'->>'policy') is distinct from 'actual-core-3.5.4-cap-only-v1'
    or jsonb_typeof(p_payload->'battle_config'->'growth'->'levels') is distinct from 'array'
    or jsonb_array_length(p_payload->'battle_config'->'growth'->'levels')<>90
    or jsonb_typeof(p_payload->'battle_config'->'dynamic') is distinct from 'object'
    or jsonb_typeof(p_payload->'battle_config'->'dynamic'->'talents') is distinct from 'array'
    or coalesce(jsonb_typeof(p_payload->'battle_config'->'dynamic'->'weapon'),'missing') not in ('null','object')
    or jsonb_typeof(p_payload->'battle_config'->'advanced') is distinct from 'object'
    or not ((p_payload->'battle_config'->'advanced') ?& array['critRate','critDamage','energyEfficiency','healingBonus','elements'])
    or jsonb_typeof(p_payload->'battle_config'->'advanced'->'elements') is distinct from 'object'
    or not ((p_payload->'battle_config'->'advanced'->'elements') ?& array['火','水','风','雷','冰','草','地','光','暗','空数'])
    or jsonb_typeof(p_payload->'battle_config'->'skills') is distinct from 'array'
    or jsonb_array_length(p_payload->'battle_config'->'skills')<>4
    or jsonb_array_length(p_payload->'asset_manifest')<>3 then raise exception 'INVALID_PAYLOAD'; end if;
  insert into astral_online.characters(character_id) values(cid) on conflict(character_id) do nothing;
  select current_revision,status into old_rev,old_status from astral_online.characters where character_id=cid for update;
  if coalesce(old_rev,0)<>p_expected_revision or old_status='retired' then raise exception 'STALE_OR_RETIRED'; end if;
  insert into astral_online.character_versions(character_id,revision,schema_version,display_name,element,role,profile,battle_config,asset_manifest)
   values(cid,rev,1,p_payload->>'display_name',p_payload->>'element',p_payload->>'role',p_payload->'profile',p_payload->'battle_config',p_payload->'asset_manifest');
  update astral_online.characters set current_revision=rev,status='published',published_at=now() where character_id=cid;
  insert into astral_online.release_history(character_id,revision,action) values(cid,rev,'publish');
  return rev;
end $$;
revoke all on function public.astral_publish_character(uuid,jsonb,integer) from public,anon,authenticated,service_role;
grant execute on function public.astral_publish_character(uuid,jsonb,integer) to service_role;
commit;
