/* V5.2: non-mutating adapter for existing Star Archive profiles. */
(function(root){
'use strict';
const engine=typeof module==='object'&&module.exports?require('./combat-cycle-v5.js'):root.aiyerCombatCycleV5;
const plain=v=>String(v??'').replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').trim();
const number=v=>v!==null&&v!==undefined&&String(v).trim()!==''&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
function costOf(v,cap){
 const t=plain(v);if(/^(无|免费|零消耗|无消耗)$/.test(t))return 0;
 const p=t.match(/^(?:消耗\s*)?(?:最大魔力(?:值|上限)?\s*(?:的)?\s*)?(\d+(?:\.\d+)?)\s*%\s*(?:最大魔力(?:值|上限)?)?$/);
 if(p&&/最大魔力/.test(t)&&cap!==null)return Math.ceil(cap*Number(p[1])/100);
 const m=t.match(/^(\d+(?:\.\d+)?)\s*(?:点)?\s*(?:魔力(?:值)?|MP)?$/i);return m?Number(m[1]):null;
}
function cooldownOf(v){const t=plain(v);if(/^(无|无冷却)$/.test(t))return 1;const m=t.match(/^(\d+)\s*(?:回合)?$/);return m?Number(m[1])+1:null}
function adapt(c={},config={}){
 const missing=[],skills=[],talents=[];
 const cap=number(config.manaMax??c.combat?.numericDesign?.stats?.mp?.base);
 const regen=number(config.manaRegen);
 if(cap===null)missing.push('魔力上限');if(regen===null)missing.push('每回合魔力恢复');
 const raw=Array.isArray(c.skills)?c.skills.slice(0,5):[];
 raw.forEach((s,i)=>{
  if(!plain(s.name)&&!plain(s.effect)&&!plain(s.description))return;
  const id=String(i),x=config.skills?.[id]||{},label=plain(s.name)||'技能'+(i+1);
  const cost=x.cost!==undefined?number(x.cost):costOf(s.cost,cap);
  const cooldown=x.interval!==undefined?number(x.interval):cooldownOf(s.cooldown);
  const damage=number(x.damage),heal=number(x.heal),shield=number(x.shield);
  const fields={priority:number(x.priority),manaGain:number(x.manaGain),hpCost:number(x.hpCost),supportTurns:number(x.supportTurns),minRound:number(x.minRound)};
  if(cost===null)missing.push(label+'：魔力消耗');
  if(cooldown===null||cooldown<1||!Number.isInteger(cooldown))missing.push(label+'：冷却间隔');
  if(damage===null||heal===null||shield===null)missing.push(label+'：伤害、治疗、护盾（无效果填0）');
  for(const [k,v] of Object.entries(fields))if(v===null)missing.push(label+'：'+k);
  if(x.conditionsConfirmed!==true)missing.push(label+'：触发条件及持续机制未确认');
  skills.push({id,name:label,cost,cooldown,damage,heal,shield,...fields});
 });
 if(!skills.length)missing.push('至少一个有效技能');
 const rawTalents=Array.isArray(c.combat?.talents)?c.combat.talents:[];
 rawTalents.forEach((t,i)=>{if(t.active!==true)return;const x=config.talents?.[String(i)];if(!x||x.confirmed!==true){missing.push((plain(t.name)||'天赋'+(i+1))+'：生效机制未确认');return;}talents.push({...x,active:true})});
 if(plain(c.talentEffect)||plain(c.talentFree)||plain(c.talent)){if(config.profileTalentConfirmed!==true)missing.push('人物固有天赋：生效机制未确认');else if(config.profileTalent)talents.push({...config.profileTalent,active:true});}
 if(config.raceTalentConfirmed!==true)missing.push('种族天赋机制未确认');else if(config.raceTalent)talents.push({...config.raceTalent,active:true});
 return {complete:missing.length===0,missing,input:{manaMax:cap,manaRegen:regen,hpMax:number(config.hpMax??c.combat?.numericDesign?.stats?.hp?.base),skills,talents},race:c.race||''};
}
function evaluateProfile(c,config){const a=adapt(c,config);return {...a,evaluation:a.complete?engine.evaluate(a.input):null}}
function weightFactors(evaluation){const f=evaluation?.factors||{};return {hp:f.hp??1,mp:f.mp??1,attack:f.atk??1,defense:f.def??1,speed:f.speed??1}}
const api={adapt,evaluateProfile,costOf,cooldownOf,weightFactors};if(typeof module==='object'&&module.exports)module.exports=api;else root.aiyerCombatAdapterV52=api;
})(typeof globalThis!=='undefined'?globalThis:this);
