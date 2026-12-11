/* ACP 0.5: self-contained local package and guarded Android archive registration. */
(function(root,factory){
 const node=typeof module==='object'&&module.exports;
 const api=factory(node?require('./astral-character-protocol.js'):root.AstralCharacterProtocol,node?require('./astral-character-resources.js'):root.AstralCharacterResources,node?require('./astral-character-express.js'):root.AstralCharacterExpress);
 if(node)module.exports=api;else root.AstralCharacterDeployer=api;
})(globalThis,function(P,R,X){
'use strict';
const FORMAT='astral-character-package',SCHEMA=1,VERSION='0.5.0',BUILD=153,MAX_BYTES=20*1024*1024,KEY='aiyer_character_editor_v2',REG='acpDeploymentV1';
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,ks)=>object(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const bytes=x=>new TextEncoder().encode(JSON.stringify(x));
const hash=x=>R.sha256(bytes(x));
const validHash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const idOk=x=>typeof x==='string'&&x.trim()!==''&&x.length<=160&&!/[\x00-\x1f\x7f]/.test(x);
const revOk=x=>Number.isSafeInteger(x)&&x>=1&&x<=2147483647;
const clone=x=>JSON.parse(JSON.stringify(x));
const verified=new WeakMap(),plans=new WeakMap();
function assertSize(x){if(bytes(x).length>MAX_BYTES)throw Error('角色包超过20 MiB');}
function header(m){
 if(!exact(m,['format','schema','producer','minAndroidBuild','characterId','resourceId','revision','archiveSha256','portraitSha256','portraitBytes'])||m.format!==FORMAT||m.schema!==SCHEMA||m.producer!==VERSION||m.minAndroidBuild!==BUILD||!idOk(m.characterId)||typeof m.resourceId!=='string'||!/^c-[a-f0-9]{64}$/.test(m.resourceId)||!revOk(m.revision)||!validHash(m.archiveSha256)||!validHash(m.portraitSha256)||!Number.isSafeInteger(m.portraitBytes)||m.portraitBytes<12||m.portraitBytes>8*1024*1024)throw Error('角色包清单无效或版本不兼容');
}
async function create(input,revision,options){
 if(!revOk(revision))throw Error('角色版本必须为正整数');
 const r=await X.prepare(input,options);
 if(!r.report.readyForTrial)throw Error('存在战斗预检阻断项，请修复后再生成实装包；草稿可继续导出ACP JSON');
 const m={format:FORMAT,schema:SCHEMA,producer:VERSION,minAndroidBuild:BUILD,characterId:r.report.characterId,resourceId:r.report.resourceId,revision,archiveSha256:r.report.archiveSha256,portraitSha256:r.report.artwork.sha256,portraitBytes:r.report.artwork.size};
 const pkg={manifest:m,character:r.pack};header(m);assertSize(pkg);return pkg;
}
async function verify(input,options){
 // Clone the entire JSON input before asynchronous digest work. P.decode independently checks the archive.
 if(!exact(input,['manifest','character']))throw Error('不是ACP独立角色包');
 assertSize(input);const pkg=clone(input),m=pkg.manifest;header(m);
 const decoded=P.decode(pkg.character);if(decoded.source!=='acp'||decoded.record.id!==m.characterId||m.resourceId!==await R.resourceId(m.characterId))throw Error('角色包身份不一致');
 if(await hash(pkg.character)!==m.archiveSha256)throw Error('角色档案完整性校验失败');
 const r=await X.prepare(pkg.character,{probe:options?.probe,settlement:options?.settlement});
 if(r.report.archiveSha256!==m.archiveSha256||r.report.artwork.sha256!==m.portraitSha256||r.report.artwork.size!==m.portraitBytes)throw Error('立绘或标准档案与清单不一致');
 if(!r.report.readyForTrial)throw Error('本客户端重新预检未通过：'+r.report.issues.filter(x=>x.level==='error').map(x=>x.message).join('；').slice(0,500));
 const record=P.decode(r.pack).record;
 const result=Object.freeze({characterId:m.characterId,name:r.report.identity.name,revision:m.revision,resourceId:m.resourceId,report:r.report});
 verified.set(result,{record,manifest:m,recordSha256:await hash(record)});
 return result;
}
function metaEntry(x){return exact(x,['id','revision','archiveSha256','recordSha256'])&&idOk(x.id)&&revOk(x.revision)&&validHash(x.archiveSha256)&&validHash(x.recordSha256)}
function read(raw){
 const d=raw===null?{list:[],active:''}:JSON.parse(raw);
 if(!object(d)||!Array.isArray(d.list)||d.list.some(x=>!object(x)||!idOk(x.id))||new Set(d.list.map(x=>x.id)).size!==d.list.length)throw Error('本地档案异常，禁止覆盖');
 if(!Object.hasOwn(d,REG))d[REG]={schema:1,versions:[],undo:null};
 const a=d[REG];if(!exact(a,['schema','versions','undo'])||a.schema!==1||!Array.isArray(a.versions)||a.versions.length>1000||a.versions.some(x=>!metaEntry(x))||new Set(a.versions.map(x=>x.id)).size!==a.versions.length)throw Error('本地ACP版本记录异常，禁止覆盖');
 if(a.undo!==null){const u=a.undo;
  if(!exact(u,['id','installedSha256','previous','previousVersion','previousActive'])||!idOk(u.id)||!validHash(u.installedSha256)||typeof u.previousActive!=='string'||(u.previous!==null&&(!object(u.previous)||u.previous.id!==u.id))||(u.previousVersion!==null&&(!metaEntry(u.previousVersion)||u.previousVersion.id!==u.id)))throw Error('本地ACP撤销记录异常，禁止覆盖');
 }
 return d;
}
function plan(storage,raw,next,details){
 const ticket=Object.freeze(details);plans.set(ticket,{storage,raw,next});return ticket
}
async function reviewInstall(storage,receipt){
 const v=verified.get(receipt);if(!v)throw Error('必须先校验角色包');
 const raw=storage.getItem(KEY),d=read(raw),a=d[REG],m=v.manifest,i=d.list.findIndex(x=>x.id===m.characterId),j=a.versions.findIndex(x=>x.id===m.characterId);
 const previous=i<0?null:d.list[i],previousVersion=j<0?null:a.versions[j];
 if(previous&&(previous.characterType==='companion')!==(v.record.characterType==='companion'))throw Error('禁止跨档案类型覆盖');
 if(previous&&previousVersion&&m.revision<=previousVersion.revision){
  if(m.revision===previousVersion.revision&&m.archiveSha256===previousVersion.archiveSha256&&await hash(previous)===v.recordSha256)return Object.freeze({action:'unchanged',characterId:m.characterId,name:receipt.name,revision:m.revision});
  throw Error('版本不高于已安装版本，或同版本本地档案已变更；请提高资源版本');
 }
 const e={id:m.characterId,revision:m.revision,archiveSha256:m.archiveSha256,recordSha256:v.recordSha256};
 // One global undo slot. Snapshot and new record share the same storage write.
 a.undo={id:m.characterId,installedSha256:v.recordSha256,previous,previousVersion,previousActive:typeof d.active==='string'?d.active:''};
 if(i<0)d.list.push(clone(v.record));else d.list[i]=clone(v.record);
 if(j<0)a.versions.push(e);else a.versions[j]=e;
 if(a.versions.length>1000)throw Error('ACP版本记录达到上限');
 d.active=m.characterId;
 return plan(storage,raw,d,{action:i<0?'install':'update',characterId:m.characterId,name:receipt.name,revision:m.revision,previousRevision:previousVersion?.revision??null,previousName:previous?.companionProfile472?.name||previous?.name||'',replacesPreviousUndo:!!(raw!==null&&JSON.parse(raw)?.[REG]?.undo)});
}
// Convert validated JSON to the existing, transactional ACP install plan without a file round trip.
async function prepareQuick(storage,input,options){
 const r=await X.prepare(input,options),report=r.report;
 if(!report.readyForTrial)return {report,kind:'blocked'};
 const record=P.decode(r.pack).record,raw=storage.getItem(KEY),d=read(raw);
 if(d.list.some(c=>c.id===record.id)||d[REG].versions.some(e=>e.id===record.id))return {report,record,kind:'existing'};
 const receipt=Object.freeze({name:report.identity.name});
 verified.set(receipt,{record,manifest:{characterId:record.id,revision:1,archiveSha256:report.archiveSha256},recordSha256:await hash(record)});
 const ticket=await reviewInstall(storage,receipt);
 // A newly written same-ID record must never be silently overwritten by the quick path.
 if(ticket.action!=='install'||storage.getItem(KEY)!==raw)throw Error('档案在预检期间发生变化，请重新预检');
 return {report,record,kind:'new',ticket};
}
async function reviewRollback(storage){
 const raw=storage.getItem(KEY),d=read(raw),a=d[REG],u=a.undo;if(!u)throw Error('没有可撤销的ACP实装');
 const i=d.list.findIndex(x=>x.id===u.id),j=a.versions.findIndex(x=>x.id===u.id);
 if(i<0||j<0||a.versions[j].recordSha256!==u.installedSha256||await hash(d.list[i])!==u.installedSha256)throw Error('实装后角色已被修改或删除，禁止自动撤销；请手动处理');
 const name=d.list[i].companionProfile472?.name||d.list[i].name||u.id;
 if(u.previous)d.list[i]=u.previous;else d.list.splice(i,1);
 if(u.previousVersion)a.versions[j]=u.previousVersion;else a.versions.splice(j,1);
 if(d.active===u.id){d.active=d.list.some(c=>c.id===u.previousActive)?u.previousActive:d.list[0]?.id||''}
 a.undo=null;
 return plan(storage,raw,d,{action:'rollback',characterId:u.id,name,restoresPrevious:!!u.previous});
}
function commit(ticket){
 const p=plans.get(ticket);if(!p)throw Error('操作未经预览、已经完成或无须更新');
 if(p.storage.getItem(KEY)!==p.raw)throw Error('档案在确认期间发生变化，请重新预检');
 // setItem either writes the complete JSON or throws; do not clear or write another key.
 p.storage.setItem(KEY,JSON.stringify(p.next));plans.delete(ticket);
 return {action:ticket.action,active:p.next.active,listCount:p.next.list.length};
}
return Object.freeze({FORMAT,SCHEMA,VERSION,BUILD,MAX_BYTES,KEY,create,verify,reviewInstall,prepareQuick,reviewRollback,commit});
});