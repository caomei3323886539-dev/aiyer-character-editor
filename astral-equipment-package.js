/* AEL 0.5 local distribution envelope; checksums are NOT publisher signatures. */
(function(root,factory){const n=typeof module==='object'&&module.exports;const api=factory(n?require('./astral-equipment-studio.js'):root.AstralEquipmentStudio,n?require('./astral-equipment-library.js'):root.AstralEquipmentLibrary);if(n)module.exports=api;else root.AstralEquipmentPackage=api})(globalThis,function(E,L){
'use strict';
const FORMAT='astral-equipment-package',SCHEMA=1,BUILD=159,MAX_BYTES=2*1024*1024;
const bytes=x=>new TextEncoder().encode(x),exact=(x,k)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
const receipts=new WeakMap();
function canonical(x){if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';if(x!==null&&typeof x==='object')return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';return JSON.stringify(x)}
function bounded(x){const s=JSON.stringify(x);if(typeof s!=='string'||bytes(s).length>MAX_BYTES)throw Error('装备发行包超过2 MiB');return JSON.parse(s)}
async function digest(x){if(!globalThis.crypto?.subtle)throw Error('SHA-256不可用');return Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',bytes(canonical(x)))),b=>b.toString(16).padStart(2,'0')).join('')}
const slot=p=>p.type==='gear'?p.data.slot:null;
async function create(input,probe){const p=await E.verify(bounded(input),probe),m={format:FORMAT,schema:SCHEMA,minAndroidBuild:BUILD,id:p.id,type:p.type,slot:slot(p),revision:p.revision,designSha256:await digest(p)};return bounded({manifest:m,design:p})}
async function verify(input,{probe,androidBuild}={}){const q=bounded(input);if(!exact(q,['manifest','design']))throw Error('不是装备发行包');const m=q.manifest;
if(!exact(m,['format','schema','minAndroidBuild','id','type','slot','revision','designSha256'])||m.format!==FORMAT||m.schema!==SCHEMA||m.minAndroidBuild!==BUILD||typeof m.designSha256!=='string'||!/^[a-f0-9]{64}$/.test(m.designSha256))throw Error('装备发行包协议不兼容');
if(androidBuild!==undefined&&(!Number.isSafeInteger(androidBuild)||androidBuild<BUILD))throw Error('客户端版本过低');
const p=await E.verify(q.design,probe);if(m.id!==p.id||m.type!==p.type||m.slot!==slot(p)||m.revision!==p.revision||await digest(p)!==m.designSha256)throw Error('发行包身份或SHA-256不一致');
const r=Object.freeze({id:p.id,type:p.type,slot:slot(p),name:p.data.name,revision:p.revision,trust:'local-unverified-publisher'});receipts.set(r,p);return r}
async function reviewInstall(storage,receipt,probe){const p=receipts.get(receipt);if(!p)throw Error('必须先验证装备发行包');return L.registerVerified(storage,p,probe)}
return Object.freeze({FORMAT,SCHEMA,BUILD,MAX_BYTES,create,verify,reviewInstall});
});