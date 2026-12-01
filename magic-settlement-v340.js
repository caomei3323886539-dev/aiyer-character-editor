/* V3.4.0 — pure magic gear settlement; no profile mutation. */
(function(root){
'use strict';
const slots=['attack','defense','speed'];
const elements=['火','水','风','雷','冰','草','地','光','暗','空数'];
const base=['hp','mp','attack','defense','speed'];
const advanced=['critRate','critDamage','healingBonus','energyEfficiency'];
const elemental=['elementDamage','elementResistance','elementPen','neutralResistance'];
const skills=['skillLevel0','skillLevel1','skillLevel2','skillLevel3'];
const zero=keys=>Object.fromEntries(keys.map(k=>[k,0]));
const valid=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
function settle(character){
 const result={flat:zero(base),percent:zero(base),advanced:zero(advanced),elements:Object.fromEntries(elements.map(e=>[e,zero(elemental)])),skills:zero(skills),sources:[],warnings:[]};
 const items=character?.equipment?.magicGear?.items||{};
 function add(bucket,key,value,slot,kind,element){
  bucket[key]=Math.round((bucket[key]+value)*1000000)/1000000;
  result.sources.push({slot,kind,key,value,...(element?{element}:{})});
 }
 for(const slot of slots){
  const item=items[slot];if(!item||item.equipped===false||item.activeSlot330===-1)continue;
  const active=item.activeSlot330??0;
  if(!Number.isInteger(active)||active<0||active>3){result.warnings.push(slot+': invalid active slot');continue;}
  const main=String(item.mainValue??'').trim();
  if(main){
   const match=/^\+?(\d+(?:\.\d+)?)\s*(%)?$/.exec(main);
   if(match&&valid(Number(match[1])))add(match[2]?result.percent:result.flat,slot,Number(match[1]),slot,'main');
   else result.warnings.push(slot+': invalid main value');
  }
  const rows=item.slots330?.[active]?.affixes??(active===0?item.crestAffixes300:undefined)??[];
  if(!Array.isArray(rows)){result.warnings.push(slot+': invalid affixes');continue;}
  const seen=new Set();
  for(const a of rows){
   if(!a||!valid(a.value)){result.warnings.push(slot+': invalid affix');continue;}
   const k=a.key,e=a.element||'',id=k+'|'+e;
   let bucket;
   if(base.includes(k)&&!e&&(a.unit===''||a.unit==='%'))bucket=a.unit==='%'?result.percent:result.flat;
   else if(advanced.includes(k)&&!e&&a.unit==='%')bucket=result.advanced;
   else if(elemental.includes(k)&&elements.includes(e)&&a.unit===(k==='elementPen'?'':'%'))bucket=result.elements[e];
   else if(skills.includes(k)&&!e&&a.unit==='级'&&Number.isInteger(a.value))bucket=result.skills;
   if(!bucket||seen.has(id)){result.warnings.push(slot+': unsupported or duplicate '+id);continue;}
   seen.add(id);add(bucket,k,a.value,slot,'affix',e);
  }
 }
 return result;
}
const api=Object.freeze({version:'3.4.0',settle});
if(typeof module==='object'&&module.exports)module.exports=api;
else root.aiyerMagicSettlement340=api;
})(typeof globalThis!=='undefined'?globalThis:this);
