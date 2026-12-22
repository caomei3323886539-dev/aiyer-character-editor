const {test}=require('node:test');
const a=require('node:assert/strict');
const W=require('../astral-weapon-growth.js');
const C=require('../astral-portrait-combat.js');
const S=require('../astral-portrait-skills.js');
const X=require('../astral-portrait-elements.js');
test('V1.0 totals, stats, multi-level preview, and phase overflow',()=>{
 a.equal(W.untilMax(1,5),304500);a.equal(W.untilMax(1,4),243600);
 a.deepEqual(W.stats(1),{attack:132,elementDamage:6.6,critRate:2.2,critDamage:4.4});
 a.deepEqual(W.stats(50),{attack:720,elementDamage:36,critRate:12,critDamage:24});
 a.deepEqual(W.preview({level:29,stage:0,stars:5,xp:5600},{'006':2,'007':1}),
  {level:30,stage:0,cap:30,xp:600,effective:700,inmana:700,wasted:0});
 a.deepEqual(W.preview({level:49,stage:2,stars:5,xp:19980},{'006':1}),
  {level:50,stage:2,cap:50,xp:0,effective:20,inmana:20,wasted:80});
 a.throws(()=>W.preview({level:30,stage:0,stars:5,xp:0},{'006':1}),/上限/);
});
test('R2 weapon adds separate ultimate bonus, without modifying the original snapshot',()=>{
 const character={id:W.weapon.owner,revision:2,element:'空数',slaytiaRules:'slaytia-r2/1',combat:{}};
 const target={hp:1e6,mp:100,attack:1,defense:0,speed:1};
 const snapshot={base:{...target,attack:100,speed:100},advanced:{critRate:25,critDamage:180,
  elementDamage:15,elementResistance:15,energyEfficiency:120,neutralResistance:0}};
 const armed=W.applyBattle(character,snapshot,{id:W.weapon.id,revision:1,level:50,equipped:true});
 a.equal(snapshot.base.attack,100);
 a.equal(armed.base.attack,820);
 a.equal(armed.advanced.elementDamage,69);
 a.equal(armed.advanced.energyEfficiency,140);
 a.equal(armed.advanced.critRate,37);
 a.equal(armed.advanced.critDamage,204);
 const enemy=X.encounter('暗',[['空数',50]]);
 const battle=snap=>C.create(snap.base,target,S.compile(character,snap),{ally:X.archive(character,snap),enemy,seed:123456});
 a.equal(C.step(battle(snapshot),3).log[0].elemental.effectiveResistance,50);
 a.equal(C.step(battle(armed),0).log[0].elemental.effectiveResistance,42.5);
 const hit=C.step(battle(armed),3).log[0];
 a.equal(hit.elemental.effectiveResistance,35);
 a.equal(hit.damage,Math.round(820*10.21*1.3*1.69*.65*hit.elemental.critMultiplier));
 a.equal(W.applyBattle({...character,id:'CHR-900002'},snapshot,{id:W.weapon.id,revision:1,level:50,equipped:true}),snapshot);
});
