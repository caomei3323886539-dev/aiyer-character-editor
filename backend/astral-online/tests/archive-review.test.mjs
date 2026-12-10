import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewArchive} from '../archive-review.mjs';
const archive=()=>({name:'CI fixture',race:'天翼族',element:'空数',role:'输出',privateEmail:'not-for-export@example.invalid',portrait:'data:image/png;base64,private',story:'private story',combat:{level:1,baseAttributes:Object.fromEntries(Object.entries({hp:1000,mp:100,attack:100,defense:100,speed:20}).map(([k,v])=>[k,{total:v}]))},skills:['普通攻击','主力技能','衍生技能','绝招'].map((name,i)=>({name,effect:'造成攻击力的'+(100+i*50)+'%伤害',cost:String(i*10),cooldown:'0'}))});
const meta={characterId:'CHR-000001',revision:1,publicDescription:'Reviewed public text',assets:['portrait','battle-portrait','avatar'].map(kind=>({kind,path:'assets/character/official/CHR-000001/r1/'+kind+'.png',sha256:'a'.repeat(64),bytes:100}))};
test('read-only archive maps real settlement and skill compiler, excludes private fields, review-only',async()=>{const a=archive(),before=JSON.stringify(a),r=await reviewArchive(a,meta);assert.equal(r.status,'review_only',JSON.stringify(r.blockers));assert.equal(r.package.battleConfig.base.speed,20);assert.equal(r.package.battleConfig.skills[1].effects[0].percent,150);assert.equal(r.package.profile.description,meta.publicDescription);assert.equal(r.review.advanced.elementDamage,15);assert.equal(r.package.battleConfig.engine,'APB-1.0-RC1-dynamic-v3');assert.equal(r.package.battleConfig.advanced.elements.空数.elementDamage,15);assert.equal(r.package.battleConfig.advanced.elements.火.elementResistance,0);assert.equal(Object.keys(r.package.battleConfig.advanced.elements).length,10);assert.equal(r.package.battleConfig.advanced.critRate,5);assert.equal(JSON.stringify(a),before);assert.ok(!JSON.stringify(r).includes('not-for-export'));assert.ok(!JSON.stringify(r).includes('private story'));assert.match(r.sourceDigest,/^[a-f0-9]{64}$/);assert.equal((await reviewArchive(a,meta)).packageDigest,r.packageDigest)});
test('missing, unsupported or non-level-one data fail closed',async()=>{for(const change of [a=>delete a.combat.baseAttributes.mp,a=>a.combat.level=90,a=>a.characterType='companion',a=>a.combat.talents=[{active:true}],a=>a.equipment={exclusive:{attack:200}},a=>a.skills[1].effect='未知机制',a=>a.role='召唤',a=>a.combat.baseAttributes.attack.total=1.25]){const a=archive();change(a);const r=await reviewArchive(a,meta);assert.equal(r.status,'blocked',JSON.stringify(r));assert.equal(r.package,null)}});

const confirmed={confirmed:true,skillId:'1',costReduction:.2,manaRegen:5,onCastMana:2,cooldownReduction:1,damageBonus:.1};
test('confirmed talent maps without static double count; unconfirmed raw talent is blocked',async()=>{
 const a=archive();a.combat.talents=[{name:'Test talent',active:true}];a.combat.numericDesign={cycleV54:{enabled:true,talents:{0:confirmed},manaRegen:0,raceTalentConfirmed:true,raceTalent:{...confirmed,skillId:''}}};
 const r=await reviewArchive(a,meta);assert.equal(r.status,'review_only',JSON.stringify(r.blockers));assert.deepEqual(r.package.battleConfig.dynamic.talents.map(t=>t.source),['talent-0','race']);assert.equal(r.package.battleConfig.base.attack,100);
 a.combat.numericDesign.cycleV54.talents[0].confirmed=false;assert.equal((await reviewArchive(a,meta)).status,'blocked');
});
test('explicit weapon review produces separate equipped snapshot; no default ownership',async()=>{
 const a=archive();a.combat.numericDesign={stats:Object.fromEntries(Object.entries({hp:1000,mp:100,attack:100,defense:100,speed:20}).map(([k,v])=>[k,{base:v}]))};
 a.equipment={exclusive:{name:'CI weapon',attack:50,element:'空数',elementDamage:10,inherentEffect:'使用此武器造成空数属性伤害时，伤害提高20%。',resonanceEffect:'释放主力技能后恢复最大魔力的10%。每3回合最多触发一次。'}};
 assert.equal((await reviewArchive(a,meta)).status,'blocked');const r=await reviewArchive(a,{...meta,reviewWeapon:true});assert.equal(r.status,'review_only',JSON.stringify(r.blockers));const b=r.package.battleConfig,w=b.dynamic.weapon;assert.equal(w.loadout.base.attack-b.base.attack,50);assert.equal(w.loadout.advanced.elements.空数.elementDamage-b.advanced.elements.空数.elementDamage,10);assert.equal(w.inherentBonus,20);assert.equal(w.rules.length,1);
 a.equipment.exclusive.inherentEffect='unsupported';assert.equal((await reviewArchive(a,{...meta,reviewWeapon:true})).status,'blocked');
});

