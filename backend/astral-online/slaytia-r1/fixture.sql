-- Isolated CI cluster only.
DO $$ BEGIN IF current_database()<>'slaytia_ci' THEN RAISE EXCEPTION 'CI only'; END IF; END $$;
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE SCHEMA astral_online; CREATE SCHEMA astral_game_private; CREATE SCHEMA astral_release_private;
CREATE TABLE astral_online.accounts(user_id uuid PRIMARY KEY,status text,authority text);
CREATE TABLE astral_online.player_characters(user_id uuid,character_id text,level int,breakthrough int,acquired_via text,PRIMARY KEY(user_id,character_id));
CREATE TABLE astral_online.characters(character_id text PRIMARY KEY,current_revision int,status text,published_at timestamptz);
CREATE TABLE astral_online.character_versions(character_id text,revision int,display_name text,element text,battle_config jsonb,asset_manifest jsonb);
CREATE TABLE astral_game_private.ami_character(user_id uuid,character_id text,xp int,magic_rank int,skills int[],PRIMARY KEY(user_id,character_id));
CREATE TABLE astral_release_private.authority_control(singleton boolean,enabled boolean,authority_key_fingerprint text);
CREATE TABLE astral_release_private.issuance(approval_id text,actor uuid,character_id text,revision int,envelope_sha256 text);
CREATE TABLE astral_release_private.approvals(approval_id text,actor uuid,character_id text,authority_key_fingerprint text,envelope_sha256 text,revoked boolean,expires_at timestamptz,payload jsonb,package_sha256 text);
INSERT INTO astral_release_private.authority_control VALUES(true,false,'fixture');
INSERT INTO astral_online.accounts VALUES('00000000-0000-4000-8000-000000000001','active','owner');
\ir migration.sql
\ir database.sql
DO $$
BEGIN
 BEGIN
  PERFORM astral_release_private.slaytia_owner_test_grant('missing');
  RAISE EXCEPTION 'Grant must be locked';
 EXCEPTION WHEN others THEN IF SQLERRM <> 'AUTHORITY_LOCKED' THEN RAISE; END IF; END;
 UPDATE astral_release_private.authority_control SET enabled=true;
 BEGIN
  PERFORM astral_release_private.slaytia_owner_test_grant('missing');
  RAISE EXCEPTION 'Unapproved grant';
 EXCEPTION WHEN others THEN IF SQLERRM <> 'VERIFIED_OWNER_ISSUANCE_REQUIRED' THEN RAISE; END IF; END;
 IF EXISTS(SELECT FROM astral_online.player_characters) THEN RAISE EXCEPTION 'Unexpected grant'; END IF;
END $$;
