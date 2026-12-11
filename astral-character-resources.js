/* ACP 0.2: deterministic character resource namespace and integrity manifest. */
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./astral-character-protocol.js'):root.AstralCharacterProtocol);if(typeof module==='object'&&module.exports)module.exports=api;else root.AstralCharacterResources=api})(globalThis,function(P){
'use strict';
const FORMAT='astral-character-resources',SCHEMA=1,PROTOCOL='0.1.0',MAX_TOTAL=80*1024*1024,IMAGES=Object.freeze(['png','webp','jpg','jpeg']),AUDIO=Object.freeze(['wav','ogg','mp3','m4a']);
const ROLES=Object.freeze(Object.fromEntries([
 ['standing','artwork/standing',true,2048,3072],['avatar','artwork/avatar',true,512,512],['battleCard','artwork/battle-card',true,1080,1920],['weapon','artwork/weapon',true,1024,1024],
 ...['normal','main','derived','ultimate'].map(k=>['skill-'+k,'icons/skill-'+k,true,512,512]),
 ...[1,2,3,4].map(i=>['talent-'+i,'icons/talent-'+i,false,512,512]),
 ['ultimate','artwork/ultimate',false,1920,1080],['memorial','artwork/memorial',false,3840,2160],
 ...['smile','angry','surprise','sad','neutral'].map(k=>['expression-'+k,'expressions/'+k,false,2048,3072]),
 ...['normal','main','derived','ultimate'].map(k=>['sfx-'+k,'skill/'+k,false,0,0]),
 ...['greeting','battle','ultimate','victory','defeat'].map(k=>['voice-'+k,'voice/'+k,false,0,0])
].map(([role,stem,required,width,height])=>[role,Object.freeze({stem,required,kind:width?'image':'audio',extensions:width?IMAGES:AUDIO,recommendedWidth:width,recommendedHeight:height,maxBytes:(width?12:8)*1024*1024})])));
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const obj=o=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&(Object.getPrototypeOf(o)===Object.prototype||Object.getPrototypeOf(o)===null);
const keys=(o,expected)=>obj(o)&&Object.keys(o).length===expected.length&&expected.every(k=>own(o,k));
const idOk=id=>typeof id==='string'&&id.trim()!==''&&id.length<=160&&!/[\x00-\x1f\x7f]/.test(id);
const ridOk=id=>typeof id==='string'&&/^c-[a-f0-9]{64}$/.test(id);
const revOk=n=>Number.isSafeInteger(n)&&n>=1&&n<=2147483647;
const hashOk=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
async function sha256(bytes){if(!(bytes instanceof Uint8Array))throw Error('资源必须为字节数组');const subtle=globalThis.crypto?.subtle;if(!subtle)throw Error('当前环境不支持安全 SHA-256');return Array.from(new Uint8Array(await subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')}
async function resourceId(characterId){if(!idOk(characterId))throw Error('角色ID无效');return 'c-'+await sha256(new TextEncoder().encode(characterId))}
function pathFor(rid,role,ext){if(!ridOk(rid)||!own(ROLES,role)||!ROLES[role].extensions.includes(ext))throw Error('角色资源路径或类型不受支持');const r=ROLES[role];return 'assets/'+(r.kind==='audio'?'audio':'character')+'/acp-v1/'+rid+'/'+r.stem+'.'+ext}
function manifestPath(rid){if(!ridOk(rid))throw Error('角色资源ID无效');return 'assets/character/acp-v1/'+rid+'/manifest.json'}
async function create(record,revision=1){const p=P.inspect(record);if(!revOk(revision))throw Error('资源版本必须为正整数');return {format:FORMAT,schema:SCHEMA,protocol:PROTOCOL,characterId:p.id,resourceId:await resourceId(p.id),revision,files:[]}}
async function entry(rid,role,ext,bytes){const path=pathFor(rid,role,ext);if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>ROLES[role].maxBytes)throw Error('资源文件大小无效：'+role);return {role,path,size:bytes.length,sha256:await sha256(bytes)}}
function validate(m){
 if(!keys(m,['format','schema','protocol','characterId','resourceId','revision','files'])||m.format!==FORMAT||m.schema!==SCHEMA||m.protocol!==PROTOCOL||!idOk(m.characterId)||!ridOk(m.resourceId)||!revOk(m.revision)||!Array.isArray(m.files)||m.files.length>Object.keys(ROLES).length)throw Error('角色资源清单结构或版本无效');
 const seen=new Set();let total=0;const files=[];
 for(const f of m.files){if(!keys(f,['role','path','size','sha256'])||!own(ROLES,f.role)||seen.has(f.role)||typeof f.path!=='string'||!Number.isSafeInteger(f.size)||f.size<=0||f.size>ROLES[f.role].maxBytes||!hashOk(f.sha256))throw Error('角色资源条目无效或重复');
 const ext=f.path.slice(f.path.lastIndexOf('.')+1);if(f.path!==pathFor(m.resourceId,f.role,ext))throw Error('资源路径与角色或用途不一致');
 seen.add(f.role);total+=f.size;files.push({...f})}
 if(total>MAX_TOTAL)throw Error('角色资源总量超过80 MiB');
 const missing=Object.keys(ROLES).filter(k=>ROLES[k].required&&!seen.has(k));return {manifest:{...m,files},total,missing,complete:missing.length===0};
}
// Snapshot and verify actual bytes; hashes provide integrity, not publisher identity.
async function verify(m,read,{expectedCharacterId}={}){
 const v=validate(m),x=v.manifest;if(expectedCharacterId!==undefined&&x.characterId!==expectedCharacterId)throw Error('资源清单与当前角色ID不符');
 if(x.resourceId!==await resourceId(x.characterId))throw Error('资源ID与角色ID不符');
 if(typeof read!=='function')throw Error('需要资源读取接口');
 const errors=[];
 for(const f of x.files){try{const bytes=await read(f.path,f.size);if(!(bytes instanceof Uint8Array)||bytes.length!==f.size)throw Error('字节大小不一致');if(await sha256(bytes)!==f.sha256)throw Error('SHA-256 不一致')}catch(e){errors.push({role:f.role,path:f.path,message:String(e?.message||e)})}}
 return {checked:x.files.length,missing:v.missing,total:v.total,errors,integrityOk:errors.length===0,complete:v.complete,readyForAssetReview:v.complete&&errors.length===0,readyForRelease:false};
}
return Object.freeze({FORMAT,SCHEMA,PROTOCOL,ROLES,MAX_TOTAL,resourceId,manifestPath,pathFor,create,entry,validate,verify,sha256});
});
