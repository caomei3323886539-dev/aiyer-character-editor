import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import C from '../astral-portrait-combat.js';
import T from '../astral-portrait-team.js';
import S from '../astral-portrait-skills.js';
import O from '../astral-official-catalog.js';
import {replayBountyState} from '../backend/astral-online/bounty-replay.mjs';
import {makeHandler as makeAccount} from '../backend/astral-online/edge/edge-handler.mjs';
import {catalogForBattleProtocol,R2_PROTOCOL} from '../backend/astral-online/slaytia-release-compat.mjs';
import Account from '../astral-account-client.js';
import {createBountyHandler} from '../backend/astral-online/bounty-edge.mjs';
const id='CHR-900001', kit='slaytia-r2/1';
const base={hp:20000,mp:1000,attack:100,defense:0,speed:100};
const foe={...base,hp:20000,attack:1,speed:1};
const make=(rev=2,unlocked=[],options={})=>S.compile({
 id,revision:rev,slaytiaRules:rev===2?kit:undefined,
 combat:{talents:O.slaytiaTalents.map((v,i)=>({...v,active:unlocked.includes(i+1)}))}
},{base,advanced:options});
const last=s=>s.log.at(-1);
const marker=(s,key='ally')=>s.enemy.slaytiaRifts?.[key];
const p=(config=make())=>C.create(base,foe,config);
const basicNames=O.slaytiaSkills.map(s=>({name:s.name}));
const row={character_id:id,revision:2,schema_version:1,display_name:'斯蕾缇娅',element:'空数',role:'输出',
 profile:{race:'天翼族'},battle_config:{skills:basicNames},asset_manifest:['portrait','battle-portrait','avatar'].map(kind=>({
 kind,path:'assets/character/official/'+id+'/r2/'+kind+'.png',
 sha256:O.slaytiaR2Art[kind],bytes:100
 }))};
