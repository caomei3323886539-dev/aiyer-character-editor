const test=require('node:test'),assert=require('node:assert/strict');
const R=require('../astral-official-training.js'),T=require('../astral-portrait-team.js');
const fixture=require('./official-training-fixture.cjs');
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
