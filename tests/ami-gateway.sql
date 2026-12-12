-- Disposable CI fixture, never deployed.
do $$ begin if current_database()<>'ami_disposable' then raise exception 'test database only';end if;end$$;
set search_path=astral_game_private,public;
insert into auth.users select md5(n::text)::uuid,now(),false from generate_series(1,2) n;
insert into auth.sessions select md5(id::text)::uuid,id,now()+interval '1 hour' from auth.users;
insert into astral_online.accounts select id,'active' from auth.users;
insert into astral_online.characters values('CHR-000001','published',1,now());
insert into astral_online.player_characters values(md5('1')::uuid,'CHR-000001',9,0);
insert into ami_character values(md5('1')::uuid,'CHR-000001',0,3,array[1,1,1,1]);
insert into ami_weapon values(md5('w')::uuid,md5('1')::uuid,29,0,0,true);
create function public.test_session(n text) returns void language sql as $$
 select set_config('request.jwt.claims',jsonb_build_object('sub',md5(n)::uuid,'role','authenticated','session_id',md5((md5(n)::uuid)::text)::uuid)::text,false)
$$;
select test_session('1');
create function public.must_fail(q text,expected text) returns void language plpgsql as $$
begin
 begin execute q;exception when others then if sqlerrm=expected then return;else raise;end if;end;
 raise exception 'expected %',expected;
end$$;
create function public.check_fail(a uuid,msg text) returns void language sql as $$
 select public.must_fail(format('select public.astral_material_execute(%L)',a),msg)
$$;
do $$
declare u uuid:=md5('1')::uuid; t text:='CHR-000001'; w text:=md5('w')::uuid::text; exp timestamptz:=now()+interval '1 hour';
 a uuid; p uuid; b uuid; r jsonb; k text; i int;