test('R2 accepts the same published identity and assets; R1 retains its exact numbers',()=>{
 assert.equal(O.validateSlaytiaRelease(O.readRows([row])[0]),true);
 assert.equal(O.validateSlaytiaRelease(O.readRows([{...row,revision:2,display_name:'错名'}])[0]),false);
 assert.deepEqual(O.slaytiaSkills.map(x=>x.percent),[100,325,180,1021]);
 assert.deepEqual(O.slaytiaR2Skills.map(x=>x.percent),[120,375,180,1021]);
 const old=S.compile({id,revision:1},{base});
 assert.equal(last(C.step(p(old),0)).damage,100);
 assert.equal(last(C.step(p(old),1)).damage,325);
 assert.equal(marker(C.step(p(old),1)),undefined);
});
test('six-action loop, 5-stack cap, capped basic bonus, and accurate total MP use',()=>{
 let s=p();const start=s.ally.mp;
 const out=[];
 for(const i of [1,0,0,1,2,3]){s=C.step(s,i);out.push([last(s).hits,marker(s)?.stacks??0]);}
 assert.deepEqual(out,[[5,2],[1,3],[1,4],[6,5],[1,5],[3,0]]);
 assert.equal(start-s.ally.mp,750);
 assert.equal(s.ally.slaytiaResonance,0);
 assert.equal(last(s).damage,Math.round(1021*1.18*1.15*1.1)+Math.round(200*1.18*1.15*1.1)+Math.round(100*1.18*1.15*1.1));
 let max=p();max.enemy.slaytiaRifts={ally:{stacks:5,remaining:1}};
 max.ally.mp=900;
 max=C.step(max,0);assert.equal(last(max).damage,173);assert.equal(max.ally.mp,950);
 assert.deepEqual(marker(max),{stacks:5,remaining:3});
});
test('mark duration counts only the target’s actions; teammates have no benefit',()=>{
 const s=p();s.enemy.slaytiaRifts={other:{stacks:5,remaining:3}};
 const hit=C.step(s,0);
 assert.equal(last(hit).damage,120);assert.equal(marker(hit,'other').remaining,3);
 let tick={...hit,ally:{...hit.ally,next:1e5}};
 for(const remaining of [2,1,0]){tick=C.step(tick);assert.equal(marker(tick,'other')?.remaining??0,remaining);}
 assert.equal(marker(hit,'other').remaining,3,'input state was not mutated');
});
test('resonance affects second displacement, survives wait and never stacks',()=>{
 let s=C.step(p(),2);
 const first=last(s).damage;assert.equal(first,180);
 s=C.step(s,-1);assert.equal(s.ally.slaytiaResonance,18);
 s=C.step(s,2);assert.equal(last(s).damage,Math.round(180*1.18*1.03*1.1));
 assert.equal(s.ally.slaytiaResonance,18);
 s=C.step(s,0);assert.equal(s.ally.slaytiaResonance,0);
});
test('talents preserve original conditions, and ultimate clears marks after all segments',()=>{
 const s=p(make(2,[1,2,3,4],{energyEfficiency:120}));
 const main=C.step(s,1);assert.equal(last(main).cost,128);assert.equal(last(main).manaGain,12);
 const move=C.step(s,2);assert.equal(move.ally.slaytiaResonance,25);
 const marked=p(make(2,[4]));marked.enemy.slaytiaRifts={ally:{stacks:5,remaining:3}};
 const fin=C.step(marked,3);assert.equal(marker(fin),undefined);
 assert.equal(last(fin).damage,[1021,200,100].reduce((a,n)=>a+Math.round(n*1.2*1.15),0));
 assert.equal(C.available({...fin,ally:{...fin.ally,mp:1000}},3),false);
});
test('lack of mana changes nothing, and a lethal first strike does not apply marks or continue',()=>{
 const s=p();s.ally.mp=0;
 assert.throws(()=>C.step(s,1),/魔力不足/);assert.equal(s.turn,0);
 const first=p();first.enemy.hp=30;
 const dead=C.step(first,1);assert.equal(last(dead).hits,1);assert.equal(dead.enemy.hp,0);assert.equal(marker(dead),undefined);
});
test('server replay pins old and new configs, mark state and source identity separately',()=>{
 for(const rev of [1,2]){
  const snapshot={seed:301,allies:[{name:'斯蕾缇娅',base,revision:rev,config:make(rev)}],enemies:[{name:'目标',base:foe}]};
  const steps=[{slot:1,target:'enemy0'},{slot:0,target:'enemy0'}];
  const life=T.step(T.step(T.create(snapshot.allies,snapshot.enemies,{seed:301}),1),0);
  const replay=replayBountyState(JSON.parse(JSON.stringify(snapshot)),steps);
  assert.deepEqual(replay,life);
  assert.deepEqual(replay.enemy.slaytiaRifts?.ally0,rev===2?{stacks:3,remaining:3}:undefined);
 }
});
test('bounty and hunt use the same R2 account stats, and bounty resume keeps its original snapshot',async()=>{
 const uid='00000000-0000-4000-8000-000000000001';
 let saved, growthReads=0, bondReads=0, challenges=0, commands=[], denyBond=false, weapon=null;
 const growth={characterId:id,user_id:uid,level:21,talents:[1,3]};
 const bond={character_id:id,user_id:uid,level:3,hp:240,attack:72};
 const rpcName=u=>u.split('/').at(-1);
 const fetcher=async(u,init)=>{
  const args=init.body?JSON.parse(init.body):{};
  const name=rpcName(u);
  if(name==='user')return Response.json({id:uid});
  if(name==='astral_bounty'){if(args.p_action==='challenge')challenges++;return Response.json({enabled:true});}
  if(name==='world-catalog')return Response.json({characters:catalogForBattleProtocol([row],u.includes('/v2/')?R2_PROTOCOL:null)});
  if(name==='astral_collection')return Response.json([{character_id:id,level:20}]);
  if(name==='astral_character_growth'){growthReads++;return Response.json(growth);}
  if(name==='astral_bond'){
   bondReads++;
   return denyBond?Response.json({message:'BOND_NOT_OWNED'},{status:403}):Response.json(bond);
  }
  if(name==='astral_weapon_growth')return weapon?
   Response.json({schemaVersion:1,user_id:uid,enabled:true,eligible:true,weapon,inmana:'0',materials:{}}):
   Response.json({code:'PGRST202'},{status:404});
  if(name==='astral_bounty_battle_state'){
   if(args.p_action==='init')saved=args.p_snapshot;
   if(args.p_action==='advance'&&args.p_command)commands=[...commands,args.p_command];
   return Response.json({snapshot:saved,commands,tier:1});
  }
  throw Error(u);
 };
 const handler=createBountyHandler({url:'https://test.invalid',anonKey:'anon',serviceKey:'test-server',fetcher,
  random:{getRandomValues:()=>[1]}});
 const req=async(action,opts={},expectedStatus=200)=>{
  const r=await handler(new Request('https://test.invalid',{method:'POST',headers:{authorization:'Bearer test-token'},
   body:JSON.stringify({action,requestId:uid,...opts})}));
  const output=await r.json();assert.equal(r.status,expectedStatus,JSON.stringify(output));return output;
 };
 const start=await req('start',{tier:1,direction:'character_exp',protocol:R2_PROTOCOL});
 const rosterContext={location:{},addEventListener:(name,listener)=>rosterContext.accountChanged=listener,
  AstralOfficialCatalog:{...O,verifiedPortrait:async()=>{throw Error('no art fixture')}},
  AstralAccountClient:{create:()=>({worldCatalog:async()=>[row]})},
  AstralAccountUI:{state:()=>({account:{user_id:uid}}),characterGrowth:async()=>growth,bond:async()=>bond,
   readCatalogOwnership:async()=>({state:'ready',rows:[{character_id:id,level:20}]})}};
 rosterContext.window=rosterContext;
 vm.runInNewContext(readFileSync(new URL('../android-player-roster.js',import.meta.url),'utf8'),rosterContext);
 const rosterApi=rosterContext.AstralPlayerRoster;
 const {roster:[character]}=await rosterApi.load();
 assert.equal(character.level,21,'growth read is newer than the collection listing');
 const snapshot=rosterApi.battleSnapshot(character);
 assert.deepEqual(snapshot.base,{...O.slaytiaStats(21),hp:2277,attack:1392});
 assert.deepEqual(saved.allies[0].base,snapshot.base);
 assert.deepEqual(saved.allies[0].config,S.compile(character,snapshot));
 assert.equal(saved.allies[0].elemental.critRate,25);
 assert.equal(start.allies[0].maxHp,2277);
 rosterContext.accountChanged();
 assert.equal(rosterApi.canBattle(character),false);
 assert.equal(rosterApi.battleSnapshot(character),null);
 growth.level=22;
 bond.level=4;bond.hp=360;bond.attack=108;
 assert.equal(saved.allies[0].revision,2);
 assert.equal(saved.allies[0].config.skills[2].slaytiaR2.resonance,25);
 const out=await req('turn',{index:0,slot:0,target:'enemy0'});
 assert.equal(out.index,1);
 const resumed=await req('resume');
 assert.equal(resumed.index,1);
 assert.equal(resumed.allies[0].maxHp,2277);
 assert.equal(growthReads,1);
 assert.equal(bondReads,1);
 commands=[];
 await req('start',{tier:1,direction:'character_exp'});
 assert.equal(saved.allies[0].revision,1);
 assert.equal(growthReads,1,'legacy start does not read R2 talents');
 await req('turn',{index:0,slot:0,target:'enemy0',protocol:R2_PROTOCOL});
 assert.equal(saved.allies[0].revision,1,'subsequent player updates must not alter an existing battle');
 assert.equal((await req('resume')).index,1);
 denyBond=true;
 assert.deepEqual(await req('start',{tier:1,direction:'character_exp',protocol:R2_PROTOCOL},400),
  {code:'BOUNTY_ROSTER_UNAVAILABLE'});
 assert.equal(challenges,2,'unconfirmed bond does not consume stamina');
 denyBond=false;commands=[];
 weapon={id:'W0001',revision:1,stars:5,level:50,stage:2,xp:0,serial:9,equipped:true};
 await req('start',{tier:1,direction:'character_exp',protocol:R2_PROTOCOL});
 assert.equal(saved.allies[0].base.attack,O.slaytiaStats(22).attack+108+720);
 assert.equal(saved.allies[0].elemental.elements['空数'].neutralResistance,15);
 assert.equal(saved.allies[0].config.skills[3].slaytiaR2.weaponUltimate.ignore,15);
 weapon=null;
 await req('resume');
 assert.equal(saved.allies[0].config.skills[3].slaytiaR2.weaponUltimate.damage,30);
});

