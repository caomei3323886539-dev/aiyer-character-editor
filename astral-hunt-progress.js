/* APB 0.9: independent local hunt progression, no archive or wallet writes. */
(function(root,factory){const a=factory();if(typeof module==='object'&&module.exports)module.exports=a;else root.AstralHuntProgress=a})(typeof window==='object'?window:globalThis,function(){
'use strict';
const KEY='astral_hunt_progress_v1';
const freeze=x=>{if(x&&typeof x==='object'&&!Object.isFrozen(x)){Object.values(x).forEach(freeze);Object.freeze(x)}return x};
const enemy=(name,hp,attack,defense,speed,boss=false)=>({name,base:{hp,mp:100,attack,defense,speed},element:'冰',resistance:[['冰',25],['火',-15]],boss});
const STAGES=freeze([
{id:'01-01',title:'星桥演练',detail:'模拟作战 · 基础指令',requires:null,training:true,reward:0,intel:{level:1,recommended:'火',enemy:'冰',resistance:[['冰',25],['火',-15]]},enemies:[enemy('训练魔物',7000,650,250,95)]},
{id:'01-02',title:'晶骸回廊',detail:'进阶演练 · 双目标',requires:'01-01',training:false,reward:2,intel:{level:5,recommended:'火',enemy:'冰',resistance:[['冰',25],['火',-15]]},enemies:[enemy('晶骸守卫 A',9000,800,300,100),enemy('晶骸守卫 B',6500,950,200,115)]},
{id:'01-03',title:'星轨守门',detail:'首领演练 · 阶段技能',requires:'01-02',training:false,reward:5,intel:{level:10,recommended:'火',enemy:'冰',resistance:[['冰',25],['火',-15]]},enemies:[enemy('星轨守门者',22000,1150,450,105,true)]}
]);
const find=id=>STAGES.find(s=>s.id===id);
const initial=()=>({schema:1,clears:{},history:[]});
function validate(x){if(x?.schema!==1||!x.clears||typeof x.clears!=='object'||Array.isArray(x.clears)||!Array.isArray(x.history)||x.history.length>30)throw Error('讨伐记录格式无效');const clears={};for(const [id,r] of Object.entries(x.clears)){const stage=find(id);if(!stage||!Number.isInteger(r?.bestTurns)||r.bestTurns<1||r.bestTurns>200||typeof r.at!=='string')throw Error('讨伐通关记录无效');clears[id]={bestTurns:r.bestTurns,at:r.at};}if(STAGES.some(s=>clears[s.id]&&s.requires&&!clears[s.requires]))throw Error('讨伐解锁记录不一致');const history=x.history.map(r=>{if(!find(r?.stage)||!['win','lose','draw'].includes(r.result)||!Number.isInteger(r.turns)||r.turns<1||r.turns>200||typeof r.at!=='string'||typeof r.attempt!=='string'||!r.attempt||r.attempt.length>160)throw Error('讨伐历史无效');return {stage:r.stage,result:r.result,turns:r.turns,at:r.at,attempt:r.attempt}});return {schema:1,clears,history}}
function read(storage){const raw=storage.getItem(KEY);return raw===null?initial():validate(JSON.parse(raw))}
function open(id,p){const s=find(id);return !!s&&(!s.requires||Object.hasOwn(p.clears,s.requires))}
function total(p){return STAGES.reduce((n,s)=>n+(Object.hasOwn(p.clears,s.id)?s.reward:0),0)}
function record(p,{stage:id,result,turns,attempt,at,demo=false}){p=validate(p);const s=find(id);if(!s||!open(id,p)||!['win','lose','draw'].includes(result)||!Number.isInteger(turns)||turns<1||turns>200||typeof attempt!=='string'||!attempt||attempt.length>160||typeof at!=='string'||(demo&&!s.training))throw Error('无效讨伐结算');if(p.history.some(r=>r.attempt===attempt))return {progress:p,reward:0,duplicate:true,first:false};const first=result==='win'&&!Object.hasOwn(p.clears,id);if(result==='win'){const old=p.clears[id];p.clears[id]={bestTurns:Math.min(turns,old?.bestTurns??turns),at:old?.at??at}}p.history=[{stage:id,result,turns,attempt,at},...p.history].slice(0,30);return {progress:p,reward:first?s.reward:0,duplicate:false,first}}
function save(storage,input){const r=record(read(storage),input);if(!r.duplicate)storage.setItem(KEY,JSON.stringify(r.progress));return r}
// One immutable completion receipt per attempt. Failures remain explicitly retryable.
function receipt(writer,attempt){let payload=null,answer=null,error=null,done=false;
 function submit(result){if(done)return status();if(!payload){if(!result||!['win','lose','draw'].includes(result.result)||!Number.isInteger(result.turns)||result.turns<1||result.turns>200)throw Error('战斗尚未完成');payload=Object.freeze({result:result.result,turns:result.turns,attempt,at:result.at});}
  if(!error&&result&&payload.result!==result.result)throw Error('结算结果不一致');
  try{answer=writer(payload);done=true;error=null}catch(e){error=String(e?.message||e);answer=null}return status()}
 function status(){return {done,error,answer,payload}}
 return Object.freeze({submit,status,retry:()=>payload?submit(payload):status()})
}
return Object.freeze({KEY,STAGES,initial,read,open,total,record,save,find,receipt});
});
