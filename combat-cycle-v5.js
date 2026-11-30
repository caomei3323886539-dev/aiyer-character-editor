/* Star Archive V5.1 - isolated deterministic combat cycle engine */
(function(root){
'use strict';
const num=(v,d=0)=>Number.isFinite(Number(v))&&v!==null&&v!==''?Number(v):d;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
function simulate(input={},rounds=30,withTalents=true){
 const horizon=clamp(Math.floor(num(rounds,30)),1,120);
 const cap=Math.max(0,num(input.manaMax)), initial=clamp(num(input.initialMana,cap),0,cap);
 const talents=(input.talents||[]).filter(t=>withTalents&&t.active===true);
 const skills=(input.skills||[]).slice(0,5).map((s,i)=>({id:String(s.id??i),name:String(s.name||'技能'+(i+1)),priority:num(s.priority),cost:Math.max(0,num(s.cost)),cooldown:Math.max(1,Math.floor(num(s.cooldown,1))),damage:Math.max(0,num(s.damage)),heal:Math.max(0,num(s.heal)),shield:Math.max(0,num(s.shield)),manaGain:Math.max(0,num(s.manaGain)),hpCost:Math.max(0,num(s.hpCost)),supportTurns:Math.max(0,Math.floor(num(s.supportTurns))),minRound:Math.max(1,Math.floor(num(s.minRound,1))),weaponRole:s.weaponRole||'',index:i})).sort((a,b)=>b.priority-a.priority||a.index-b.index);
 const ids=new Set();for(const s of skills){if(ids.has(s.id))throw Error('重复技能 ID');ids.add(s.id)}
 const warnings=[];if(!skills.length)warnings.push('缺少结构化技能参数');
 for(const s of input.skills||[])if(s.cost==null||s.cost===''||s.cooldown==null||s.cooldown==='')warnings.push('技能消耗或冷却未填写：'+(s.name||'未命名'));
 const counts=Object.fromEntries(skills.map(s=>[s.id,0])),next=Object.fromEntries(skills.map(s=>[s.id,s.minRound]));
 let mana=initial,spent=0,recovered=0,blocked=0,damage=0,heal=0,shield=0,hpCost=0,supportEnd=0,supportRounds=0,firstBlocked=null;
 const rows=[],rules=input.weaponRules||[],last={},bank={},buffs={},triggerCounts={};
 const perRoundRegen=Math.max(0,num(input.manaRegen)+talents.reduce((v,t)=>v+num(t.manaRegen),0));
 for(let turn=1;turn<=horizon;turn++){
  const ready=skills.filter(s=>next[s.id]<=turn);
  const modifiers=s=>talents.filter(t=>!t.skillId||String(t.skillId)===s.id);
  const effectiveCost=s=>Math.ceil(s.cost*(1-clamp(modifiers(s).reduce((v,t)=>v+num(t.costReduction),0),0,0.9)));
  const preferred=ready[0];
  const resourceBlocked=!!preferred&&effectiveCost(preferred)>mana;
  if(resourceBlocked){blocked++;if(firstBlocked===null)firstBlocked=turn}
  const chosen=ready.find(s=>effectiveCost(s)<=mana);
  let cost=0,gain=0,dmg=0,h=0,sh=0,hp=0;
  if(chosen){
   const mods=modifiers(chosen);cost=effectiveCost(chosen);mana-=cost;
   dmg=chosen.damage*Math.max(0,1+mods.reduce((v,t)=>v+num(t.damageBonus),0));
   h=chosen.heal;sh=chosen.shield;hp=chosen.hpCost;
   gain=chosen.manaGain+Math.max(0,mods.reduce((v,t)=>v+num(t.onCastMana),0));
   next[chosen.id]=turn+Math.max(1,chosen.cooldown-Math.floor(mods.reduce((v,t)=>v+Math.max(0,num(t.cooldownReduction)),0)));
   const main=chosen.weaponRole==='主力技能',ultimate=chosen.weaponRole==='绝招';
   for(const [i,r] of rules.entries()){
    const b=buffs[i];if(b&&turn<=b.until&&((r.effect==='nextMain'&&main&&dmg>0)||(r.effect==='nextHeal'&&h>0))){if(r.effect==='nextMain')dmg*=1+r.value;else h*=1+r.value;delete buffs[i]}
    if(r.event==='spent')bank[i]=(bank[i]||0)+cost;
    if(turn-(last[i]??-999)<r.interval)continue;
    const enemyHp=input.enemyHpPercentByTurn?.[turn-1];const hit=r.event==='enemyHigh'?Number.isFinite(enemyHp)&&enemyHp>70:r.event==='enemyLow'?Number.isFinite(enemyHp)&&enemyHp<40:r.event==='main'?main:r.event==='ultimate'?ultimate:r.event==='heal'?h>0:r.event==='spent'?cap>0&&bank[i]>=cap*.3:false;if(!hit)continue;
    if(r.effect==='cooldown'){if(next[chosen.id]-turn<3)continue;next[chosen.id]--}
    else if(r.effect==='mana'){gain+=cap*r.value;if(r.event==='spent')bank[i]-=cap*.3}
    else if(r.effect==='damage'){if(dmg<=0)continue;dmg*=1+r.value}
    else if(r.effect==='heal')h*=1+r.value;
    else if(r.effect==='nextMain'||r.effect==='nextHeal')buffs[i]={until:turn+2};
    else continue;last[i]=turn;triggerCounts[i]=(triggerCounts[i]||0)+1;
   }
   counts[chosen.id]++;if(chosen.supportTurns)supportEnd=Math.max(supportEnd,turn+chosen.supportTurns-1);
  }
  const recovery=Math.min(cap-mana,perRoundRegen+gain);mana+=recovery;
  spent+=cost;recovered+=recovery;damage+=dmg;heal+=h;shield+=sh;hpCost+=hp;if(turn<=supportEnd)supportRounds++;
  rows.push({turn,skillId:chosen?.id??null,skill:chosen?.name??'待机',cost,recovery,mana,damage:dmg,heal:h,shield:sh,hpCost:hp,resourceBlocked});
 }
 return {rounds:horizon,rows,counts,weaponTriggerCounts:triggerCounts,spent,recovered,averageCost:spent/horizon,averageRecovery:recovered/horizon,netCost:(spent-recovered)/horizon,castFrequency:Object.values(counts).reduce((a,b)=>a+b,0)/horizon,blocked,firstBlocked,remainingMana:mana,damage,averageDamage:damage/horizon,heal,shield,hpCost,supportCoverage:supportRounds/horizon,warnings};
}
function evaluate(input={}){
 const short=simulate(input,5),mid=simulate(input,15),long=simulate(input,30),baseline=simulate(input,30,false);
 const late=long.rows.slice(20).reduce((a,r)=>a+r.damage,0)/10;
 const retention=short.averageDamage>0?late/short.averageDamage:null;
 const pressure=long.blocked/30;
 const theoretical=simulate({...input,manaMax:1e12,initialMana:1e12},30);
 const demand=Math.max(0,theoretical.averageCost-long.averageRecovery);
 const storagePressure=clamp(demand*15/Math.max(1,num(input.manaMax)),0,2);
 const peak= Math.max(0,...long.rows.map(r=>r.damage));
 const style=retention===null?'非伤害型/数据不足':retention<0.65?'爆发型':retention>=0.85?(peak>long.averageDamage*2&&long.averageDamage>0?'周期爆发型':'持续输出型'):'混合型';
 const factors={hp:1+clamp(long.hpCost/Math.max(1,num(input.hpMax,1000)),0,1)*0.15,mp:1+Math.min(0.25,pressure*0.3+storagePressure*0.08),atk:1,def:1,speed:1};
 return {short,mid,long,baseline,retention,style,pressure,storagePressure,factors,synergy:{damage:long.damage-baseline.damage,spent:baseline.spent-long.spent,blocked:baseline.blocked-long.blocked,heal:long.heal-baseline.heal,supportCoverage:long.supportCoverage-baseline.supportCoverage},complete:long.warnings.length===0};
}
function adjustWeights(weights,factors,locked={}){
 return Object.fromEntries(Object.entries(weights||{}).map(([k,w])=>[k,locked[k]?w:num(w,100)*clamp(num(factors?.[k],1),0.8,1.25)]));
}
const api={simulate,evaluate,adjustWeights};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.aiyerCombatCycleV5=api;
})(typeof globalThis!=='undefined'?globalThis:this);
