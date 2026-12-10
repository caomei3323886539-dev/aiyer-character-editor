// Only an offline projection. This module cannot produce a signable release package.
import {createHash} from 'node:crypto';
import {readFile,stat} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {settlement} from './archive-review.mjs';

const require=createRequire(import.meta.url);
const Skills=require('../../astral-portrait-skills.js'), Elements=require('../../astral-portrait-elements.js');
const keys=['hp','mp','attack','defense','speed'];
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const finite=x=>['number','string'].includes(typeof x)&&String(x).trim()!==''&&Number.isFinite(Number(x));
const fail=m=>{throw Error('伴生器候选：'+m)};
const copy=x=>structuredClone(x);
const pick=(obj,list)=>Object.fromEntries(list.filter(key=>Object.hasOwn(obj,key)).map(key=>[key,copy(obj[key])]));
const plain=x=>typeof x==='string'?x.trim():'';
const has=x=>Object.values(x??{}).some(v=>v!=null&&v!==''&&Number(v)!==0);
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const numeric=row=>Object.fromEntries(keys.map(k=>[k,Number(row[k])]));
const delta=(a,b)=>Object.fromEntries(keys.map(k=>[k,Number((a[k]-b[k]).toFixed(2))]));

function unwrap(input){
 if(!object(input))fail('需要单份 JSON 档案');
 if(Object.hasOwn(input,'list')){
  if(input.archiveType!=='astral-single-character'||!Array.isArray(input.list)||input.list.length!==1)fail('只接受单角色导出');
  return input.list[0];
 }
 return input;
}
export async function assessCompanionCandidate(input){
 const c=unwrap(input);
 if(!object(c)||c.characterType!=='companion'||!object(c.companionProfile472))fail('不是支持的伴生器档案');
 const p=c.companionProfile472,n=c.combat?.numericDesign;
 const identity={name:plain(p.name),race:plain(p.race),element:Elements.element(c.element),role:plain(p.position)};
 if(!identity.name||!identity.race||!identity.element||!['输出','坦克','辅助','治疗','召唤'].includes(identity.role))fail('独立档案身份不完整');
 if(!finite(c.combat?.level)||Number(c.combat.level)!==1||!finite(n?.previewStage)||Number(n.previewStage)!==0)fail('只审核明确的 1 级、0 突破档案');
 if(!Array.isArray(p.skills)||p.skills.length!==4)fail('需要四个原始技能槽');
 const rawBase={},recordedGrowth={};
 for(const k of keys){
  const own=p.numericDesign840?.stats?.[k]?.base,shared=n?.stats?.[k]?.base;
  if(!finite(own)||!Number.isSafeInteger(Number(own))||Number(own)<0||(['hp','attack','speed'].includes(k)&&Number(own)===0))fail('缺少原始基值 '+k);
  if(!finite(shared)||Number(shared)!==Number(own))fail('两份原始五维不一致 '+k);
  rawBase[k]=Number(own);
  const step=n?.stats?.[k]?.perLevel;
  if(finite(step))recordedGrowth[k]=Number(step);
 }
 const engine=await settlement(),e=c.equipment??{};
 const active={weapon:object(e.exclusive)&&Object.keys(e.exclusive).length>0&&e.exclusive.equipped!==false,contract:has(e.ownerContractBonus2128),magic:Object.values(e.magicGear?.items??{}).some(x=>object(x)&&x.equipped!==false&&x.activeSlot330!==-1),talent:(c.combat?.talents??[]).some(t=>t?.active===true)};
 // A fresh whitelist projection, never the existing totals, export metadata, lore, images, or skills descriptions in the report.
 const skillInputs=p.skills.map(s=>object(s)?pick(s,['name','cost','cooldown','effect','description','level']):{});
 function projection(name){
  const projected={characterType:'companion',element:identity.element,companionProfile472:{race:identity.race,skills:skillInputs},combat:{level:1,numericDesign:{previewStage:0,stats:Object.fromEntries(keys.map(k=>[k,{base:rawBase[k]}]))}},equipment:{}};
  const put=k=>{if(Object.hasOwn(e,k))projected.equipment[k]=copy(e[k])};
  if(name==='weapon'||name==='all')put('exclusive');
  if(name==='contract'||name==='all')put('ownerContractBonus2128');
  if(name==='magic'||name==='all')put('magicGear');
  if(name==='talent'||name==='all')projected.combat.talents=copy(c.combat.talents??[]);
  return projected;
 }
 const bareModel=projection('bare'),bareSnapshot=engine.snapshot(bareModel),bare=numeric(bareSnapshot.base);
 const projections={};let combined;
 for(const name of ['weapon','contract','magic','talent','all']){
  const s=engine.snapshot(projection(name)),stats=numeric(s.base);if(name==='all')combined=s;
  projections[name]={stats,deltaFromBare:delta(stats,bare),advancedDeltaFromBare:Object.fromEntries(Object.entries(s.advanced).map(([k,v])=>[k,Number((v-bareSnapshot.advanced[k]).toFixed(6))]).filter(([,v])=>v!==0)),skillLevels:s.skills.map(x=>x.total)};
 }
 const native=engine.snapshot(c),nativeBase=numeric(native.base);
 const parity=keys.every(k=>nativeBase[k]===projections.all.stats[k])&&['advanced','skills','otherElements'].every(k=>JSON.stringify(native[k])===JSON.stringify(combined[k]));
 const skills=Skills.compile(bareModel,bareSnapshot).skills.map(s=>({slot:s.slot,name:s.name,executable:s.enabled}));
 const blockers=['伴生器成长、技能槽顺序与原始效果需要明确审核；未使用数值草案替换'];
 if(!parity)blockers.push('白名单重算与原档实际结算不一致');
 if(Object.values(active).some(Boolean))blockers.push('装备与天赋加成仅拆分展示，不纳入裸装候选');
 if(skills.some(s=>!s.executable))blockers.push('存在不能由战斗引擎执行的原始技能');
 if(plain(p.talentEffect)||plain(p.talentFree))blockers.push('伴生器固有天赋文本尚未绑定可执行规则');
 return {status:'offline_review_only',productionReady:false,sourceDigest:digest(c),identity,rawBase,recordedGrowth,bare,active,projections,nativeBase,parity,skills,blockers};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{
  if(process.argv.length!==3)fail('用法：node companion-candidate.mjs 单角色导出.json');
  const f=process.argv[2],s=await stat(f);
  if(!s.isFile()||s.size<1||s.size>20*1024*1024)fail('输入应为小于 20 MiB 的档案文件');
  const bytes=await readFile(f);if(bytes.length>20*1024*1024)fail('输入过大');
  console.log(JSON.stringify(await assessCompanionCandidate(JSON.parse(bytes.toString('utf8'))),null,2));
 }catch(e){console.error(e instanceof SyntaxError?'伴生器候选：JSON 格式无效':e.message);process.exitCode=1}
}
