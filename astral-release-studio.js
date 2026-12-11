/* Astral Release Studio 0.9 — local review only, never an issuer. */
(function(root,factory){const n=typeof module==='object'&&module.exports;const api=factory(n?require('./astral-equipment-package.js'):root.AstralEquipmentPackage,n?require('./astral-character-deployer.js'):root.AstralCharacterDeployer,n?require('./astral-equipment-studio.js'):root.AstralEquipmentStudio,n?require('./astral-equipment-update.js'):root.AstralEquipmentUpdate);if(n)module.exports=api;else root.AstralReleaseStudio=api})(globalThis,function(E,C,S,U){
'use strict';
const MAX=20*1024*1024,MAX_HISTORY=50,sha=/^[a-f0-9]{64}$/,fail=m=>{throw Error(m)},enc=s=>new TextEncoder().encode(s),dec=b=>new TextDecoder('utf-8',{fatal:true}).decode(b),hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
function raw(b,max=MAX){if(!(b instanceof Uint8Array)||!b.length||b.length>max)fail('文件大小超限');return b.slice()}
const parse=(b,max)=>JSON.parse(dec(raw(b,max)));
const receipts=new WeakMap(),reports=new WeakMap();
async function inspect(bytes,options={}){
 const b=raw(bytes),p=parse(b),m=p?.manifest;let v,kind,id,summary,preview=null;
 if(m?.format===E.FORMAT){if(b.length>E.MAX_BYTES)fail('装备包超过2 MiB');v=await E.verify(p,{probe:options.equipmentProbe});kind=v.type;id=v.id;preview=S.preview(p.design);summary={name:v.name,revision:v.revision,slot:v.slot,minimumBuild:m.minAndroidBuild,art:!!p.design.art}}
 else if(m?.format===C.FORMAT){v=await C.verify(p,{probe:options.characterProbe,settlement:options.settlement});kind='character';id=v.characterId;summary={name:v.name,revision:v.revision,slot:null,minimumBuild:m.minAndroidBuild,art:true};preview={readyForTrial:v.report.readyForTrial,issues:v.report.issues.map(x=>({level:x.level,message:x.message}))}}
 else fail('请选择已生成的 ACP 或 AEL 发行包；原始档案请先进入设计工具。');
 const r=Object.freeze({kind,id,...summary,bytes:b.length,packageSha256:await hash(b),status:'local_integrity_verified',productionMutation:false});receipts.set(r,{b,p,preview});return r
}
function preview(r){const x=receipts.get(r);if(!x)fail('请先预检发行包');return structuredClone(x.preview)}
async function verifyEquipmentSignature(r,{envelopeBytes,signatureBytes,publicKeySpki,expectedFingerprint}){
 const x=receipts.get(r);if(!x||r.kind==='character')fail('仅支持装备候选签名；角色官方签名仍由原有双签名工作台验证');
 if(typeof expectedFingerprint!=='string'||!sha.test(expectedFingerprint))fail('请输入独立核实的公钥指纹');
 const kb=raw(publicKeySpki,4096),b=raw(envelopeBytes,16384),sig=raw(signatureBytes,1024);if(await hash(kb)!==expectedFingerprint)fail('公钥指纹不符');
 const key=await crypto.subtle.importKey('spki',kb,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);if(key.algorithm.modulusLength<2048||key.algorithm.modulusLength>8192||sig.length!==key.algorithm.modulusLength/8||!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,sig,b))fail('签名无效');
 const e=parse(b,16384),m=x.p.manifest;
 if(!exact(e,['policy','equipmentId','type','slot','expectedRevision','sourceCommit','approvalId','actor','ciRunId','expiresAt','reason','revision','packageSha256','designSha256','minAndroidBuild','authorityKeyFingerprint'])||dec(b)!==U.canonical(e)||e.policy!=='astral-official-equipment-release-v1'||e.equipmentId!==r.id||e.type!==r.kind||e.slot!==r.slot||e.revision!==r.revision||e.expectedRevision!==r.revision-1||e.packageSha256!==r.packageSha256||e.designSha256!==m.designSha256||e.minAndroidBuild!==m.minAndroidBuild||e.authorityKeyFingerprint!==expectedFingerprint||typeof e.sourceCommit!=='string'||!/^[a-f0-9]{40}$/.test(e.sourceCommit)||typeof e.approvalId!=='string'||!/^[A-Za-z0-9_-]{8,100}$/.test(e.approvalId)||typeof e.actor!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(e.actor)||!Number.isSafeInteger(e.ciRunId)||e.ciRunId<1||typeof e.reason!=='string'||!e.reason.trim()||e.reason.length>500||typeof e.expiresAt!=='string'||!(Date.parse(e.expiresAt)>Date.now())||Date.parse(e.expiresAt)>Date.now()+86400000)fail('签名清单与装备包或审批上下文不符');
 const result=Object.freeze({status:'candidate_signature_verified',fingerprint:expectedFingerprint,envelopeSha256:await hash(b),signatureSha256:await hash(sig),approvalId:e.approvalId,expiresAt:e.expiresAt,operatorVerified:false,ciVerified:false,resourceReviewVerified:false,battleReviewVerified:false,productionMutation:false});reports.set(result,r);return result
}
async function recovery(current,historical,{reason,expectedHistoricalHash,expectedCurrentHash,revokedRevisions,probe}){
 const a=receipts.get(current),b=receipts.get(historical);if(!a||!b||current.kind==='character'||historical.kind!==current.kind||historical.id!==current.id||historical.slot!==current.slot||historical.revision>=current.revision||current.revision>=2147483647||expectedHistoricalHash!==historical.packageSha256||expectedCurrentHash!==current.packageSha256||!Array.isArray(revokedRevisions)||revokedRevisions.some(x=>!Number.isSafeInteger(x)||x<1)||revokedRevisions.includes(historical.revision)||typeof reason!=='string'||!reason.trim()||reason.length>500)fail('恢复候选来源、版本或撤销信息无效');
 const design=structuredClone(b.p.design);design.revision=current.revision+1;const pkg=await E.create(design,probe);return {status:'recovery_draft_only',productionMutation:false,restoredFrom:historical.revision,revision:design.revision,reason:reason.trim(),package:pkg}
}
function report(r,signature=null){if(!receipts.has(r)||signature!==null&&reports.get(signature)!==r)fail('报告不属于当前预检');return {schema:1,scope:'local-review-only',review:{...r},signature:signature?{...signature}:null,blockers:['未验证真实管理员身份与会话','未验证实际 CI 与正式资源及战斗审批','未连接生产发行事务'],productionMutation:false}}
function addHistory(history,r){if(!Array.isArray(history)||!receipts.has(r))fail('历史记录无效');return [{kind:r.kind,id:r.id,name:r.name,revision:r.revision,packageSha256:r.packageSha256,checkedAt:new Date().toISOString()},...history.filter(x=>x.packageSha256!==r.packageSha256)].slice(0,MAX_HISTORY)}
return Object.freeze({MAX,MAX_HISTORY,inspect,preview,verifyEquipmentSignature,recovery,report,addHistory});
});