BEGIN READ ONLY;
DO $check$
BEGIN
 IF EXISTS (SELECT 1 FROM astral_game_private.slaytia_r1_state(NULL)) THEN RAISE EXCEPTION 'Invalid anonymous ownership'; END IF;
 IF EXISTS (SELECT 1 FROM unnest(array['anon','authenticated','service_role']) r WHERE
 has_function_privilege(r,'astral_game_private.slaytia_r1_state(uuid)','execute') OR
 has_function_privilege(r,'astral_release_private.slaytia_owner_test_grant(text)','execute') OR
 has_table_privilege(r,'astral_game_private.character_talent_unlock','INSERT,UPDATE,DELETE,SELECT')) THEN RAISE EXCEPTION 'Unexpected client permissions'; END IF;
 IF position('growth,levels,0,bare,base,attack' in pg_get_functiondef('astral_release_private.slaytia_owner_test_grant(text)'::regprocedure))=0 OR position('skills,3,effects,0,percent' in pg_get_functiondef('astral_release_private.slaytia_owner_test_grant(text)'::regprocedure))=0 THEN RAISE EXCEPTION 'Wrong package schema'; END IF;
END $check$;
ROLLBACK;
