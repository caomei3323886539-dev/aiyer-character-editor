/* V5.3: bounded resource feedback and budget-preserving allocation. */
(function(root){
'use strict';
const keys=['hp','mp','attack','defense','speed'],base=[1200,1000,120,80,100];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const valid=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
function factors(e,scenario={}){
 const f=Object.fromEntries(keys.map(k=>[k,1])), reasons=[], missing=[];
 if(!e||e.complete!==true||!e.long)return {factors:f,reasons,missing:['完整战斗评估'],complete:false};
 const l=e.long;
 f.mp=clamp(e.factors?.mp??1,1,1.25);
 f.hp=clamp(e.factors?.hp??1,1,1.25);
 reasons.push('魔力中断及净消耗压力','技能自身生命消耗');
 if(valid(scenario.hpMax)&&scenario.hpMax>0&&valid(scenario.incomingPerTurn)){
  const exposure=Math.max(0,scenario.incomingPerTurn*l.rounds-l.heal-l.shield)/scenario.hpMax;
  f.hp=clamp(f.hp+0.08*clamp(exposure,0,2),1,1.25);
  if(valid(scenario.defenseBenefit))f.defense=1+0.25*clamp(exposure/2,0,1)*clamp(scenario.defenseBenefit,0,1);
  else missing.push('防御属性收益');
 }else missing.push('承伤场景及生命上限');
 if(valid(scenario.attackBenefit)){
  const activeDamage=l.rows.filter(r=>r.damage>0).length/l.rounds;
  f.attack=1+0.25*clamp(scenario.attackBenefit,0,1)*activeDamage;
 }else missing.push('攻击属性收益');
 if(valid(scenario.speedBenefit)){
  f.speed=1+0.25*clamp(scenario.speedBenefit,0,1)*clamp(l.castFrequency,0,1);
 }else missing.push('速度与行动机制收益');
 return {factors:f,reasons,missing,complete:missing.length===0};
}
function allocate(weights,feedback,locked={},old={}){
 const values={},out={},errors=[],free=[];let remaining=500;
 keys.forEach((k,i)=>{
  if(locked[k]){
   const v=old[k];if(!valid(v)||!Number.isInteger(v)){errors.push(k+'：锁定值必须为非负整数');return}
   values[k]=v;out[k]=v/base[i]*100;remaining-=out[k];
  }else free.push(i);
 });
 if(remaining<45*free.length-1e-8||remaining>200*free.length+1e-8)errors.push('锁定后预算不可行');
 if(errors.length)return {errors,values:null,weights:null};
 const requested=keys.map(k=>clamp(valid(weights?.[k])?weights[k]:100,45,200)*clamp(valid(feedback?.[k])?feedback[k]:1,.8,1.25));
 let lo=0,hi=16;
 for(let j=0;j<80;j++){const mid=(lo+hi)/2;const sum=free.reduce((s,i)=>s+clamp(requested[i]*mid,45,200),0);if(sum<remaining)lo=mid;else hi=mid}
 for(const i of free){const k=keys[i];values[k]=clamp(Math.round(base[i]*clamp(requested[i]*(lo+hi)/2,45,200)/100),Math.ceil(base[i]*.45),base[i]*2)}
 const budget=()=>keys.reduce((s,k,i)=>s+values[k]/base[i]*100,0);
 for(let j=0;j<64;j++){const gap=500-budget(),sign=Math.sign(gap);let best=-1,err=Math.abs(gap);for(const i of free){const v=values[keys[i]]+sign;if(v<Math.ceil(base[i]*.45)||v>base[i]*2)continue;const delta=Math.abs(gap-sign*100/base[i]);if(delta<err-1e-9){best=i;err=delta}}if(best<0)break;values[keys[best]]+=sign}
 keys.forEach((k,i)=>out[k]=values[k]/base[i]*100);
 return {errors,values,weights:out,actualBudget:budget(),roundingResidual:500-budget()};
}
const api={factors,allocate};if(typeof module==='object'&&module.exports)module.exports=api;else root.aiyerCombatWeightsV53=api;
})(typeof globalThis!=='undefined'?globalThis:this);
