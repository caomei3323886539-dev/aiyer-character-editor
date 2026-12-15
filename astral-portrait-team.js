/* APB 0.4: multi-unit scheduler; reuse APB 0.3 single-action settlement. */
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./astral-portrait-combat.js'):root.AstralPortraitCombat);if(typeof module==='object'&&module.exports)module.exports=api;else root.AstralPortraitTeam=api})(globalThis,function(C){
'use strict';
const living=a=>a.filter(u=>u.hp>0);
const compare=(a,b)=>a.next-b.next||(a.side===b.side?a.index-b.index:a.side==='ally'?-1:1);
function next(s){return [...living(s.allies),...living(s.enemies)].sort(compare)[0]}
function enemyTarget(s){return living(s.allies).sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp||a.index-b.index)[0]}
function view(s){const n=next(s);const a=(n?.side==='ally'?n:enemyTarget(s))||s.allies[0],b=(n?.side==='enemy'?n:living(s.enemies).find(u=>u.id===s.target)||living(s.enemies)[0])||s.enemies[0];return {...s,ally:a,enemy:b,profile:a.profile,skillset:a.skillset,regen:a.regen}}
function create(allies,enemies,options={}){if(!Array.isArray(allies)||!Array.isArray(enemies)||allies.length<1||allies.length>3||enemies.length<1||enemies.length>4)throw Error('我方须为1至3人，敌方须为1至4人');const build=(d,index,side)=>{const p=C.create(d.base,d.base,(side==='ally'||d.enemyAI===true)?d.config||null:null,{ally:d.elemental,seed:options.seed});return {...p.ally,id:side+index,side,index,name:String(d.name||side+index),boss:d.boss===true,profile:p.profile,skillset:p.skillset,regen:p.regen}};return view({team:true,allies:allies.map((d,i)=>build(d,i,'ally')),enemies:enemies.map((d,i)=>build(d,i,'enemy')),target:'enemy0',rng:C.create(allies[0].base,enemies[0].base,null,options).rng,turn:0,log:[],result:null})}
function actor(s){return next(s)?.side||'ally'}
function reason(s,i){return C.reason(view(s),i)}
function available(s,i){return reason(s,i)===''}
function enemyAction(s){const v=view(s),b=v.enemy;if(!b.profile)return 0;const q={...v,ally:b,enemy:v.ally,profile:true,skillset:b.skillset,regen:b.regen};const order=b.boss&&b.hp/b.maxHp<=.5?[3,1,0]:[1,0];return order.find(i=>C.available(q,i))??-1}
function step(s,i=0){if(s.result)return s;const v=view(s),who=next(s);if(!who)throw Error('无可行动单位');const target=who.side==='ally'?v.enemy:v.ally;const ai=who.side==='enemy'&&who.profile;const slot=ai?enemyAction(s):i;const p=ai?C.step({...v,ally:v.enemy,enemy:v.ally,profile:true,skillset:v.enemy.skillset,regen:v.enemy.regen,supportRoster:[]},slot):C.step({...v,supportRoster:s.allies},i);const a=ai?p.enemy:p.ally,b=ai?p.ally:p.enemy;const allies=s.allies.map(u=>u.id===a.id?a:(!ai&&p.supportUpdates?.find(x=>x.id===u.id))||u),enemies=s.enemies.map(u=>u.id===b.id?b:u);const result=!living(enemies).length?'win':!living(allies).length?'lose':p.turn>=200?'draw':null;const log=p.log.slice();log[log.length-1]={...log.at(-1),side:who.side,slot:who.side==='enemy'?(ai?slot:0):i,actorId:who.id,actorName:who.name,targetId:target.id,targetName:target.name};return view({...s,allies,enemies,rng:p.rng,turn:p.turn,log,result})}
function order(s,count=8){if(s.result)return [];const queue=[...living(s.allies),...living(s.enemies)].map(u=>({...u})),out=[];for(let i=0;i<Math.max(0,Math.min(20,Math.floor(Number(count)||0)));i++){queue.sort(compare);const u=queue[0];if(!u)break;out.push({id:u.id,side:u.side,name:u.name,index:u.index});u.next+=1000/u.speed}return out}
function preview(s,count){return order(s,count).map(u=>u.side)}
function selectTarget(s,id){if(s.result||actor(s)!=='ally'||!living(s.enemies).some(u=>u.id===id))return s;return view({...s,target:id})}
return Object.freeze({create,actor,reason,available,step,order,preview,selectTarget,enemyAction});
});
