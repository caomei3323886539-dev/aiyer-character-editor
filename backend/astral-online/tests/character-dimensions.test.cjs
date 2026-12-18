const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const a = require('node:assert/strict');
const { PGlite } = require('@electric-sql/pglite');
const sql = name => readFileSync('backend/astral-online/'+name, 'utf8');
const owner='00000000-0000-4000-8000-000000000001';
const other='00000000-0000-4000-8000-000000000002';
const role='CHR-900001';
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const qualityPercent=[40,55,70,85,100];
function expectedAffixValue({max,unit},quality){
 a.ok(Number.isInteger(quality)&&quality>=0&&quality<qualityPercent.length);
 if(unit==='级')return 1;
 // The reference maxima have at most two decimal places. Use integer hundredths
 // so decimal midpoints in PostgreSQL numeric do not round down in JS.
 const numerator=Math.round(max*100)*qualityPercent[quality];
 const divisor=unit==='%'?1000:10000;
 const rounded=Math.floor((numerator+divisor/2)/divisor);
 return unit==='%'?rounded/10:Math.max(1,rounded);
}
test('affix oracle rounds exact decimal midpoints up',()=>{
 a.equal(expectedAffixValue({max:85,unit:''},2),60);
 a.equal(expectedAffixValue({max:7.5,unit:'%'},2),5.3);
 a.equal(expectedAffixValue({max:1,unit:'级'},0),1);
});
test('account progression, read permission, policies, atomic costs, and retries',async()=>{
 const db=new PGlite();
 await db.exec(`create role authenticated;create role anon;create role service_role;
  create schema auth;create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$
   select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
  grant usage on schema auth to authenticated;`);
 await db.exec(sql('schema.sql'));
 await db.exec(sql('wallet.sql'));
 await db.exec(`create schema astral_game_private; create schema astral_inventory_gate;
  create function astral_inventory_gate.read_materials() returns jsonb language plpgsql as $$
  begin if auth.uid() is null then raise exception 'NO_SESSION';end if;return '{}'::jsonb;end $$;
  create table astral_game_private.ami_character (user_id uuid, character_id text,xp bigint,magic_rank integer,skills integer[],primary key(user_id,character_id));
  create table astral_game_private.character_talent_unlock (user_id uuid,character_id text,slot smallint,unlock_event uuid unique,primary key(user_id,character_id,slot));
  create table astral_game_private.material_balance (user_id uuid, material_id text, amount bigint,updated_at timestamptz default now(),primary key(user_id,material_id));
  create table astral_game_private.material_transaction (transaction_id uuid primary key,user_id uuid,reason text,changes jsonb,result jsonb);
  create table astral_game_private.material_ledger (
   transaction_id uuid,user_id uuid,material_id text,reason text constraint material_ledger_reason_check check(reason in ('SKILL_UPGRADE')),
   before_amount bigint,after_amount bigint,primary key(transaction_id,material_id));
  insert into auth.users values ('${owner}'),('${other}');
  insert into astral_online.accounts(user_id,nickname) values ('${owner}','Tester'),('${other}','Other');
  insert into astral_online.characters(character_id) values ('${role}');
  insert into astral_online.character_versions(character_id,revision,schema_version,display_name,element,role,profile,battle_config,asset_manifest)
    values ('${role}',1,1,'Tester','空数','输出','{}','{}','[]');
  update astral_online.characters set status='published',current_revision=1,published_at=now()-interval '1 second';
  insert into astral_online.player_characters(user_id,character_id,acquired_via,level,breakthrough) values ('${owner}','${role}','gift',20,2);
  select astral_wallet_private.post_entry('${owner}','inmana',90,'fixture:wallet:1','award');
  insert into astral_game_private.material_balance(user_id,material_id,amount) values ('${owner}','004',3),('${owner}','020',31);`);
 await db.exec(sql('character-growth-v1.sql'));
 await db.exec(sql('character-dimensions.sql'));
 const as=async(role,uid)=>db.exec(`set role ${role};set request.jwt.claim.sub='${uid}'`);
 let rpc='astral_character_dimensions';
 const call=async(action='read',n=null,slot=null,index=null,rev=null)=>(await db.query(
  `select public.${rpc}($1,$2,$3::uuid,$4::smallint,$5::smallint,$6) as state`,
  [role,action,n,slot,index,rev])).rows[0].state;
 await as('anon','');
 await a.rejects(call(),/permission denied/);
 await as('authenticated',other);
 await a.rejects(call(),/GROWTH_NOT_OWNED/);
 await as('authenticated',owner);
 await a.rejects(db.query('select * from astral_dimensions_private.magic_gear'),/permission denied/);
 const base=await call();a.deepEqual(base.gear,{});a.deepEqual(base.skillPrices,[null,null,null,null]);
 a.deepEqual(base.growth.skills,[1,1,1,1]);a.equal(base.hourglasses,31);
 await a.rejects(call('construct',id(1),1,null,0),/DIM_RULE_NOT_OPEN/);
 await db.exec('reset role');
 await db.exec(`insert into astral_dimensions_private.skill_price values ('${role}',1,1,2,30),('${role}',1,2,2,30);
  insert into astral_dimensions_private.talent_price values ('${role}',1,10);
  insert into astral_dimensions_private.heartstone_balance values ('${owner}','${role}',11);`);
 await db.exec(sql('magic-gear-launch.sql'));
 const allRules=(await db.query('select slot,effect_key,element,maximum,unit from astral_dimensions_private.affix_rule')).rows;
 const reference=require('../../../astral-equipment-generator.js').pool();
 a.equal(allRules.length,159);
 for(const slot of [1,2,3]){
  const keys=allRules.filter(r=>r.slot===slot).map(r=>[r.effect_key,r.element,+r.maximum,r.unit]);
  a.deepEqual(keys.sort(),reference.map(r=>[r.key,r.element,r.max,r.unit]).sort());
 }
 await as('authenticated',owner);
 a.deepEqual((await call()).magicPrices,{});
 await a.rejects(call('construct',id(1),1,null,0),/DIM_RULE_NOT_OPEN/);
 rpc='astral_character_dimensions_v2';
 await as('anon','');
 await a.rejects(call(),/permission denied/);
 await as('authenticated',owner);
 const skill=await call('skill',id(2),1,null,0);a.equal(skill.revision,1);
 a.equal(skill.growth.skills[0],2);a.equal(skill.growth.materials['004'],1);a.equal(skill.growth.inmana,'60');
 a.deepEqual(await call('skill',id(2),1,null,0),skill);
 await a.rejects(call('skill',id(3),1,null,1),/AMI_INSUFFICIENT_MATERIALS/);
 a.equal((await call()).growth.inmana,'60');
 const talent=await call('talent',id(4),1,null,1);a.deepEqual(talent.growth.talents,[1]);a.equal(talent.heartstones,1);
 await a.rejects(call('talent',id(5),1,null,2),/DIM_ALREADY_ACTIVATED/);
 const gear=await call('construct',id(6),1,null,2);a.equal(gear.hourglasses,21);
 a.deepEqual(gear.magicPrices,{attack:{construct:10,reforge:10},defense:{construct:10,reforge:10},speed:{construct:10,reforge:10}});
 a.deepEqual(await call('construct',id(6),1,null,2),gear);
 for(const r of gear.gear.attack.affixes){
  const conf=reference.find(x=>x.key===r.effectKey&&x.element===r.element);
  a.ok(conf);
  a.equal(r.unit,conf.unit);
  a.equal(r.value,expectedAffixValue(conf,r.quality),`${r.effectKey} ${r.element} quality ${r.quality}`);
 }
 a.equal(new Set(gear.gear.attack.affixes.map(a=>a.key)).size,3);
 await a.rejects(call('equip',id(7),1,null,2),/DIM_STALE/);
 const lock=await call('lock',id(7),1,0,3);a.deepEqual(lock.gear.attack.locks,[0]);
 await call('lock',id(8),1,1,4);
 await a.rejects(call('lock',id(9),1,2,5),/DIM_MAX_LOCKS/);
 const forged=await call('reforge',id(9),1,null,5);a.equal(forged.hourglasses,11);
 a.deepEqual(forged.gear.attack.affixes.slice(0,2),gear.gear.attack.affixes.slice(0,2));
 const equip=await call('equip',id(10),1,null,6);a.equal(equip.gear.attack.equipped,true);
 a.deepEqual((await call('reforge',id(9),1,null,5)).gear,equip.gear);
 const second=await call('construct',id(11),2,null,7);a.equal(second.hourglasses,1);
 await a.rejects(call('reforge',id(12),1,null,8),/AMI_INSUFFICIENT_MATERIALS/);
 a.deepEqual(await call(),second);
 await a.rejects(call('lock',id(10),1,0,7),/DIM_REQUEST_CONFLICT/);
 await db.exec('reset role;');
 const ledger=(await db.query('select material_id,reason,count(*)::int as n from astral_game_private.material_ledger group by 1,2 order by 1')).rows;
 a.deepEqual(ledger,[{material_id:'004',reason:'SKILL_UPGRADE',n:1},{material_id:'020',reason:'MAGIC_GEAR_SPEND',n:3}]);
 await db.close();
});
