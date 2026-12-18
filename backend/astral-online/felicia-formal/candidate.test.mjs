import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {sealedFelicia} from './candidate.mjs';
const require=createRequire(import.meta.url);
const catalog=require('../../../astral-official-catalog.js');
if(!process.env.FELICIA_CANDIDATE)throw Error('Set FELICIA_CANDIDATE to approved unpacked candidate');
const a=await sealedFelicia(process.env.FELICIA_CANDIDATE);
const [row]=catalog.readRows([a.payload]);assert.equal(row.name,'菲莉娅');assert.equal(row.skills.length,4);assert.equal(row.felicia.talents.length,4);
assert.equal(catalog.readRows([{...a.payload,battle_config:{...a.payload.battle_config,engineSha256:'a'.repeat(64)}}])[0].felicia,null);
assert.equal(catalog.ownership({state:'ready',rows:[]}).levels.has(row.id),false);
assert.equal(catalog.ownership({state:'ready',rows:[{character_id:row.id,level:50}]}).levels.get(row.id),50);
assert.throws(()=>a.runtimeProfile({level:11,breakthrough:0,talents:[]}));
assert.throws(()=>a.runtimeProfile({level:50,breakthrough:4,talents:[1,1]}));
assert.throws(()=>a.runtimeProfile({level:50,breakthrough:4,talents:[0]}));
const enemies=[{hp:510000,mp:100,attack:80,defense:32,speed:70,adv:{element:'冰'}}];
const allies=[{hp:677,mp:726,attack:720,defense:36,speed:126,adv:{element:'空数'}}];
let checks=0;
for(const {level,base} of a.sheet){
 assert.deepEqual(row.felicia.stats(level),base);
 for(let m=0;m<16;m++){
  const talents=[1,2,3,4].filter(i=>m & (1<<(i-1)));
  const options={...a.runtimeProfile({level,breakthrough:Math.floor((level-1)/10),talents}),seed:937,enemies,allies};
  let s=a.core.create(a.profile,options);
  assert.equal(s.units[0].maxHp,base.hp);
  assert.equal(s.units[0].maxMp,base.mp);
  assert.equal(s.units[0].attack,base.attack);
  let seen=false;
  const commands=[];
  for(let i=0;i<26&&!s.outcome;i++){
   const choices=a.core.available(s);
   const c=(!seen&&choices.find(x=>x.slot===2&&x.target===1))||choices.find(x=>x.slot===3)||choices.find(x=>x.slot===0)||choices[0];
   assert.ok(c);
   if(c.slot===2&&c.target===1)seen=true;
   commands.push(c);
   s=a.core.step(s,c);
  }
  assert(seen);
  assert.equal(a.R.replay(a.profile,options,commands).units[0].hp,s.units[0].hp);
  checks++;
 }
}
console.log(`Passed official roster/ownership checks and ${checks} level × talent soul-engine replays.`);
