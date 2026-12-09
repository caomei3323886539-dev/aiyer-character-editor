const test=require('node:test'),assert=require('node:assert/strict'),E=require('../astral-portrait-combat.js');
const a={hp:6000,mp:100,attack:1200,defense:300,speed:120},b={hp:7000,mp:100,attack:650,defense:250,speed:95};
test('speed and immutable snapshot',()=>{let s=E.create(a,b);assert.equal(E.actor(s),'ally');let n=E.step(s,1);assert.equal(s.ally.mp,60);assert.equal(n.ally.mp,35);assert.equal(n.ally.cool,2);assert.equal(n.ally.chain,true);assert.equal(n.enemy.hp,4600);assert.equal(a.hp,6000)});
test('cooldown and derived gate',()=>{let s=E.create(a,b);assert.equal(E.available(s,2),false);assert.throws(()=>E.step(s,2));s=E.step(s,1);while(E.actor(s)==='enemy')s=E.step(s);assert.equal(E.available(s,1),false);assert.equal(E.available(s,2),true);s=E.step(s,2);assert.equal(s.ally.chain,false)});
test('victory and defeat',()=>{for(const [aa,bb,result] of [[{...a,attack:100000},b,'win'],[{...a,hp:1},{...b,speed:999},'lose']]){let s=E.create(aa,bb);s=E.step(s);assert.equal(s.result,result);assert.equal(E.step(s),s)}});
test('invalid attributes rejected',()=>{assert.throws(()=>E.create({...a,speed:0},b));assert.throws(()=>E.create({...a,hp:'—'},b))});

test('preview is deterministic, matches action ordering, does not change state',()=>{let s=E.create(a,b);const before=JSON.stringify(s),order=E.preview(s,8);assert.equal(order[0],E.actor(s));assert.deepEqual(order,["ally","enemy","ally","enemy","ally","enemy","ally","ally"]);assert.equal(JSON.stringify(s),before);assert.deepEqual(E.preview({...s,result:'win'}),[]);assert.equal(E.preview(s,100).length,20)});
test('empty required attributes rejected',()=>{assert.throws(()=>E.create({...a,mp:''},b));assert.throws(()=>E.create({...a,defense:null},b))});
