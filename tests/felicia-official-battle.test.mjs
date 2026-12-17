import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {service,digest,engineDigest} from '../backend/astral-online/felicia/mechanics/match.mjs';
import {handler} from '../backend/astral-online/felicia/edge/handler.mjs';
const require=createRequire(import.meta.url);
const {PGlite}=require('@electric-sql/pglite');
const fel='CHR-900002',slay='CHR-900001';
const profile=JSON.parse(read('tests/fixtures/felicia-r1-mechanics.json'));
const A={uuid:'21cf8849-fc7e-4c15-a2ef-cc3a1f9c20f4',token:'Bearer tester-a'};
const B={uuid:'30fb1d50-6576-42b6-986a-e2470c7813ac',token:'Bearer tester-b'};
const base={hp:677,mp:726,attack:720,speed:126,defense:36};
const configs={[fel]:{extension:profile},[slay]:{growth:{levels:[{level:1,bare:{base}}]},skills:[{effects:[{type:'damage',percent:100}]}]}};
const stage={id:'01-01',title:'星桥演练',enemies:[{name:'训练魔物'}]};
const unit={hp:6800,mp:100,attack:1,defense:15,speed:70};
const party=[{id:fel,name:'菲莉娅',mechanism:'soul-link-v1',revision:1},{id:slay,name:'斯蕾缇娅',revision:1}];
function client(){
 const document={createElement(tag){
  return {tag,children:[],ownerDocument:document,append(node){this.children.push(node);node.parent=this},replaceChildren(...n){this.children=n;n.forEach(x=>x.parent=this)},remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this)},setAttribute(){}};
 }};
 const game=vm.createContext({document,crypto:webcrypto,structuredClone});
 game.window=game;
 for(const f of ['astral-portrait-elements.js','astral-portrait-synergy.js','astral-portrait-combat.js'])
  vm.runInContext(read(f,'utf8'),game);
 const original=game.AstralPortraitCombat;
 for(const f of ['astral-felicia-mechanisms.js','android-hunt-team.js','android-felicia-battle.js'])
  vm.runInContext(read(f,'utf8'),game);
 assert.equal(game.AstralPortraitCombat,original);
 return game;
}
const tick=()=>new Promise(resolve=>setTimeout(resolve,10));
async function reached(fn){for(let i=0;i<120;i++){if(fn())return;await tick()}assert.ok(fn(),'client did not finish the expected transition')}
test('released Felicia enters the real battle page and settles only through Edge/SQL',async()=>{
 const db=new PGlite();
 try{
 assert.equal(engineDigest,'024678bf0a54f5dcf4b9e630276e34a62fab6c249c504f82a5bc17c77b898b09');
 await db.exec(`create schema astral_online;
 create schema astral_game_private;create schema astral_release_private;create schema astral_testing_private;create schema auth;
 create role anon;create role authenticated;create role service_role;
 create table auth.users(id uuid,email_confirmed_at timestamptz,is_anonymous boolean);
 create table auth.sessions(id uuid,user_id uuid,not_after timestamptz);
 create function auth.uid() returns uuid language sql as $$select null::uuid$$;
 create function auth.jwt() returns jsonb language sql as $$select '{}'::jsonb$$;
 create table astral_testing_private.members(user_id uuid);
 create table astral_online.accounts(user_id uuid,status text);
 create table astral_online.player_characters(user_id uuid,character_id text,level int,breakthrough int);
 create table astral_online.characters(character_id text,current_revision int,status text,published_at timestamptz);
 create table astral_online.character_versions(character_id text,revision int,battle_config jsonb,element text);
 create table astral_game_private.character_talent_unlock(user_id uuid,character_id text,slot int);
 create table astral_release_private.issuance(character_id text,revision int,envelope_sha256 text);`);
 await db.exec(read('backend/astral-online/felicia/mechanics/staging.sql','utf8'));
 await db.query("insert into astral_online.accounts values($1,'active'),($2,'active')",[A.uuid,B.uuid]);
 const catalog={};
 for(const id of [fel,slay]){
  catalog[id]={envelope:(id===fel?'a':'b').repeat(64),digest:digest([1,configs[id]])};
  await db.query('insert into astral_online.character_versions values($1,1,$2,$3)',[id,JSON.stringify(configs[id]),id===fel?'暗':'空数']);
  await db.query("insert into astral_online.characters values($1,1,'published',now())",[id]);
  await db.query('insert into astral_online.player_characters values($1,$2,1,0)',[A.uuid,id]);
 }
 const auth=async token=>token===A.token?{id:A.uuid,tester:true}:token===B.token?{id:B.uuid,tester:true}:token==='Bearer no-stage'?{id:A.uuid,tester:false}:null;
 const api=service(fn=>db.transaction(fn),{'01-01':{enabled:true,engine:engineDigest,catalog,enemies:[unit,unit]}});
 const http=handler({api,authorize:auth});
 const call=async (token,data)=>http(new Request('http://test.local',{method:'POST',headers:{origin:'https://appassets.androidplatform.net',Authorization:token,'Content-Type':'application/json'},body:JSON.stringify(data)}));
 const json=async (token,action,payload)=>{const r=await call(token,{...payload,action});const v=await r.json();if(!r.ok)throw Object.assign(Error(v.code),v);return v};
 assert.equal((await call('Bearer expired',{action:'available'})).status,401);
 assert.deepEqual(await json('Bearer no-stage','available'),{available:false});
 assert.deepEqual(await json(A.token,'available'),{available:false});
 for(const id of [fel,slay])await db.query('insert into astral_release_private.issuance values($1,1,$2)',[id,catalog[id].envelope]);
 assert.deepEqual(await json(A.token,'available'),{available:true});
 assert.deepEqual(await json(B.token,'available'),{available:false});
 await assert.rejects(json(B.token,'start',{ids:[fel]}));
 await assert.rejects(json(A.token,'start',{ids:[fel,fel]}));
 await assert.rejects(json(A.token,'start',{ids:[fel],level:90}));
 await assert.rejects(json(A.token,'start',{ids:[slay,fel]}));
 const c=client(),root=c.document.createElement('main'),all=(node)=>[node,...node.children.flatMap(all)];
 const get=label=>all(root).find(x=>x.textContent===label&&x.onclick&&!x.disabled);
 const click=label=>{const node=get(label);assert.ok(node,label+' is enabled');node.onclick()};
 assert.ok(c.AstralHuntTeam.formationIssue([party[1],party[0]],stage));
 assert.equal(c.AstralHuntTeam.formationIssue(party,stage),'');
 let submission,firstFinish=true;
 const dispose=c.AstralSoulBattle.mount(root,{stage,party,leave:()=>{},request:async(action,payload)=>{
  if(action==='finish'){
   submission=structuredClone(payload);
   if(firstFinish){firstFinish=false;throw Error('temporary network outage')}
  }
  return json(A.token,action,payload);
 }});
 await reached(()=>get(profile.skills[0].name));
 click(profile.skills[0].name);click('训练魔物');
 assert.ok(all(root).some(x=>x.textContent?.includes('灵魂印记')));
 click(profile.skills[1].name);click('训练魔物');
 assert.ok(all(root).some(x=>x.textContent?.includes('伤害转移')));
 click(profile.skills[2].name);click('斯蕾缇娅');
 assert.ok(all(root).some(x=>x.textContent?.includes('生命共享')));
 click(profile.skills[3].name);
 for(let i=0;i<45&&!get('重试提交战斗');i++){
  if(get(profile.skills[0].name)){
   click(profile.skills[0].name);click(get('训练目标 2')?'训练目标 2':'训练魔物');
  }
  await tick();
 }
 await reached(()=>get('重试提交战斗'));
 click('重试提交战斗');
 await reached(()=>all(root).some(x=>x.textContent?.includes('服务端已确认')));
 const receipt=await json(A.token,'finish',submission);
 assert.equal(receipt.credited,false);
 assert.equal(receipt.pending,false);
 assert.deepEqual(await json(A.token,'finish',submission),receipt);
 await assert.rejects(json(B.token,'finish',submission));
 await assert.rejects(json(A.token,'finish',{...submission,reward:500}));
 await assert.rejects(json(A.token,'finish',{...submission,commands:[]}));
 const solo=await json(A.token,'start',{ids:[fel]});
 const soloGame=c.AstralFormation.play(solo);
 assert.ok(!soloGame.choices().some(x=>x.slot===2));
 while(!soloGame.view().outcome)soloGame.act(soloGame.choices()[0]);
 await db.query('insert into astral_game_private.character_talent_unlock values($1,$2,1)',[A.uuid,fel]);
 await assert.rejects(json(A.token,'finish',soloGame.request()),{code:'FELICIA_MATCH_CHANGED'});
 await db.exec("update astral_online.characters set status='retired' where character_id='CHR-900002'");
 assert.deepEqual(await json(A.token,'available'),{available:false});
 const count=await db.query('select count(*) as n from astral_match_private.claims');
 assert.equal(Number(count.rows[0].n),0);
 dispose();
 assert.equal(root.children.length,0);
 }finally{await db.close()}
});
