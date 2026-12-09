/* APB 0.2.0 — deterministic, isolated training combat. No save writes. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AstralPortraitCombat=api})(globalThis,function(){
'use strict';
const skills=Object.freeze([Object.freeze({name:'普通攻击',cost:0,mult:1,gain:15}),Object.freeze({name:'主力技能',cost:25,mult:2.5,gain:0}),Object.freeze({name:'衍生技能',cost:15,mult:1.8,gain:0}),Object.freeze({name:'绝招',cost:60,mult:4.5,gain:0})]);
function unit(x){const out={};for(const k of ['hp','mp','attack','defense','speed']){const raw=x[k],n=Number(raw);if(raw==null||String(raw).trim()===''||!Number.isFinite(n)||n<0||(['hp','attack','speed'].includes(k)&&n<=0))throw Error('无效战斗属性：'+k);out[k]=n}return {...out,maxHp:out.hp,maxMp:out.mp,mp:Math.min(out.mp,60),next:1000/out.speed,cool:0,chain:false}}
function create(a,b){return {ally:unit(a),enemy:unit(b),turn:0,log:[],result:null}}
function actor(s){return s.ally.next<=s.enemy.next?'ally':'enemy'}
function available(s,i){if(s.result||actor(s)!=='ally'||!Number.isInteger(i)||!skills[i])return false;const a=s.ally;return a.mp>=skills[i].cost&&(i!==1||a.cool===0)&&(i!==2||a.chain)}
function damage(a,b,m){return Math.max(1,Math.round(a.attack*m*1000/(1000+b.defense)))}
function step(s,i=0){if(s.result)return s;const side=actor(s),other=side==='ally'?'enemy':'ally';if(side==='ally'&&!available(s,i))throw Error('当前技能不可用');if(side==='enemy')i=0;const n={...s,ally:{...s.ally},enemy:{...s.enemy},log:s.log.slice(-29)},a=n[side],b=n[other],k=skills[i],d=damage(a,b,k.mult);a.mp=Math.min(a.maxMp,a.mp-k.cost+k.gain);a.cool=i===1?2:Math.max(0,a.cool-1);if(i===1)a.chain=true;if(i===2)a.chain=false;b.hp=Math.max(0,b.hp-d);a.next+=1000/a.speed;n.turn++;n.log.push({side,skill:k.name,damage:d});if(!b.hp)n.result=side==='ally'?'win':'lose';else if(n.turn>=200)n.result='draw';return n}
// Project the next actions, ignoring future damage and skill effects.
function preview(s,count=8){if(!s||s.result)return [];const a=s.ally,b=s.enemy,intervalA=1000/a.speed,intervalB=1000/b.speed;let ta=a.next,tb=b.next;const result=[];for(let i=0;i<Math.max(0,Math.min(20,Math.floor(Number(count)||0)));i++){if(ta<=tb){result.push('ally');ta+=intervalA}else{result.push('enemy');tb+=intervalB}}return result}
return Object.freeze({skills,create,actor,available,step,damage,preview});
});
