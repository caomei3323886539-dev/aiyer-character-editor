/* APB 0.6.0 — deterministic training / profile combat. No save writes. */
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./astral-portrait-elements.js'):root.AstralPortraitElements,typeof module==='object'&&module.exports?require('./astral-portrait-synergy.js'):root.AstralPortraitSynergy);if(typeof module==='object'&&module.exports)module.exports=api;else root.AstralPortraitCombat=api})(globalThis,function(X,Y){
'use strict';
const skills=Object.freeze([Object.freeze({name:'普通攻击',cost:0,mult:1,gain:15,cooldown:0}),Object.freeze({name:'主力技能',cost:25,mult:2.5,gain:0,cooldown:2}),Object.freeze({name:'衍生技能',cost:15,mult:1.8,gain:0,cooldown:0}),Object.freeze({name:'绝招',cost:60,mult:4.5,gain:0,cooldown:0})]);
function unit(x,full=false){const out={};for(const k of ['hp','mp','attack','defense','speed']){const raw=x[k],n=Number(raw);if(!['string','number'].includes(typeof raw)||String(raw).trim()===''||!Number.isFinite(n)||n<0||n>1e12||(['hp','attack','speed'].includes(k)&&n<=0))throw Error('无效战斗属性：'+k);out[k]=n}return {...out,maxHp:out.hp,maxMp:out.mp,mp:full?out.mp:Math.min(out.mp,60),next:1000/out.speed,cool:0,chain:false,cd:[0,0,0,0],actions:0,shield:0,buffs:[]}}
function create(a,b,config=null,options={}){const ally=unit(a,!!config),enemy=unit(b);ally.synergy=config?.synergy?JSON.parse(JSON.stringify(config.synergy)):null;ally.weaponState={};ally.elemental=X.normalize(options.ally);enemy.elemental=X.normalize(options.enemy);return {ally,enemy,rng:X.seed(options.seed),profile:!!config,skillset:config?JSON.parse(JSON.stringify(config.skills)):skills,regen:config?.regen||0,turn:0,log:[],result:null}}
function actor(s){return s.ally.next<=s.enemy.next?'ally':'enemy'}
function effective(u,k){return u[k]*(1+u.buffs.filter(b=>b.stat===k).reduce((v,b)=>v+b.percent/100,0))}
function value(a,e){if(e.value!==undefined)return e.value;const n=e.stat==='hp'?a.maxHp:e.stat==='mp'?a.maxMp:effective(a,e.stat);return n*e.percent/100}
function rawDamage(raw,b){return raw>0?Math.max(1,Math.round(raw*1000/(1000+effective(b,'defense')))):0}
function damage(a,b,m){return rawDamage(effective(a,'attack')*m,b)}
function reason(s,i){if(!s||s.result)return '战斗未开始或已结束';if(actor(s)!=='ally')return '等待敌方行动';if(i===-1)return s.profile?'':'训练模式不可待机';const k=s.skillset[i],a=s.ally;if(!Number.isInteger(i)||!k)return '无效技能';if(k.enabled===false)return k.issues.join('；');if(a.cd[i]>0)return '冷却 '+a.cd[i]+' 行动';if(!s.profile&&i===2&&!a.chain)return '等待衍生条件';if(s.profile&&a.actions+1<k.minAction)return '第 '+k.minAction+' 次自身行动开放';if(a.mp<Y.cost(a,k,i))return '魔力不足';if(s.profile){const hp=k.effects.filter(e=>e.type==='hpCost').reduce((v,e)=>v+value(a,e),0);if(hp>=a.hp)return '生命不足'}return ''}
function available(s,i){return reason(s,i)===''}
function step(s,i=0){if(s.result)return s;const side=actor(s),other=side==='ally'?'enemy':'ally';if(side==='ally'&&!available(s,i))throw Error(reason(s,i));if(side==='enemy')i=0;
 const clone=u=>({...u,cd:u.cd.slice(),buffs:u.buffs.map(x=>({...x}))}),n={...s,ally:clone(s.ally),enemy:clone(s.enemy),log:s.log.slice(-29)},a=n[side],b=n[other],isProfile=s.profile&&side==='ally',k=i===-1?{name:'待机',cost:0,cooldown:0,effects:[]}:isProfile?s.skillset[i]:skills[i];
 const totals={damage:0,hpCost:0},support=[];
 // New behavior is pinned in R2's persisted skillset, never inferred from live roster data.
 const r2=isProfile&&k.slaytiaR2?.revision==='slaytia-r2/1'&&k.slaytiaR2.slot===i?k.slaytiaR2:null;
 const source=a.id||side,marks=b.slaytiaRifts||{};
 const stacks=r2?(marks[source]?.stacks||0):0;
 let pattern=null;
 if(r2){
  const t=r2.ultimateMultiplier;
  pattern=i===0?(stacks===5?[120,30]:[120]):
   i===1?Array(stacks>=3?6:5).fill(75):
   i===2?[180]:[1021*t,...(stacks?[40*stacks*t]:[]),...(stacks===5?[100*t]:[])];
 }
 if(isProfile){for(const e of k.effects){if(['damage','hpCost'].includes(e.type))totals[e.type]+=Math.max(0,value(a,e));else support.push({...e,amount:e.type==='buff'?0:Math.max(0,value(a,e))})}}else{totals.damage=effective(a,'attack')*k.mult;support.push({type:'manaGain',amount:k.gain})}
 const mods=Y.modifiers(a,i),paid=Y.cost(a,k,i);
 const resonance=pattern?a.slaytiaResonance||0:0;
 const patternTotal=pattern?.reduce((sum,v)=>sum+v,0)||0;
 if(pattern)totals.damage=effective(a,'attack')*(1+resonance/100)*patternTotal/100*(1+.03*stacks);
 totals.damage*=1+mods.damageBonus;
 let elementalSource=resonance?{...a.elemental,elements:{...a.elemental?.elements,'空数':{...a.elemental?.elements?.['空数'],
  elementDamage:(a.elemental?.elements?.['空数']?.elementDamage||0)+10}}}:a.elemental;
 if(r2?.weaponUltimate?.damage===30&&r2.weaponUltimate.ignore===15&&i===3){
  totals.damage*=1.3;
  const own=elementalSource?.elements?.['空数'];
  if(own)elementalSource={...elementalSource,elements:{...elementalSource.elements,
   '空数':{...own,neutralResistance:Math.min(100,own.neutralResistance+15)}}};
 }
 const kind=isProfile?k.effects.find(e=>e.type==='damage')?.element||'':a.elemental?.defaultElement?'innate':'';
 const w=Y.weapon(a,b,i,kind,totals,support.some(e=>e.type==='heal'&&e.amount>0),paid,Math.max(0,k.cooldown-Math.floor(mods.cooldownReduction)));a.weaponState=w.state;
 a.mp=Math.max(0,a.mp-paid);a.hp=Math.max(0,a.hp-totals.hpCost);
 const strikes=pattern?.length??(isProfile?k.hits||1:1);
 let elemental=null,absorbed=0,d=0,executed=0;
 for(let strike=0;strike<strikes&&b.hp>0;strike++){
  executed++;
  const impact=X.settle(pattern?w.damage*pattern[strike]/patternTotal:w.damage/strikes,effective(b,'defense'),elementalSource,b.elemental,kind,n.rng);
  n.rng=impact.seed;
  elemental=elemental?{...elemental,hit:elemental.hit+impact.hit,critical:elemental.critical||impact.critical}:impact;
  const blocked=Math.min(b.shield,impact.hit);
  const dealt=Math.min(b.hp,impact.hit-blocked);
  b.shield-=blocked;b.hp-=dealt;absorbed+=blocked;d+=dealt;
 }
 if(a.slaytiaRifts)a.slaytiaRifts=Object.fromEntries(Object.entries(a.slaytiaRifts)
  .filter(([,mark])=>mark.remaining>1).map(([id,mark])=>[id,{...mark,remaining:mark.remaining-1}]));
 if(pattern){
  if(resonance)a.slaytiaResonance=0;
  if(i===2)a.slaytiaResonance=r2.resonance;
  if(i===3||!b.hp){
   if(b.slaytiaRifts){b.slaytiaRifts={...b.slaytiaRifts};delete b.slaytiaRifts[source]}
  }else b.slaytiaRifts={...marks,[source]:{stacks:Math.min(5,stacks+(i===1?2:1)),remaining:3}};
 }
 a.cd=a.cd.map(v=>Math.max(0,v-1));if(i>=0)a.cd[i]=w.cd;a.cool=a.cd[1];if(!isProfile){if(i===1)a.chain=true;if(i===2)a.chain=false}
 a.buffs=a.buffs.map(x=>({...x,remaining:x.remaining-1})).filter(x=>x.remaining>0);
 const roster=[a,...(side==='ally'?(s.supportRoster||[]).filter(u=>u.id!==a.id&&u.hp>0).map(clone):[])],updates=[],events=[],buffs=[];
 let heal=0,shield=0,recovery=0;
 const energy=(a.synergy?.energyEfficiency??100)/100,healing=1+(a.synergy?.healingBonus??0)/100;
 for(const e of support){
  const targets=e.target==='allAllies'?roster:e.target==='lowestAlly'?[roster.slice().sort((x,y)=>x.hp/x.maxHp-y.hp/y.maxHp||(x.index??0)-(y.index??0))[0]]:[a];
  for(const u of targets){let amount=0;if(e.type==='heal'){amount=Math.min(u.maxHp-u.hp,Math.round(e.amount*healing*w.healMult));u.hp+=amount;heal+=amount}
   else if(e.type==='shield'){amount=Math.min(u.maxHp*10-u.shield,Math.round(e.amount));u.shield+=amount;shield+=amount}
   else if(e.type==='manaGain'){amount=Math.min(u.maxMp-u.mp,e.amount*(e.fixedRecovery?1:energy));u.mp+=amount;recovery+=amount}
   else if(e.type==='buff'){u.buffs=u.buffs.filter(x=>x.stat!==e.stat);u.buffs.push({stat:e.stat,percent:e.percent,remaining:e.duration});amount=e.percent;buffs.push(e.stat)}
   if(amount>0)events.push({id:u.id,name:u.name||'自身',type:e.type,amount})
  }
 }
 const regen=Math.min(a.maxMp-a.mp,((isProfile?s.regen:0)+mods.manaRegen+(i>=0?mods.onCastMana:0)+w.gain)*energy);a.mp+=regen;recovery+=regen;
 for(const u of roster)if(u!==a)updates.push(u);n.supportUpdates=updates;
 a.actions++;a.next+=1000/a.speed;n.turn++;
 n.log.push({side,skill:k.name,hits:pattern?executed:strikes,damage:d,absorbed,elemental:totals.damage>0?elemental:null,heal,shield,manaGain:recovery,hpCost:totals.hpCost,buffs,support:events,cost:paid,triggers:[...(i>=0?mods.names:[]),...w.triggers]});
 if(!b.hp)n.result=side==='ally'?'win':'lose';else if(!a.hp)n.result=side==='ally'?'lose':'win';else if(n.turn>=200)n.result='draw';return n
}
function preview(s,count=8){if(!s||s.result)return [];const a=s.ally,b=s.enemy,intervalA=1000/a.speed,intervalB=1000/b.speed;let ta=a.next,tb=b.next;const result=[];for(let i=0;i<Math.max(0,Math.min(20,Math.floor(Number(count)||0)));i++){if(ta<=tb){result.push('ally');ta+=intervalA}else{result.push('enemy');tb+=intervalB}}return result}
return Object.freeze({skills,create,actor,available,reason,step,damage,preview,cost:(s,i)=>Y.cost(s.ally,s.skillset[i],i)});
});
