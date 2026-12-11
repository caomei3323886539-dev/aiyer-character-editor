// Alpha 3B.5 — offline reviewed equipment projection, never a player grant or publisher.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createContext,runInContext} from 'node:vm';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {reviewArchive} from './archive-review.mjs';
import {advancedFromSettlement,battleInputs,ELEMENTS} from './advanced-profile.mjs';
import {minimumBreakthrough} from './growth-profile.mjs';
import {applyReviewedSkillLevels} from './skill-growth-review.mjs';
const require=createRequire(import.meta.url),Magic=require('../../magic-settlement-v340.js'),Skills=require('../../astral-portrait-skills.js'),APB=require('../../astral-portrait-combat.js'),X=require('../../astral-portrait-elements.js');
const six=['hp','attack','defense','magicAttack','magicDefense','speed'],five=['hp','mp','attack','defense','speed'],slots=['attack','defense','speed'];
const nature=Object.freeze({'均衡':[null,null],'勇敢':['attack','speed'],'固执':['attack','magicAttack'],'顽皮':['attack','magicDefense'],'大胆':['defense','attack'],'淘气':['defense','magicAttack'],'悠闲':['defense','speed'],'内敛':['magicAttack','attack'],'冷静':['magicAttack','speed'],'沉着':['magicDefense','attack'],'温和':['magicDefense','defense'],'胆小':['speed','attack'],'爽朗':['speed','magicAttack']});
const fail=p=>{throw Error('Equipment review: '+p)};
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const blank=x=>x===null||x===undefined||String(x).trim()==='';
function integer(v,lo,hi,p){if(!['string','number'].includes(typeof v)||blank(v)||!Number.isSafeInteger(Number(v))||Number(v)<lo||Number(v)>hi)fail(p);return Number(v)}
function label(v,p){if(typeof v!=='string'||!v.trim()||[...v].length>100||/[\u0000-\u001f\u007f<>]/.test(v))fail(p);return v.trim()}
function stats(x,keys,lo,hi,p){if(!obj(x))fail(p);return Object.fromEntries(keys.map(k=>[k,integer(x[k],lo,hi,p+'/'+k)]))}
export function contractStats(c){
 const initial=stats(c.initialSpeciesStats296,six,1,9999,'contract species values');
 const seed=integer(c.individualSeed294,0,9999,'contract seed'),level=integer(c.level,1,90,'contract level'),stars=integer(c.stars,1,5,'contract stars');
 const n=label(c.nature2110,'contract nature');if(!Object.hasOwn(nature,n))fail('unknown nature');
 const [up,down]=nature[n],scale=(.6+.1*stars)*(1+(level-1)*.025);
 const individual=Object.fromEntries(six.map((k,i)=>[k,((Math.imul(seed^(i+1)*2654435761,2246822519)>>>0)%17)-8]));
 const generated=Object.fromEntries(six.map(k=>[k,Math.max(1,Math.round(initial[k]*scale*(1+individual[k]/100)*(k===up?1.1:k===down?.9:1)))]));
 const saved=stats(c,six,0,1e9,'contract saved stats');
 return {name:label(c.name,'contract name'),race:label(c.species||c.race,'contract species'),nature:n,level,stars,seed,initialSpeciesStats:initial,speciesTotal:Object.values(initial).reduce((a,b)=>a+b,0),individual,generated,saved,exactGeneratedMatch:eq(generated,saved)};
}
export function ownerBonus(rows){
 const b=Object.fromEntries(five.map(k=>[k,0]));for(const row of rows){const v=stats(row,six,0,1e9,'contract owner values');b.hp+=Math.round(v.hp*.3);b.attack+=Math.round(Math.max(v.attack,v.magicAttack)*.3);b.defense+=Math.round(Math.max(v.defense,v.magicDefense)*.3);b.speed+=Math.round(v.speed*.3)}return b;
}
function contractRows(e){if(e.contractTypes463?.ordinary!==undefined&&!Array.isArray(e.contractTypes463.ordinary))fail('contract list');const ordinary=e.contractTypes463?.ordinary||[];if(ordinary.length>32)fail('contract limit');return [['legacy',e.contract],...ordinary.map((x,i)=>['ordinary:'+i,x])].filter(([,x])=>x?.ownerBonus2128===true)}
function gearRows(e){
 const items=e.magicGear?.items||{};if(!obj(items)||Object.keys(items).some(k=>!slots.includes(k)))fail('magic slots');
 const result={};for(const slot of slots){const x=items[slot];if(!x||x.equipped===false||x.activeSlot330===-1)continue;
 const index=integer(x.activeSlot330??0,0,3,'magic active slot');const main=String(x.mainValue??'').trim();if(!/^\+?\d+(?:\.\d+)?\s*%?$/.test(main))fail('magic main '+slot);
 const rows=x.slots330?.[index]?.affixes??(index===0?x.crestAffixes300:undefined);if(!Array.isArray(rows)||rows.length!==3)fail('exactly three magic affixes '+slot);
 const affixes=rows.map(a=>{if(!obj(a)||typeof a.key!=='string'||typeof a.value!=='number'||!Number.isFinite(a.value)||a.value<0||a.value>1e9||typeof a.unit!=='string'||(a.element!=null&&typeof a.element!=='string'))fail('magic affix '+slot);return {key:a.key,value:a.value,unit:a.unit,element:a.element||''}});
 result[slot]={name:label(x.name||slot,'magic name'),mainValue:main,activeSlot330:0,crestAffixes300:affixes};
 }return result;
}
async function settlement(){const ctx=createContext({});ctx.window=ctx;for(const f of ['magic-settlement-v340.js','character-settlement.js'])runInContext(await readFile(new URL('../../'+f,import.meta.url),'utf8'),ctx,{filename:f,timeout:1000});return ctx.aiyerSettlement350}
export async function reviewEquipmentArchive(archive,meta){
 const blocked=(reason)=>({status:'blocked',blockers:[reason],sourceDigest:hash(archive),equipmentReview:null});
 try{
 if(!obj(archive)||!obj(meta)||meta.reviewGrowth!==true||meta.reviewEquipment!==true)fail('explicit reviewGrowth and reviewEquipment required');
 if(archive.characterType==='companion')fail('companion profile unsupported');
 const c=structuredClone(archive),e=c.equipment||{},contracts=contractRows(e),gear=gearRows(e);
 if(e.contractTypes463?.companion?.ownerBonus2128===true)fail('companion contract unsupported');
 const bonus=ownerBonus(contracts.map(([,x])=>x));
 if(e.ownerContractBonus2128!=null){const saved=stats(e.ownerContractBonus2128,five,0,1e9,'cached owner bonus');if(!eq(saved,bonus))fail('cached contract bonus mismatch')}
 else if(contracts.length)fail('contract bonus not synchronized');
 const reviewedContracts=contracts.map(([id,x])=>{const v=contractStats(x);if(!v.exactGeneratedMatch)fail('contract generated and saved stats differ '+id);if(!blank(x.effect)||!blank(x.ability)||!blank(x.skill)||(!blank(x.skills)&&(!Array.isArray(x.skills)||x.skills.length)))fail('contract dynamic ability not supported');return {source:id,...v}});
 const bare=structuredClone(c);bare.equipment={...e,ownerContractBonus2128:Object.fromEntries(five.map(k=>[k,0])),magicGear:{items:{}}};
 const baseline=await reviewArchive(bare,{...meta,reviewGrowth:true});if(baseline.status!=='review_only')fail('base archive blocked: '+baseline.blockers.join('; '));
 const official=baseline.package.battleConfig,weapon=!!official.dynamic.weapon;
 const selected=structuredClone(bare);selected.equipment.ownerContractBonus2128=bonus;selected.equipment.magicGear={items:gear};
 if(!weapon&&selected.equipment.exclusive)selected.equipment.exclusive.equipped=false;
 const magic=Magic.settle(selected);if(magic.warnings.length)fail(magic.warnings.join('; '));
 // Compare to the actual existing runtime; the reviewed snapshot is NOT an independently equippable inventory item.
 const engine=await settlement(),levels=[];let unresolvedSkillLevels=false;
 for(let level=1;level<=90;level++){
  selected.combat.level=level;selected.combat.numericDesign.previewStage=minimumBreakthrough(level);
  const snap=engine.snapshot(selected),compiled=Skills.compile(selected,snap);
  if(compiled.skills.some(k=>!k.enabled)||compiled.synergy.pending.length)fail('unresolved battle effect at '+level);
  const base=Object.fromEntries(five.map(k=>[k,Number(snap.base[k])]));
  if(five.some(k=>!Number.isFinite(base[k])||base[k]<0||base[k]>1e9||(['hp','attack','speed'].includes(k)&&base[k]<=0))||!Number.isInteger(base.speed))fail('invalid settled base');
  const element=baseline.package.element,advanced=advancedFromSettlement(selected,snap,engine,element),elemental=X.archive(selected,snap,engine);
  for(const k of ['critRate','critDamage'])if(advanced[k]!==elemental[k])fail('advanced mismatch '+k);
  for(const el of ELEMENTS)for(const [k,n] of Object.entries(advanced.elements[el]))if(n!==elemental.elements[el][k])fail('element mismatch '+el+'/'+k);
  if(advanced.energyEfficiency!==compiled.synergy.energyEfficiency||advanced.healingBonus!==compiled.synergy.healingBonus)fail('synergy mismatch');
  const reference=battleInputs(official,element,{level,breakthrough:minimumBreakthrough(level),equipWeapon:weapon});
  if(!eq(compiled.synergy.talents,reference.config.synergy.talents)||!eq(compiled.synergy.weapon,reference.config.synergy.weapon))fail('equipment dynamic rules changed');
  const skills=snap.skills.map(x=>({base:integer(x.base,1,999,'skill base'),bonus:integer(x.bonus,0,999,'magic skill bonus'),other:integer(x.other,0,999,'other skill bonus'),total:integer(x.total,1,999,'effective skill level')}));
  if(skills.some(x=>x.total!==x.base+x.bonus+x.other))fail('skill level mismatch');
  const config=applyReviewedSkillLevels({skills:compiled.skills,regen:compiled.regen,synergy:compiled.synergy},skills,meta.reviewedSkillMultipliers);
  const pending=config===null;unresolvedSkillLevels ||= pending;
  if(!pending)for(let i=0;i<4;i++){const st=APB.create(base,{hp:1e9,mp:100,attack:1,defense:100,speed:1},config,{ally:elemental,seed:1});st.ally.actions=config.skills[i].minAction-1;st.ally.next=0;if(!APB.available(st,i))fail('unavailable skill '+i+' at '+level);const next=APB.step(st,i);if(!Number.isFinite(next.ally.hp)||!Number.isFinite(next.ally.mp)||!Number.isFinite(next.enemy.hp))fail('invalid combat probe')}
  levels.push({level,breakthrough:minimumBreakthrough(level),base,advanced,skillLevels:skills,reviewedSkills:config?config.skills.map(({slot,name,cost,cooldown,minAction,effects})=>({slot,name,cost,cooldown,minAction,effects})):null,battleProbe:pending?'blocked_skill_scaling':'passed'});
 }
 const equipmentReview={policy:'review-only-equipment-v1',characterId:baseline.package.characterId,revision:baseline.package.revision,basePackageDigest:baseline.packageDigest,weaponIncluded:weapon,contracts:reviewedContracts,ownerBonus:bonus,magicSlots:gear,magicTotals:magic,reviewedSkillMultipliers:structuredClone(meta.reviewedSkillMultipliers??null),levels};
 return {status:'review_only',blockers:['可信装备持有及独立装配服务尚未部署','独立装备资源与发行绑定尚未接入',...(unresolvedSkillLevels?['技能等级倍率尚未定义，禁止使用该装配执行正式战斗']:[])],sourceDigest:hash(archive),equipmentDigest:hash(equipmentReview),equipmentReview};
 }catch(err){return blocked(err.message)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{if(process.argv.length!==4)fail('Usage: node equipment-review.mjs archive.json metadata.json');const [a,m]=await Promise.all(process.argv.slice(2).map(async p=>JSON.parse(await readFile(p,'utf8'))));const out=await reviewEquipmentArchive(a,m);console.log(JSON.stringify(out,null,2));if(out.status==='blocked')process.exitCode=2}catch(e){console.error(e.message);process.exitCode=1}
}
