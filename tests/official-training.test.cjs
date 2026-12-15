const test=require('node:test'),assert=require('node:assert/strict');
const R=require('../astral-official-training.js'),T=require('../astral-portrait-team.js');
function fixture(){
 const skills=['空之镰·裁断','空域魔枪','虚空置换','神羽天击'].map((name,i)=>({
  name,slot:['普通攻击','主力技能','衍生技能','绝招'][i],cost:[0,154,51,513][i],cooldown:[0,3,2,8][i],minAction:1,
  effects:[{type:'damage',stat:'attack',percent:[100,325,180,1021][i]}]
 }));
 skills[0].effects.push({type:'manaGain',stat:'mp',percent:4.166666666666667,target:'self'});
 skills[2].effects.push({type:'buff',stat:'attack',percent:18,duration:1,target:'self'});
 const elements=Object.fromEntries(['火','水','风','雷','冰','草','地','光','暗','空数'].map(e=>[e,{elementDamage:0,elementResistance:0,neutralResistance:0,elementPen:0}]));
 const bare={base:{hp:901,mp:1026,attack:720,defense:36,speed:126},skills,regen:0};
 const visible={character_id:'CHR-900001',revision:1,schema_version:1,display_name:'斯蕾缇娅',element:'空数',battle_config:{skills:skills.map(({name})=>({name}))},
  asset_manifest:[{kind:'portrait',path:'assets/character/official/CHR-900001/r1/portrait.png',bytes:2254395,sha256:'a6e8400eafa9c01a56d5c7c0b53935d83dad99dbe89f81fd3463952caa0f7864'}]};
 const release={...visible,battle_config:{engine:'APB-1.0-RC1-growth-v4',growth:{policy:'actual-core-3.5.4-cap-only-v1',
  levels:Array.from({length:90},(_,i)=>({level:i+1,bare}))},dynamic:{weapon:null,talents:[]},
  advanced:{critRate:0,critDamage:150,energyEfficiency:120,healingBonus:0,elements}}};
 return [[release],[visible],[{character_id:'CHR-900001',level:10,breakthrough:0}]];
}
test('official skills execute, spend real mana, cool down and keep released names',()=>{
 const [c]=R.load(...fixture()), foe={base:{hp:100000,mp:100,attack:1,defense:1,speed:1}};
 assert.match(R.portrait(c),/\/r1\/portrait.png$/);
 for(let i=0;i<4;i++){
  const x=R.inputs(c),s=T.create([{name:c.name,...x}],[foe],{seed:2});
  assert.equal(R.inputs(c).base.mp,1026);assert.equal(T.available(s,i),true);
  const n=T.step(s,i),ev=n.log[0];assert.equal(ev.skill,x.config.skills[i].name);assert.ok(ev.damage>0);
  assert.equal(n.allies[0].mp,1026-x.config.skills[i].cost);
  assert.equal(n.allies[0].cd[i],x.config.skills[i].cooldown);
 }
});
test('visibility is not ownership; imports and malformed releases fail closed',()=>{
 const args=fixture(),[c]=R.load(...args);
 assert.deepEqual(R.load(args[0],args[1],[]),[]);
 assert.deepEqual(R.load(args[0],[],args[2]),[]);
 assert.equal(R.inputs({...c}),null);assert.equal(R.portrait({...c}),'');
 args[0][0].battle_config.growth.levels[9].bare.skills[0].cost=1;
 assert.throws(()=>R.load(...args),/暂不可用/);
 const mismatch=fixture();mismatch[1][0].revision=2;
 assert.throws(()=>R.load(...mismatch),/暂不可用/);
});
