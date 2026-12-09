/* APB 0.5.0 — deterministic training / profile combat. No save writes. */
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./astral-portrait-elements.js'):root.AstralPortraitElements);if(typeof module==='object'&&module.exports)module.exports=api;else root.AstralPortraitCombat=api})(globalThis,function(X){
'use strict';
const skills=Object.freeze([Object.freeze({name:'普通攻击',cost:0,mult:1,gain:15,cooldown:0}),Object.freeze({name:'主力技能',cost:25,mult:2.5,gain:0,cooldown:2}),Object.freeze({name:'衍生技能',cost:15,mult:1.8,gain:0,cooldown:0}),Object.freeze({name:'绝招',cost:60,mult:4.5,gain:0,cooldown:0})]);
function unit(x,full=false){const out={};for(const k of ['hp','mp','attack','defense','speed']){const raw=x[k],n=Number(raw);if(!['string','number'].includes(typeof raw)||String(raw).trim()===''||!Number.isFinite(n)||n<0||n>1e12||(['hp','attack','speed'].includes(k)&&n<=0))throw Error('无效战斗属性：'+k);out[k]=n}return {...out,maxHp:out.hp,maxMp:out.mp,mp:full?out.mp:Math.min(out.mp,60),next:1000/out.speed,cool:0,chain:false,cd:[0,0,0,0],actions:0,shield:0,buffs:[]}}
function create(a,b,config=null,options={}){const ally=unit(a,!!config),enemy=unit(b);ally.elemental=X.normalize(options.ally);enemy.elemental=X.normalize(options.enemy);return {ally,enemy,rng:X.seed(options.seed),profile:!!config,skillset:config?JSON.parse(JSON.stringify(config.skills)):skills,regen:config?.regen||0,turn:0,log:[],result:null}}
function actor(s){return s.ally.next<=s.enemy.next?'ally':'enemy'}
function effective(u,k){return u[k]*(1+u.buffs.filter(b=>b.stat===k).reduce((v,b)=>v+b.percent/100,0))}
function value(a,e){if(e.value!==undefined)return e.value;const n=e.stat==='hp'?a.maxHp:e.stat==='mp'?a.maxMp:effective(a,e.stat);return n*e.percent/100}
function rawDamage(raw,b){return raw>0?Math.max(1,Math.round(raw*1000/(1000+effective(b,'defense')))):0}
function damage(a,b,m){return rawDamage(effective(a,'attack')*m,b)}
function reason(s,i){if(!s||s.result)return '战斗未开始或已结束';if(actor(s)!=='ally')return '等待敌方行动';if(i===-1)return s.profile?'':'训练模式不可待机';const k=s.skillset[i],a=s.ally;if(!Number.isInteger(i)||!k)return '无效技能';if(k.enabled===false)return k.issues.join('；');if(a.cd[i]>0)return '冷却 '+a.cd[i]+' 行动';if(!s.profile&&i===2&&!a.chain)return '等待衍生条件';if(s.profile&&a.actions+1<k.minAction)return '第 '+k.minAction+' 次自身行动开放';if(a.mp<k.cost)return '魔力不足';if(s.profile){const hp=k.effects.filter(e=>e.type==='hpCost').reduce((v,e)=>v+value(a,e),0);if(hp>=a.hp)return '生命不足'}return ''}
function available(s,i){return reason(s,i)===''}
function step(s,i=0){if(s.result)return s;const side=actor(s),other=side==='ally'?'enemy':'ally';if(side==='ally'&&!available(s,i))throw Error(reason(s,i));if(side==='enemy')i=0;
 const clone=u=>({...u,cd:u.cd.slice(),buffs:u.buffs.map(x=>({...x}))}),n={...s,ally:clone(s.ally),enemy:clone(s.enemy),log:s.log.slice(-29)},a=n[side],b=n[other],isProfile=s.profile&&side==='ally',k=i===-1?{name:'待机',cost:0,cooldown:0,effects:[]}:isProfile?s.skillset[i]:skills[i];
 const totals={damage:0,heal:0,shield:0,manaGain:0,hpCost:0},buffs=[];
 if(isProfile){for(const e of k.effects){if(e.type==='buff')buffs.push({...e});else totals[e.type]+=Math.max(0,value(a,e))}}else{totals.damage=effective(a,'attack')*k.mult;totals.manaGain=k.gain}
 a.mp=Math.max(0,a.mp-k.cost);a.hp=Math.max(0,a.hp-totals.hpCost);
 const kind=isProfile?k.effects.find(e=>e.type==='damage')?.element||'':a.elemental?.defaultElement?'innate':'';const elemental=X.settle(totals.damage,effective(b,'defense'),a.elemental,b.elemental,kind,n.rng);n.rng=elemental.seed;const hit=elemental.hit,absorbed=Math.min(b.shield,hit),d=Math.min(b.hp,hit-absorbed);b.shield-=absorbed;b.hp=Math.max(0,b.hp-d);
 const heal=Math.min(a.maxHp-a.hp,Math.round(totals.heal));a.hp+=heal;const shield=Math.min(a.maxHp*10-a.shield,Math.round(totals.shield));a.shield+=shield;
 const recovery=Math.min(a.maxMp-a.mp,totals.manaGain+(isProfile?s.regen:0));a.mp+=recovery;
 a.cd=a.cd.map(v=>Math.max(0,v-1));if(i>=0)a.cd[i]=k.cooldown;a.cool=a.cd[1];if(!isProfile){if(i===1)a.chain=true;if(i===2)a.chain=false}
 a.buffs=a.buffs.map(x=>({...x,remaining:x.remaining-1})).filter(x=>x.remaining>0);for(const e of buffs){a.buffs=a.buffs.filter(x=>x.stat!==e.stat);a.buffs.push({stat:e.stat,percent:e.percent,remaining:e.duration})}
 a.actions++;a.next+=1000/a.speed;n.turn++;
 n.log.push({side,skill:k.name,damage:d,absorbed,elemental:totals.damage>0?elemental:null,heal,shield,manaGain:recovery,hpCost:totals.hpCost,buffs:buffs.map(e=>e.stat)});
 if(!b.hp)n.result=side==='ally'?'win':'lose';else if(!a.hp)n.result=side==='ally'?'lose':'win';else if(n.turn>=200)n.result='draw';return n
}
function preview(s,count=8){if(!s||s.result)return [];const a=s.ally,b=s.enemy,intervalA=1000/a.speed,intervalB=1000/b.speed;let ta=a.next,tb=b.next;const result=[];for(let i=0;i<Math.max(0,Math.min(20,Math.floor(Number(count)||0)));i++){if(ta<=tb){result.push('ally');ta+=intervalA}else{result.push('enemy');tb+=intervalB}}return result}
return Object.freeze({skills,create,actor,available,reason,step,damage,preview});
});