begin
 assert not has_function_privilege('authenticated','public.astral_material_execute(uuid)','execute');
 assert not has_function_privilege('anon','public.astral_material_actions()','execute');
 assert not has_schema_privilege('authenticated','astral_game_private','usage');
 assert not has_function_privilege('service_role','astral_game_private.ami_issue(uuid,text,uuid,timestamptz,text,integer)','execute');
 assert (astral_material_actions()->>'enabled')='false';
 foreach k in array array['BOSS_REWARD','EVENT_REWARD','MAIL_CLAIM','ADMIN_GRANT','QUEST_REWARD'] loop
  insert into ami_policy(kind,label,changes,enabled) values(k,k,'{"001":1,"004":1,"005":1,"006":1,"011":1,"012":1,"013":1}',true) returning policy_id into p;
  a:=ami_issue(u,k,p,exp);
  assert ami_issue(u,k,p,exp)=a;
  if k='BOSS_REWARD' then
   perform check_fail(a,'AMI_UNAVAILABLE');
   update ami_control set enabled=true;
  end if;
  perform test_session('2');
  assert astral_material_actions()->'actions'='[]'::jsonb;
  perform check_fail(a,'AMI_UNAVAILABLE');
  perform test_session('1');
  r:=astral_material_execute(a);
  assert r=astral_material_execute(a);
 end loop;
 assert (select count(*) from material_transaction)=5;
 assert (select count(*) from material_ledger)=35;
 assert (select count(*) from ami_action where receipt is not null)=5;
 assert (select amount from material_balance where material_id='001')=5;
 perform must_fail(format('select ami_issue(%L,%L,%L,%L)',u,'BOSS_REWARD',p,exp),'AMI_SOURCE_CONFLICT');
 b:=ami_issue(u,'changed',p,exp);
 update ami_policy set changes='{"001":14}' where policy_id=p;
 perform check_fail(b,'AMI_POLICY_CHANGED');
 update ami_policy set changes='{"001":1}' where policy_id=p;
 b:=ami_issue(u,'revoked',p,exp);
 update ami_action set revoked=true where action_id=b;
 perform check_fail(b,'AMI_UNAVAILABLE');
 insert into ami_policy(kind,label,changes,enabled,from_step,required_xp) values('CHARACTER_EXP','xp','{"001":-1,"002":-1}',true,9,20000) returning policy_id into p;
 a:=ami_issue(u,'short',p,exp,t);
 perform check_fail(a,'AMI_INSUFFICIENT_MATERIALS');
 assert (select amount from material_balance where material_id='001')=5;
 assert not exists(select 1 from material_ledger where transaction_id=a);
 update ami_policy set changes='{"001":-1}',required_xp=8000 where policy_id=p;
 a:=ami_issue(u,'xp',p,exp,t);b:=ami_issue(u,'stale',p,exp,t);
 r:=astral_material_execute(a);assert astral_material_execute(a)=r;
 assert r#>>'{receipt,after,level}'='10';
 perform check_fail(b,'AMI_STALE_PROGRESS');
 update ami_policy set from_step=10 where policy_id=p;
 perform check_fail(ami_issue(u,'cap',p,exp,t),'AMI_LEVEL_CAP');
 insert into ami_policy(kind,label,changes,enabled,from_step) values('CHARACTER_ASCENSION','stage','{"011":-1}',true,0) returning policy_id into p;
 a:=ami_issue(u,'asc',p,exp,t);
 perform check_fail(a,'AMI_BREAKTHROUGH_POLICY_REQUIRED');
 insert into ami_breakthrough_approval select policy_id,to_jsonb(q) from ami_policy q where policy_id=p;
 assert astral_material_execute(a)#>>'{receipt,after,stage}'='1';
 insert into ami_policy(kind,label,changes,enabled,from_step) values('SKILL_UPGRADE','skill','{"004":-1}',true,1) returning policy_id into p;
 assert astral_material_execute(ami_issue(u,'skill',p,exp,t,2))#>>'{receipt,after,skill}'='2';
 for i in 3..5 loop
  insert into ami_policy(kind,label,changes,enabled,from_step) values('MAGIC_RANK','rank',jsonb_build_object('01'||(i-2),-1),true,i) returning policy_id into p;
  assert (astral_material_execute(ami_issue(u,'rank'||i,p,exp,t))#>>'{receipt,after,rank}')::int=i+1;
 end loop;
 insert into ami_policy(kind,label,changes,enabled,from_step,required_xp) values('WEAPON_EXP','wxp','{"006":-1}',true,29,2000) returning policy_id into p;
 perform must_fail(format('select ami_issue(%L,%L,%L,%L,%L)',md5('2')::uuid,'wrong',p,exp,w),'AMI_NOT_OWNED');
 assert astral_material_execute(ami_issue(u,'wxp',p,exp,w))#>>'{receipt,after,level}'='30';
 insert into ami_policy(kind,label,changes,enabled,from_step) values('WEAPON_ASCENSION','wasc','{"005":-1}',true,0) returning policy_id into p;
 assert astral_material_execute(ami_issue(u,'wasc',p,exp,w))#>>'{receipt,after,stage}'='1';
 update ami_policy set from_step=1 where policy_id=p;
 perform check_fail(ami_issue(u,'early',p,exp,w),'AMI_ASCENSION_GATE');
 update ami_weapon set level=40;
 assert astral_material_execute(ami_issue(u,'wasc2',p,exp,w))#>>'{receipt,after,stage}'='2';
 update ami_weapon set level=50;
 update ami_policy set from_step=2 where policy_id=p;
 perform check_fail(ami_issue(u,'max',p,exp,w),'AMI_ASCENSION_GATE');
 update auth.sessions set not_after=now()-interval '1 day' where user_id=u;
 perform check_fail(a,'INVENTORY_FORBIDDEN');
 update auth.sessions set not_after=null where user_id=u;
 insert into ami_policy(kind,label,changes,enabled) values('MAIL_CLAIM','concurrent','{"003":1}',true) returning policy_id into p;
 perform ami_issue(u,'concurrent',p,exp);
end$$;
set role authenticated;
select jsonb_array_length(public.astral_material_actions()->'history') as history_count;
reset role;
-- Same starting skill, two different valid source IDs. Exactly one may advance.
select test_session('1');
do $$
declare u uuid:=md5('1')::uuid; p uuid; a uuid; b uuid; t text:='CHR-000001'; expiry timestamptz:=now()+interval '1 hour';
begin
 select policy_id into strict p from ami_policy where kind='SKILL_UPGRADE';
 a:=ami_issue(u,'race-a',p,expiry,t,1);
 b:=ami_issue(u,'race-b',p,expiry,t,1);
 delete from auth.sessions where user_id=u;
 perform check_fail(a,'INVENTORY_FORBIDDEN');
 insert into auth.sessions values(md5(u::text)::uuid,u,expiry);
 update astral_online.accounts set status='suspended' where user_id=u;
 perform check_fail(a,'INVENTORY_FORBIDDEN');
 update astral_online.accounts set status='active' where user_id=u;
 update astral_online.characters set status='retired';
 perform check_fail(a,'AMI_NOT_OWNED');
 update astral_online.characters set status='published';
 assert (select amount from material_balance where material_id='004')=4;
end$$;
create function public.try_growth(key text) returns text language plpgsql as $$
begin
 perform public.test_session('1');
 perform public.astral_material_execute(action_id) from astral_game_private.ami_action where source_id=key;
 return 'advanced';
exception when others then
 if sqlerrm='AMI_STALE_PROGRESS' then return 'stale';end if;raise;
end$$;

-- An exception after the debit must roll back both the debit and its ledger entries.
create function public.ami_fail_progress() returns trigger language plpgsql as $$
begin raise exception 'TEST_AFTER_DEBIT';end$$;
create trigger error_after_debit before update on ami_character for each row execute function public.ami_fail_progress();
select check_fail(action_id,'TEST_AFTER_DEBIT') from ami_action where source_id='race-a';
drop trigger error_after_debit on ami_character;
do $$begin
 assert (select amount from material_balance where material_id='004')=4;
 assert not exists(select 1 from material_transaction join ami_action on transaction_id=action_id where source_id='race-a');
 assert (select skills[1] from ami_character)=1;
end$$;
