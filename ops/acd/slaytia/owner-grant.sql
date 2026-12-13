create or replace function astral_release_private.slaytia_owner_test_grant(p_approval_id text)
returns text language plpgsql security invoker set search_path='' as $grant$
declare
 uid_owner uuid;
 cid constant text:='CHR-900001';
 added int;
begin
 if not exists(select 1 from astral_release_private.authority_control where singleton and enabled) then raise exception 'AUTHORITY_LOCKED'; end if;
 select a.user_id into strict uid_owner from astral_online.accounts a
 where a.authority='owner' and a.status='active' for share;
 perform 1 from astral_release_private.issuance i
 join astral_release_private.approvals a on a.approval_id=i.approval_id and a.actor=i.actor and a.envelope_sha256=i.envelope_sha256
 join astral_release_private.authority_control ctrl on ctrl.authority_key_fingerprint=a.authority_key_fingerprint and ctrl.enabled
 join astral_online.characters c on c.character_id=i.character_id and c.current_revision=i.revision
 join astral_online.character_versions v on v.character_id=c.character_id and v.revision=c.current_revision
 where i.approval_id=p_approval_id and i.actor=uid_owner and i.character_id=cid and i.revision=1
 and a.character_id=cid and a.revoked=false and a.expires_at>clock_timestamp()
 and c.status='published' and c.published_at<=now() and v.display_name='斯蕾缇娅' and v.element='空数'
 and v.battle_config=a.payload->'battle_config' and v.asset_manifest=a.payload->'asset_manifest'
 and v.battle_config#>>'{growth,levels,0,attack}'='720'
 and v.battle_config#>>'{skills,3,percent}'='1021'
 for share of i,a,c,v,ctrl;
 if not found then raise exception 'VERIFIED_OWNER_ISSUANCE_REQUIRED';end if;
 insert into astral_online.player_characters(user_id,character_id,level,breakthrough,acquired_via)
 values(uid_owner,cid,1,0,'test_grant') on conflict(user_id,character_id) do nothing;
 get diagnostics added=row_count;
 if added=0 then return 'ALREADY_OWNED';end if;
 insert into astral_game_private.ami_character(user_id,character_id,xp,magic_rank,skills)
 values(uid_owner,cid,0,0,array[1,1,1,1]);
 return 'OWNER_TEST_GRANTED';
end;
$grant$;
revoke all on function astral_release_private.slaytia_owner_test_grant(text) from public,anon,authenticated,service_role;