import {validateProgress,minimumBreakthrough,GROWTH_ENGINE} from '../growth-profile.mjs';
import {battleInputs} from '../advanced-profile.mjs';
import {validatePackage} from '../publisher.mjs';
const growthArchive=()=>{const a=archive();a.combat.numericDesign={stats:Object.fromEntries(Object.entries({hp:1000,mp:100,attack:100,defense:100,speed:20}).map(([k,v])=>[k,{base:v}]))};return a};
test('all ninety levels, cap gates, no implicit weapon or skill scaling',async()=>{
 const a=growthArchive();a.equipment={exclusive:{name:'CI weapon',attack:50,element:'空数',elementDamage:10,inherentEffect:'使用此武器造成空数属性伤害时，伤害提高20%。'}};
 const r=await reviewArchive(a,{...meta,reviewGrowth:true,reviewWeapon:true});assert.equal(r.status,'review_only',JSON.stringify(r.blockers));const b=r.package.battleConfig;assert.equal(b.engine,GROWTH_ENGINE);assert.equal(b.growth.levels.length,90);
 for(let L=1;L<=90;L++){const breakthrough=minimumBreakthrough(L),bare=battleInputs(b,'空数',{level:L,breakthrough}),armed=battleInputs(b,'空数',{level:L,breakthrough,equipWeapon:true});assert.equal(bare.base.speed,b.base.speed+2*(L-1));assert.equal(bare.base.attack,b.base.attack+50*(L-1));assert.equal(armed.base.attack-bare.base.attack,50)}
 assert.throws(()=>battleInputs(b,'空数',{level:11,breakthrough:0}));assert.throws(()=>validateProgress(9,1));assert.deepEqual(validateProgress(10,1),{level:10,breakthrough:1});assert.throws(()=>validateProgress(91,8));
 for(const mutate of [b=>b.growth.levels.pop(),b=>b.growth.levels[0].bare.base.attack++,b=>b.growth.levels[1].bare.base.speed=1.5,b=>b.growth.levels[1].bare.skills[0].effects[0].percent++,b=>b.growth.skillLevels[0]=2]){const x=structuredClone(r.package);mutate(x.battleConfig);assert.throws(()=>validatePackage(x))}
});
test('personalized growth retains settlement decimals and speed integer; unresolved inputs blocked',async()=>{
 const a=growthArchive();a.combat.numericDesign.growth833={enabled:true,coefficients:Object.fromEntries(['hp','mp','attack','defense','speed'].map(k=>[k,1])),curves:{hp:'early',mp:'linear',attack:'late',defense:'linear',speed:'early'}};
 const r=await reviewArchive(a,{...meta,reviewGrowth:true});assert.equal(r.status,'review_only',JSON.stringify(r.blockers));const b=r.package.battleConfig;assert.equal(b.growth.levels[89].bare.base.attack,b.base.attack+4450);assert.ok(!Number.isInteger(b.growth.levels[1].bare.base.attack));assert.ok(Number.isInteger(b.growth.levels[1].bare.base.speed));
 a.combat.numericDesign.stagePercent=10;assert.equal((await reviewArchive(a,{...meta,reviewGrowth:true})).status,'blocked');delete a.combat.numericDesign.stagePercent;a.skills[0].level=2;assert.equal((await reviewArchive(a,{...meta,reviewGrowth:true})).status,'blocked');
 assert.equal((await reviewArchive(archive(),{...meta,reviewGrowth:true})).status,'blocked');
});
