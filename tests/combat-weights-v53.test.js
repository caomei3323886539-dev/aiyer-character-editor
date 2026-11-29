const assert=require('node:assert/strict');
const w=require('../combat-weights-v53.js'),e=require('../combat-cycle-v5.js');
const weights={hp:90,mp:125,attack:135,defense:65,speed:85};
const ev=e.evaluate({manaMax:100,manaRegen:0,hpMax:1200,skills:[{cost:50,cooldown:1,damage:100,hpCost:5}]});
const f=w.factors(ev,{hpMax:1200,incomingPerTurn:100,defenseBenefit:1,attackBenefit:1,speedBenefit:1});
assert.equal(f.complete,true);assert.ok(f.factors.mp>1);assert.ok(f.factors.hp>1);assert.ok(f.factors.defense>1);
assert.ok(f.factors.attack>1);assert.ok(f.factors.speed>1);
assert.equal(w.factors(ev,{}).complete,false);
assert.equal(w.factors(null,{}).complete,false);
const a=w.allocate(weights,f.factors,{speed:true},{speed:85});
assert.equal(a.values.speed,85);assert.ok(Math.abs(a.actualBudget-500)<0.1);
assert.ok(Object.values(a.values).every(Number.isInteger));
assert.ok(w.allocate(weights,f.factors,{hp:true},{hp:100000}).errors.length);
for(let i=0;i<100;i++){const x=w.allocate({hp:45+i,mp:200-i,attack:200,defense:45,speed:100},f.factors);assert.ok(Math.abs(x.actualBudget-500)<0.1);assert.ok(Object.values(x.weights).every(v=>v>=45-1e-9&&v<=200+1e-9));}
console.log('V5.3 assertions passed');
