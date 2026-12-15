/* APB 0.6 — confirmed numeric modifiers and equipment events only. */
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./combat-adapter-v52.js'):root.aiyerCombatAdapterV52);if(typeof module==='object'&&module.exports)module.exports=api;else root.AstralPortraitSynergy=api})(globalThis,function(V){
'use strict';
const num=(v,max=1e12)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max?v:0;
const fields={costReduction:.9,manaRegen:1e12,onCastMana:1e12,cooldownReduction:120,damageBonus:10};
// Only explicit supported contract commands may affect battle. Flavor text remains inert.
function contractRules(effect){
 const text=typeof effect==='string'?effect.trim():'';
 if(!text)return [];
 const m=text.match(/^主人释放(主力技能|治疗技能)(后恢复最大魔力的|时，治疗量提高)([0-9]{1,3}(?:\.[0-9]{1,2})?)%。每([1-9][0-9]{0,2})回合最多触发一次。$/);
 if(!m)return null;
 const value=Number(m[3])/100,interval=Number(m[4]);
 if(value<=0||value>1||interval>120)return null;
 if(m[1]==='主力技能'&&m[2]==='后恢复最大魔力的')return [{kind:'契约物能力',event:'main',effect:'mana',value,interval}];
 if(m[1]==='治疗技能'&&m[2]==='时，治疗量提高')return [{kind:'契约物能力',event:'heal',effect:'heal',value,interval}];
 return null;
}
function compile(c,snap){
 const cfg=c?.combat?.numericDesign?.cycleV54||{},enabled=cfg.enabled===true&&c.characterType!=='companion',talents=[],pending=[];
 function add(t,x,name){if(!x||x.confirmed!==true||!Object.keys(fields).every(k=>typeof x[k]==='number'&&Number.isFinite(x[k])&&x[k]>=0&&x[k]<=fields[k])||!Number.isInteger(x.cooldownReduction)||!['','0','1','2','3'].includes(String(x.skillId??''))){pending.push(name+'：未确认动态数值');return}
 // Constant stats have already entered the settlement snapshot. Never translate bonus text twice.
 talents.push({name,skillId:String(x.skillId??''),...Object.fromEntries(Object.keys(fields).map(k=>[k,x[k]]))});
 }
 if(enabled){(c.combat?.talents||[]).slice(0,4).forEach((t,i)=>{if(t.active===true)add(t,cfg.talents?.[String(i)],String(t.name||'天赋'+(i+1)))});if(cfg.raceTalentConfirmed===true)add(null,{...cfg.raceTalent,confirmed:true},'种族天赋');if(cfg.profileTalentConfirmed===true)add(null,{...cfg.profileTalent,confirmed:true},'人物固有天赋')}
 else if((c?.combat?.talents||[]).some(t=>t.active===true))pending.push('动态天赋需启用并确认 V5.6 配置');
 const w=globalThis.AstralLoadout?globalThis.AstralLoadout.current(c?.equipment):c?.equipment?.exclusive;let weapon={rules:[],inherentBonus:0,element:''};
 if(w&&w.equipped!==false){const p=V.weaponLink(c,{...cfg,enemyHpPercentByTurn:[]});weapon={element:p.element,inherentBonus:num(p.inherentBonus,1000),rules:p.rules.filter(r=>Number.isFinite(r.value)&&r.value>=0&&r.value<=10&&Number.isInteger(r.interval)&&r.interval>0&&r.interval<=120)};pending.push(...p.pending)}
 const t=c?.equipment?.contractTypes463;
 for(const contract of [c?.equipment?.contract,c?.characterType==="companion"&&t?.companion,...(t?.ordinary||[])]){
 if(contract?.ownerBonus2128===true){
  const rules=contractRules(contract.effect);
  if(rules===null)pending.push('契约物能力：条件未实现');
  else weapon.rules.push(...rules);
 }
 }
 const adv=snap?.advanced||{};
 return {talents,weapon,healingBonus:num(adv.healingBonus,10000),energyEfficiency:typeof adv.energyEfficiency==='number'?num(adv.energyEfficiency,10000):100,pending};
}
function modifiers(a,i){const t=a.synergy?.talents||[],mods=i<0?[]:t.filter(v=>!v.skillId||v.skillId===String(i));return {costReduction:Math.min(.9,mods.reduce((s,v)=>s+num(v.costReduction,.9),0)),onCastMana:mods.reduce((s,v)=>s+num(v.onCastMana),0),cooldownReduction:mods.reduce((s,v)=>s+num(v.cooldownReduction,120),0),damageBonus:mods.reduce((s,v)=>s+num(v.damageBonus,10),0),manaRegen:t.reduce((s,v)=>s+num(v.manaRegen),0),names:mods.filter(v=>v.costReduction||v.onCastMana||v.cooldownReduction||v.damageBonus).map(v=>v.name)}}
function cost(a,k,i){const r=modifiers(a,i).costReduction;return r?Math.ceil(k.cost*(1-r)):k.cost}
function weapon(a,b,i,kind,totals,hasHeal,paid,cd){
 const w=a.synergy?.weapon||{},turn=a.actions+1,state=Object.fromEntries(Object.entries(a.weaponState||{}).map(([k,v])=>[k,{...v}])),triggers=[];
 let damage=totals.damage,healMult=1,gain=0;
 const e=kind==='innate'?a.elemental?.element:kind;
 if(damage>0&&e&&e===w.element&&w.inherentBonus){damage*=1+w.inherentBonus/100;triggers.push('固有能力·元素增伤')}
 if(i>=0)for(const [j,r] of (w.rules||[]).entries()){
  const q=state[j]||{},main=i===1,ultimate=i===3;
  if(q.until>=turn&&((r.effect==='nextMain'&&main&&damage>0)||(r.effect==='nextHeal'&&hasHeal))){if(r.effect==='nextMain')damage*=1+r.value;else healMult*=1+r.value;delete q.until;triggers.push(r.kind+'·后续强化')}
  if(r.event==='spent')q.bank=(q.bank||0)+paid;
  state[j]=q;
  if(turn-(q.last??-999)<r.interval)continue;
  const ratio=b.maxHp>0?100*b.hp/b.maxHp:0;
  const yes=r.event==='main'?main:r.event==='ultimate'?ultimate:r.event==='heal'?hasHeal:r.event==='enemyHigh'?ratio>70:r.event==='enemyLow'?ratio<40:r.event==='spent'?a.maxMp>0&&q.bank>=a.maxMp*.3:false;
  if(!yes)continue;
  if(r.effect==='damage'){if(damage<=0)continue;damage*=1+r.value}
  else if(r.effect==='heal'){if(!hasHeal)continue;healMult*=1+r.value}
  else if(r.effect==='mana'){gain+=a.maxMp*r.value;if(r.event==='spent')q.bank-=a.maxMp*.3}
  else if(r.effect==='cooldown'){if(cd<2)continue;cd=Math.max(0,cd-r.value)}
  else if(r.effect==='nextMain'||r.effect==='nextHeal')q.until=turn+2;
  else continue;
  q.last=turn;triggers.push(r.kind+'·'+r.effect);
 }
 return {damage,healMult,gain,cd,state,triggers};
}
return Object.freeze({compile,modifiers,cost,weapon,contractRules});
});
