/* Weapon advancement V1.0. Keep the server migration and parity tests in sync. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.AstralWeaponGrowth=api;
})(globalThis,function(){
 'use strict';
 const id='W0001',owner='CHR-900001';
 const xp=Object.freeze({ '006':100,'007':500,'008':2000 });
 const caps=Object.freeze([30,40,50]);
 const costs=Object.freeze({
  5:Object.freeze([{stones:10,inmana:30000},{stones:20,inmana:60000}].map(Object.freeze)),
  4:Object.freeze([{stones:8,inmana:24000},{stones:16,inmana:48000}].map(Object.freeze))
 });
 const weapon=Object.freeze({id,owner,revision:1,name:'空之镰',artwork:'assets/official-weapons/W0001/r1/artwork.png',stars:5,element:'空数',type:'巨镰',
  passive:'虚空裁律 · 空数伤害 +18%，无视目标 15% 空数抗性',
  resonance:'天穹终裁 · 斯蕾缇娅装备时，魔力获取效率 +20%；天击伤害 +30%，额外无视 15% 空数抗性'});
 function required(level,stars){
  if(!Number.isInteger(level)||level<1||level>=50||!Object.hasOwn(costs,stars))throw Error('武器等级或星级无效');
  const full=level<=10?level*100:level<=20?1000+(level-10)*200:
   level<=29?3000+(level-20)*300:level<=39?6000+(level-30)*500:11000+(level-40)*1000;
  return stars===5?full:full*4/5;
 }
 function untilMax(level,stars){
  let total=0;
  for(let l=level;l<50;l++)total+=required(l,stars);
  return total;
 }
 function allocate(state,added,stage=state.stage){
  const cap=caps[stage];
  let {level}=state,points=state.xp+added;
  while(level<cap&&points>=required(level,state.stars)){points-=required(level,state.stars);level++;}
  return {level,stage,xp:level===50?0:points,cap};
 }
 function preview(state,stones){
  if(!state||state.level>=caps[state.stage])throw Error('已达当前等级上限');
  if(!stones||Object.keys(stones).some(code=>!Object.hasOwn(xp,code)))throw Error('强化石无效');
  let raw=0;
  for(const [key,count] of Object.entries(stones)){
   if(!Number.isInteger(count)||count<0||count>999)throw Error('强化石数量无效');
   raw+=xp[key]*count;
  }
  const effective=Math.min(raw,untilMax(state.level,state.stars)-state.xp);
  if(effective<=0)throw Error('请选择强化石');
  return {...allocate(state,effective),effective,inmana:effective,wasted:raw-effective};
 }
 function stats(level){
  if(!Number.isInteger(level)||level<1||level>50)throw Error('武器等级无效');
  return {attack:120+12*level,elementDamage:(60+6*level)/10,critRate:(20+2*level)/10,critDamage:(40+4*level)/10};
 }
 function applyBattle(character,snapshot,equipped){
  if(!equipped||equipped.id!==id||equipped.revision!==weapon.revision||equipped.equipped!==true||
    character.id!==owner||character.element!==weapon.element)return snapshot;
  const value=stats(equipped.level),a=snapshot.advanced;
  return {...snapshot,base:{...snapshot.base,attack:snapshot.base.attack+value.attack},
   advanced:{...a,elementDamage:a.elementDamage+value.elementDamage+18,
    critRate:a.critRate+value.critRate,critDamage:a.critDamage+value.critDamage,
    neutralResistance:a.neutralResistance+15,energyEfficiency:a.energyEfficiency+20},
   weaponUltimate:Object.freeze({damage:30,ignore:15})};
 }
 function check(value,actor){
  if(value?.schemaVersion!==1||value.user_id!==actor||typeof value.enabled!=='boolean')throw Error('WEAPON_INVALID_RESPONSE');
  if(!value.enabled)return {schemaVersion:1,user_id:actor,enabled:false};
  const w=value.weapon;
  if(typeof value.eligible!=='boolean'||typeof value.inmana!=='string'||!/^\d+$/.test(value.inmana)||
   !value.materials||typeof value.materials!=='object'||Array.isArray(value.materials)||
   Object.entries(value.materials).some(([id,n])=>!['005','006','007','008'].includes(id)||!Number.isSafeInteger(n)||n<0)||
   (w!==null&&(!w||w.id!==id||w.revision!==weapon.revision||w.stars!==weapon.stars||!Number.isInteger(w.level)||
     !Number.isInteger(w.stage)||!(w.stage in caps)||w.level<1||w.level>caps[w.stage]||
     !Number.isInteger(w.xp)||w.xp<0||w.xp>untilMax(w.level,w.stars)||
     !Number.isInteger(w.serial)||w.serial<0||typeof w.equipped!=='boolean')))throw Error('WEAPON_INVALID_RESPONSE');
  return value;
 }
 return Object.freeze({weapon,xp,check,caps,costs,required,untilMax,preview,stats,applyBattle});
});
