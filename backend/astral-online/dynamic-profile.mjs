// Alpha 3B.3 — supported APB dynamic rules only; optional weapon is a separate reviewed loadout.
export const DYNAMIC_ENGINE='APB-1.0-RC1-dynamic-v3';
const sources=['talent-0','talent-1','talent-2','talent-3','race','profile'];
const caps={costReduction:.9,manaRegen:1e12,onCastMana:1e12,cooldownReduction:120,damageBonus:10};
const pairs={main:{cooldown:3,mana:3},spent:{mana:3},ultimate:{damage:3,nextMain:3},heal:{heal:2,nextHeal:3},enemyHigh:{damage:2},enemyLow:{damage:2}};
const fail=p=>{throw Error('Invalid dynamic '+p)};
const exact=(x,keys,p)=>{if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).length!==keys.length||keys.some(k=>!Object.hasOwn(x,k)))fail(p)};
const n=(v,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max;
const label=v=>typeof v==='string'&&v.trim()&&[...v].length<=100&&!/[\u0000-\u001f\u007f<>]/.test(v);
export function validateDynamic(d,elements,validateLoadout){
 exact(d,['talents','weapon'],'profile');
 if(!Array.isArray(d.talents)||d.talents.length>6)fail('talents');
 const seen=new Set();
 for(const t of d.talents){exact(t,['source','name','skillId',...Object.keys(caps)],'talent');
  if(!sources.includes(t.source)||seen.has(t.source)||!label(t.name)||!['','0','1','2','3'].includes(t.skillId)||!Object.entries(caps).every(([k,max])=>n(t[k],max))||!Number.isInteger(t.cooldownReduction))fail('talent fields');seen.add(t.source);
 }
 if(d.weapon!==null){
  const w=d.weapon;exact(w,['name','element','inherentBonus','rules','loadout'],'weapon');
  if(!label(w.name)||!elements.includes(w.element)||!n(w.inherentBonus,1000)||!Array.isArray(w.rules)||w.rules.length>2)fail('weapon fields');
  const kinds=new Set();
  for(const x of w.rules){exact(x,['kind','event','effect','value','interval'],'weapon rule');const allowed=pairs[x.event];
   if(!['固有能力','共鸣效果'].includes(x.kind)||kinds.has(x.kind)||!Object.hasOwn(pairs,x.event)||!Object.hasOwn(allowed,x.effect)||x.interval!==allowed[x.effect]||!n(x.value,10)||(x.effect==='cooldown'&&x.value!==1)||(x.kind==='固有能力'&&w.inherentBonus>0))fail('weapon rule fields');kinds.add(x.kind);
  }
  validateLoadout(w.loadout);
 }
 return structuredClone(d);
}
export function talentProjection(c,compiled){
 const cfg=c.combat?.numericDesign?.cycleV54||{},ids=[];
 if(cfg.enabled===true){
  (c.combat?.talents||[]).slice(0,4).forEach((t,i)=>{if(t.active===true)ids.push('talent-'+i)});
  if(cfg.raceTalentConfirmed===true)ids.push('race');if(cfg.profileTalentConfirmed===true)ids.push('profile');
 }
 if(compiled.synergy.pending.length||ids.length!==compiled.synergy.talents.length)fail('unconfirmed talent or effect');
 return compiled.synergy.talents.map((t,i)=>({source:ids[i],...structuredClone(t)}));
}
