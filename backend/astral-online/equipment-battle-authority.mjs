// Actual APB equipment battle audit. No invented combat rules or production grants.
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {canonicalBytes} from './equipment-release-workbench.mjs';
import {probePng} from './equipment-png-profile.mjs';
import {applyReviewedSkillLevels} from './skill-growth-review.mjs';
const require=createRequire(import.meta.url),E=require('../../astral-equipment-studio.js'),P=require('../../astral-equipment-package.js'),V=require('../../combat-adapter-v52.js'),APB=require('../../astral-portrait-combat.js'),Y=require('../../astral-portrait-synergy.js');
const hash=x=>createHash('sha256').update(canonicalBytes(x)).digest('hex');
const fail=x=>{throw Error('Battle authority: '+x)};
function weaponRules(d,holder){
 const c={element:holder,equipment:{exclusive:{...d,equipped:true}}};
 const p=V.weaponLink(c,{enemyHpPercentByTurn:[]});
 if(p.pending.length)fail(p.pending.join('; '));
 if(d.inherentEffect.trim()&&!p.inherentBonus&&!p.rules.some(r=>r.kind==='固有能力'))fail('uncompiled inherent effect');
 if(holder===d.element&&d.resonanceEffect.trim()&&!p.rules.some(r=>r.kind==='共鸣效果'))fail('uncompiled resonance');
 if(p.inherentBonus>1000||p.rules.some(r=>!Number.isFinite(r.value)||r.value<=0||r.value>10||!Number.isInteger(r.interval)||r.interval<1||r.interval>120))fail('weapon rule outside APB bounds');
 return {element:p.element,inherentBonus:p.inherentBonus,rules:p.rules};
}
function scenario(weapon,element,rule){
 const a={hp:100000,mp:1000,attack:1000,defense:100,speed:100},b={hp:1000000,mp:100,attack:1,defense:100,speed:1};
 const config={regen:0,synergy:{weapon,talents:[],energyEfficiency:100,healingBonus:0},skills:[0,1,2,3].map(i=>({name:'probe-'+i,cost:300,cooldown:3,minAction:1,enabled:true,effects:[{type:'damage',value:1000,element},{type:'heal',value:1000}]}))};
 const start=()=>{const s=APB.create(a,b,config,{seed:17});s.ally.hp=50000;s.enemy.hp=rule?.event==='enemyLow'?300000:900000;return s};
 const idx=rule?.event==='ultimate'?3:1,run=s=>{s.ally.next=0;s.ally.mp=1000;s.ally.cd=[0,0,0,0];return APB.step(s,idx)};
 let s=run(start()),log=s.log.at(-1);
 if(!Number.isFinite(s.ally.mp)||!Number.isFinite(s.enemy.hp)||s.ally.mp<0||s.ally.mp>s.ally.maxMp)fail('combat invariant');
 const expected=rule?rule.kind+'·'+rule.effect:'固有能力·元素增伤';if(!log.triggers.includes(expected))fail('expected trigger not executed: '+expected);
 const baseline=APB.step((()=>{const x=start();x.ally.synergy.weapon={rules:[],inherentBonus:0,element:''};return x})(),idx).log.at(-1);
 if(!rule||rule.effect==='damage'){if(log.damage<=baseline.damage)fail('damage did not increase')}
 if(rule?.effect==='heal'&&log.heal<=baseline.heal)fail('heal did not increase');
 if(rule?.effect==='mana'&&log.manaGain<=baseline.manaGain)fail('mana did not increase');
 if(rule?.effect==='cooldown'&&s.ally.cd[idx]>=3)fail('cooldown did not decrease');
 if(rule?.effect==='nextMain'||rule?.effect==='nextHeal'){s.ally.next=0;s.ally.mp=1000;s.ally.cd=[0,0,0,0];s=APB.step(s,1);if(!s.log.at(-1).triggers.includes(rule.kind+'·后续强化'))fail('follow-up missing')}
 else if(rule){s=run(s);if(s.log.at(-1).triggers.includes(expected))fail('interval violation')}
 return {trigger:expected,damage:log.damage,heal:log.heal,mana:log.manaGain,baselineDamage:baseline.damage};
}
export async function auditEquipmentBattle({packageBytes,reviewedSkillMultipliers}){
 if(!Buffer.isBuffer(packageBytes)||packageBytes.length<1||packageBytes.length>P.MAX_BYTES)fail('package size');
 const pkg=JSON.parse(packageBytes.toString('utf8'));await P.verify(pkg,{probe:probePng});const p=pkg.design,d=p.data,probes=[];
 if(p.type==='weapon'){
 const w=weaponRules(d,d.element);
 if(w.inherentBonus)probes.push(scenario({...w,rules:[]},d.element,null));
 for(const r of w.rules)probes.push(scenario({...w,inherentBonus:0,rules:[r]},d.element,r));
 const other=E.ELEMENTS.find(e=>e!==d.element),off=weaponRules(d,other);if(off.rules.some(r=>r.kind==='共鸣效果'))fail('resonance active on wrong element');
 }else if(p.type==='contract'){
 const effect=Y.compile({equipment:{contract:{...d,ownerBonus2128:true}}});
 if(effect.pending.length)fail('dynamic contract ability unsupported by APB');
 for(const rule of effect.weapon.rules)probes.push(scenario({...effect.weapon,rules:[rule]},d.element,rule));
 for(let level=1;level<=90;level++){const q=structuredClone(p);q.data.level=level;const stats=E.preview(q).stats;if(Object.values(stats).some(n=>!Number.isSafeInteger(n)||n<1))fail('contract stat invalid');probes.push({level,stats})}
 }else{
 const totals=E.preview(p);if(totals.warnings.length)fail('gear settlement warnings');
 const levels=[0,1,2,3].map(i=>({total:1+d.affixes.filter(a=>a.key==='skillLevel'+i).length}));
 const config={skills:[0,1,2,3].map(i=>({name:'probe-'+i,enabled:true,minAction:1,cost:0,cooldown:0,effects:[{type:'damage',value:1000}]})),regen:0};
 const scaled=applyReviewedSkillLevels(config,levels,reviewedSkillMultipliers);if(!scaled)fail('missing reviewed skill scaling');
 for(let i=0;i<4;i++){const a={hp:10000,mp:100,attack:1000,defense:100,speed:100},b={hp:1000000,mp:100,attack:1,defense:100,speed:1};const next=APB.step(APB.create(a,b,scaled,{seed:17}),i);const base=APB.step(APB.create(a,b,config,{seed:17}),i).log.at(-1).damage,actual=next.log.at(-1).damage;
 if(!Number.isFinite(next.enemy.hp)||actual<=0||actual<base)fail('skill execution failed');
 probes.push({slot:i,level:levels[i].total,damage:actual,baselineDamage:base})}
 }
 return {policy:'astral-apb-equipment-audit-v1',equipmentId:p.id,revision:p.revision,type:p.type,packageSha256:createHash('sha256').update(packageBytes).digest('hex'),probeDigest:hash(probes),probes,scope:'isolated-engine-probe',productionMutation:false,issuanceEnabled:false};
}
