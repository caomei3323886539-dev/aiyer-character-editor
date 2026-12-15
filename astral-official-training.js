// The trial roster is assembled from the current account collection and the published
// catalog, never from imported character JSON. No local or server grants are written.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AstralOfficialTraining=api})(globalThis,function(){
'use strict';
const issued='CHR-900001',profiles=new WeakMap(),slots=['普通攻击','主力技能','衍生技能','绝招'];
const core=['hp','mp','attack','defense','speed'],elements=['火','水','风','雷','冰','草','地','光','暗','空数'];
const hash='a6e8400eafa9c01a56d5c7c0b53935d83dad99dbe89f81fd3463952caa0f7864';
const art='assets/character/official/'+issued+'/r1/portrait.png';
const finite=(x,min,max)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
const int=(x,min,max)=>Number.isSafeInteger(x)&&finite(x,min,max);
const assert=(ok)=>{if(!ok)throw Error('正式演练配置暂不可用')};
function effect(e){
 const t=e?.type,target=e?.target;
 assert(target===undefined||(['heal','shield','manaGain','buff'].includes(t)&&['self','allAllies','lowestAlly'].includes(target)));
 if(t==='buff'){
  assert(['attack','defense'].includes(e.stat)&&finite(e.percent,.01,1000)&&int(e.duration,1,120));
  return {type:t,stat:e.stat,percent:e.percent,duration:e.duration,...(target?{target}:{})};
 }
 assert(['damage','heal','shield','manaGain','hpCost'].includes(t));
 const eType=e.element;assert(eType===undefined||(t==='damage'&&['innate',...elements].includes(eType)));
 const amount=e.value!==undefined?{value:e.value}:{stat:e.stat,percent:e.percent};
 assert(e.value!==undefined?finite(e.value,.01,1e12):core.includes(e.stat)&&finite(e.percent,.01,100000));
 return {type:t,...amount,...(target?{target}:{}),...(eType?{element:eType}:{})};
}
function load(catalog,world,owned){
 const grant=owned.find(x=>x?.character_id===issued);
 const visible=world.find(x=>x?.character_id===issued);
 if(!grant||!visible)return [];
 const row=catalog.find(x=>x?.character_id===issued&&x.revision===visible.revision);
 const b=row?.battle_config,lv=grant.level,bt=grant.breakthrough;
 assert(row?.schema_version===1&&visible.schema_version===1&&row.revision===1&&row.display_name==='斯蕾缇娅'&&row.element==='空数');
 assert(visible.asset_manifest?.some(a=>a?.kind==='portrait'&&a.path===art&&a.sha256===hash&&a.bytes===2254395));
 assert(int(lv,1,90)&&int(bt,0,8)&&lv<=10*(bt+1)&&lv>=Math.max(1,10*bt));
 assert(b?.engine==='APB-1.0-RC1-growth-v4'&&b.growth?.policy==='actual-core-3.5.4-cap-only-v1'&&b.growth.levels?.length===90);
 const entry=b.growth.levels[lv-1],p=entry?.bare,a=b.advanced;
 assert(entry?.level===lv&&p&&a&&Array.isArray(p.skills)&&p.skills.length===4);
 const base=Object.fromEntries(core.map(k=>[k,p.base?.[k]]));
 assert(core.every(k=>finite(base[k],['hp','attack','speed'].includes(k)?1:0,1e9))&&Number.isInteger(base.speed)&&finite(p.regen,0,base.mp));
 const skills=p.skills.map((s,i)=>{
  assert(s?.slot===slots[i]&&s.name===visible.battle_config?.skills?.[i]?.name&&typeof s.name==='string'&&s.name.length<=100);
  assert(finite(s.cost,0,base.mp)&&int(s.cooldown,0,120)&&int(s.minAction,1,120)&&Array.isArray(s.effects)&&s.effects.length>=1&&s.effects.length<=5);
  return {slot:s.slot,name:s.name,cost:s.cost,cooldown:s.cooldown,minAction:s.minAction,effects:s.effects.map(effect),enabled:true,issues:[],source:'正式发行配置'};
 });
 assert(skills[0].cost===0&&skills[0].cooldown===0&&skills[0].minAction===1&&skills[0].effects.some(e=>e.type==='damage')&&!skills[0].effects.some(e=>e.type==='hpCost'));
 assert(finite(a.energyEfficiency,0,10000)&&finite(a.healingBonus,0,10000)&&finite(a.critRate,0,100)&&finite(a.critDamage,100,10000));
 const elementStats=Object.fromEntries(elements.map(e=>{
  const v=a.elements?.[e];assert(v&&finite(v.elementDamage,-100,10000)&&finite(v.elementResistance,-100,100)&&finite(v.elementPen,0,1e9)&&finite(v.neutralResistance,0,100));
  return [e,{elementDamage:v.elementDamage,elementResistance:v.elementResistance,elementPen:v.elementPen,neutralResistance:v.neutralResistance}];
 }));
 // This gate is for the currently issued bare R1 character. Never apply locked talents,
 // import local equipment, or approximate an unknown loadout in this training adapter.
 assert(b.dynamic?.weapon===null&&Array.isArray(b.dynamic.talents)&&b.dynamic.talents.length===0);
 const character=Object.freeze({id:issued,name:row.display_name,element:row.element,level:lv});
 profiles.set(character,{base,elemental:{element:row.element,defaultElement:false,critRate:a.critRate,critDamage:a.critDamage,elements:elementStats},
  config:{skills,regen:p.regen,synergy:{talents:[],weapon:{rules:[]},energyEfficiency:a.energyEfficiency,healingBonus:a.healingBonus,pending:[]},warnings:[]}});
 return [character];
}
return Object.freeze({load,portrait:c=>profiles.has(c)?art:'',inputs:c=>profiles.has(c)?structuredClone(profiles.get(c)):null});
});
