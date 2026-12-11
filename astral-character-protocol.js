/* ACP 0.1 — versioned, lossless single-character interchange. No storage or rendering. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AstralCharacterProtocol=api})(globalThis,function(){
'use strict';
const VERSION='0.1.0',FORMAT='astral-character-pipeline',TYPE='astral-single-character';
const ELEMENTS=Object.freeze(['火','水','风','雷','冰','草','地','光','暗','空数']);
const SLOTS=Object.freeze(['normal','main','derived','ultimate']);
const STATS=Object.freeze(['hp','mp','attack','defense','speed']);
const MAX_BYTES=20*1024*1024;
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
const str=v=>typeof v==='string'?v:'';
const normalElement=v=>{const s=str(v).trim().replace(/元素$/,'');return s==='木'?'草':s};
const number=v=>{if(typeof v!=='number'&&typeof v!=='string'||String(v).trim()==='')return null;const n=Number(v);return Number.isFinite(n)?n:null};
function clone(input){
 let nodes=0,bytes=0;const seen=new WeakSet();
 function walk(x,depth){
  if(++nodes>250000||depth>64)throw Error('ACP 数据结构超过限制');
  if(x===null||typeof x==='boolean')return x;
  if(typeof x==='number'){if(!Number.isFinite(x))throw Error('ACP 不支持非有限数值');return x}
  if(typeof x==='string'){bytes+=x.length;if(bytes>MAX_BYTES)throw Error('ACP 数据过大');return x}
  if(!Array.isArray(x)&&!object(x))throw Error('ACP 仅支持 JSON 数据');
  if(seen.has(x))throw Error('ACP 不支持循环引用');seen.add(x);
  let out;
  if(Array.isArray(x)){out=[];for(let i=0;i<x.length;i++){if(!own(x,i))throw Error('ACP 数组存在空槽');out.push(walk(x[i],depth+1))}}
  else{out={};for(const k of Object.keys(x)){if(['__proto__','constructor','prototype'].includes(k))throw Error('ACP 禁止危险字段：'+k);bytes+=k.length;const d=Object.getOwnPropertyDescriptor(x,k);if(!d||!own(d,'value'))throw Error('ACP 禁止访问器属性');out[k]=walk(d.value,depth+1)}}
  seen.delete(x);return out
 }
 const result=walk(input,0);if(new TextEncoder().encode(JSON.stringify(result)).length>MAX_BYTES)throw Error('ACP 文件超过20 MiB');return result;
}
function validate(c){
 const issues=[],add=(level,code,path,message)=>issues.push({level,code,path,message});
 if(!object(c)){add('error','INVALID_RECORD','$','角色必须为对象');return issues}
 if(typeof c.id!=='string'||!c.id.trim()||c.id.length>160||/[\x00-\x1f\x7f]/.test(c.id))add('error','INVALID_ID','id','角色需要现有且有效的稳定ID');
 if(typeof c.name!=='string')add('error','INVALID_NAME','name','根级姓名必须为字符串，以兼容现有编辑器');
 if(c.characterType!==undefined&&!['general','companion'].includes(c.characterType))add('error','INVALID_TYPE','characterType','未知档案类型');
 for(const k of ['combat','equipment','companionProfile472','worldLore'])if(c[k]!=null&&!object(c[k]))add('error','INVALID_MODULE',k,'模块必须为对象');
 for(const [prefix,p] of [['',c],['companionProfile472.',c.companionProfile472]])if(object(p)){
  if(p.skills!=null&&(!Array.isArray(p.skills)||p.skills.some(x=>!object(x))))add('error','INVALID_SKILLS',prefix+'skills','技能必须为对象数组');
  if(Array.isArray(p.skills)&&p.skills.length>4)add('warning','LEGACY_SKILLS',prefix+'skills','保留旧技能槽；正式战斗前需要确认四技能迁移');
  for(const k of ['custom','gallery'])if(p[k]!=null&&(!Array.isArray(p[k])||p[k].some(x=>!object(x))))add('error','INVALID_LIST',prefix+k,'列表必须为对象数组');
 }
 if(c.characterType==='companion'&&!object(c.companionProfile472))add('warning','MISSING_COMPANION','companionProfile472','伴生器独立资料尚未建立');
 if(c.combat?.numericDesign!=null&&!object(c.combat.numericDesign))add('error','INVALID_MODULE','combat.numericDesign','数值设计必须为对象');
 if(c.combat?.talents!=null&&(!Array.isArray(c.combat.talents)||c.combat.talents.some(x=>!object(x))))add('error','INVALID_TALENTS','combat.talents','天赋必须为对象数组');
 if(c.combat?.talents?.length>4)add('warning','EXTRA_TALENTS','combat.talents','保留额外天赋；正式发布前确认四项专属天赋');
 const profile=c.characterType==='companion'&&object(c.companionProfile472)?c.companionProfile472:c;
 const e=normalElement(profile.element||profile.attribute||profile.elementType||c.element||c.elementAttribute||c.elementType||c.attribute);
 if(!ELEMENTS.includes(e))add('warning','ELEMENT_PENDING','element','元素未设置或未识别，不自动指定');
 if(!str(profile.name||c.name).trim()||str(profile.name||c.name)==='未命名角色')add('warning','NAME_PENDING','name','角色姓名待完善');
 if(!Array.isArray(profile.skills)||profile.skills.length!==4||profile.skills.some(s=>!str(s?.name).trim()||(!str(s?.effect).trim()&&!str(s?.description).trim())))add('warning','SKILLS_PENDING','skills','四技能资料未齐全');
 const design=c.characterType==='companion'?profile.numericDesign840:c.combat?.numericDesign;
 if(!object(design))add('warning','DESIGN_PENDING','numericDesign','个性化数值设计待完善');
 return issues;
}
function assertRecord(c){const issues=validate(c),errors=issues.filter(x=>x.level==='error');if(errors.length)throw Error(errors.map(x=>x.path+'：'+x.message).join('；'));return issues}
function decode(input){
 const x=clone(input);let source,c;
 if(!object(x))throw Error('仅支持单角色JSON，不接受角色数组');
 if(own(x,'acp')){
  if(!object(x.acp)||x.acp.format!==FORMAT||x.acp.schema!==VERSION)throw Error('不支持的 ACP 协议版本');
  if(x.version!==3||x.archiveType!==TYPE||!Array.isArray(x.list)||x.list.length!==1||x.active!==x.list[0]?.id)throw Error('ACP 单角色封装不一致');
  c=x.list[0];source='acp';
 }else if(x.archiveType===TYPE){
  if(!Array.isArray(x.list)||x.list.length!==1||(x.active!=null&&x.active!==x.list[0]?.id))throw Error('单角色导出封装不一致');
  c=x.list[0];source='web-single';
 }else if(own(x,'list')||own(x,'archiveType'))throw Error('不允许将整库档案当作单角色导入');
 else if(own(x,'character')&&own(x,'profile'))throw Error('存在多个角色来源');
 else if(own(x,'character')){c=x.character;source='legacy-character'}
 else if(own(x,'profile')){c=x.profile;source='legacy-profile'}
 else{c=x;source='legacy-record'}
 const issues=assertRecord(c);return {record:c,source,issues};
}
function encode(record){const c=clone(record);assertRecord(c);return {version:3,archiveType:TYPE,acp:{format:FORMAT,schema:VERSION},list:[c],active:c.id}}
function inspect(record){
 const c=clone(record),issues=assertRecord(c),type=c.characterType==='companion'?'companion':'general',p=type==='companion'?(c.companionProfile472||{}):c;
 const design=type==='companion'?p.numericDesign840:c.combat?.numericDesign;
 const role=str(type==='companion'?p.position:p.role);
 const element=normalElement(p.element||p.attribute||p.elementType||c.element||c.elementAttribute||c.elementType||c.attribute);
 const rows=Array.isArray(p.skills)?p.skills:[];
 // Never guess old five-slot mapping; require migration before using slots.
 const skills=SLOTS.map((slot,i)=>({slot,record:rows.length<=4?(rows[i]||null):null}));
 const combat=c.combat||{},stats=Object.fromEntries(STATS.map(k=>[k,{base:number(design?.stats?.[k]?.base),storedTotal:type==='general'?number(combat.baseAttributes?.[k]?.total??combat[k]):null}]));
 return {schema:VERSION,id:c.id,type,identity:{name:str(p.name||c.name),race:str(p.race),affiliation:str(p.affiliation),element:ELEMENTS.includes(element)?element:null,role,position:str(p.profilePosition)},skills,stats,level:number(type==='companion'?p.level:combat.level),numericDesign:design||null,talents:type==='general'?(combat.talents||[]):[],racialTalent:{name:str(p.talentName),effect:str(p.talentEffect||p.talentFree)},equipment:c.equipment||null,art:{portrait:!!(p.portrait&&!p.astralPortraitRemoved),galleryCount:Array.isArray(c.gallery)?c.gallery.length:0},issues,readyForExchange:true,readyForBattle: false};
}
return Object.freeze({VERSION,FORMAT,ELEMENTS,SLOTS,STATS,decode,encode,inspect,validate});
});