test('public compatibility routes retain original R1 art after activation and never publish a hidden role',async()=>{
 const other={character_id:'CHR-900002',revision:1};
 let active=[row,other];
 const account=makeAccount({url:'https://qa.invalid',publicKey:'public',serviceKey:'private',
  fetcher:async()=>Response.json(active)});
 const catalog=async v=>(await (await account(new Request('https://qa.invalid/astral-account/'+v+'/world-catalog'))).json()).characters;
 const legacy=await catalog('v1'),modern=await catalog('v2');
 assert.deepEqual(legacy.map(r=>r.revision),[1,1]);
 assert.deepEqual(modern.map(r=>r.revision),[2,1]);
 assert.ok(O.validateSlaytiaRelease(O.readRows([legacy[0]])[0]));
 assert.ok(legacy[0].asset_manifest.every(a=>a.path.includes('/r1/')&&a.sha256===O.slaytiaR2Art[a.kind]));
 for(const asset of modern[0].asset_manifest)assert.ok(O.assetLocation(asset.path,{hostname:'appassets.androidplatform.net'}).endsWith('resource-updates/295/2/'+asset.path));
 active=[other];
 assert.deepEqual(await catalog('v1'),[other]);assert.deepEqual(await catalog('v2'),[other]);
 const knownR1=legacy[0];active=[knownR1,other];
 assert.deepEqual(await catalog('v1'),active);assert.deepEqual(await catalog('v2'),active);
});

test('installed protocol starts at 296, and can be read after the account singleton loads',async()=>{
 for(const build of [294,295,296,297,undefined]){
  const paths=[];
  const sdk=Account.create({buildCode:build,fetcher:async url=>{paths.push(new URL(url).pathname);return Response.json({schema:1,characters:[]});}});
  const before=globalThis.AstralBuildCode;
  if(build===undefined)globalThis.AstralBuildCode=296;
  try{await sdk.worldCatalog();assert.deepEqual(paths,['/functions/v1/astral-account/v'+(build>=296||build===undefined?2:1)+'/world-catalog']);}
  finally{if(before===undefined)delete globalThis.AstralBuildCode;else globalThis.AstralBuildCode=before}
 }
});
