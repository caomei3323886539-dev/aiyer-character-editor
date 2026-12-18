// Alpha 3C.1: offline, dual-signature binding. Never a live issuer.
import {createHash,createPublicKey,verify,constants} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {validatePackage,verifyAssets} from './publisher.mjs';
import {GROWTH_ENGINE} from './growth-profile.mjs';
import {sealedFelicia} from './felicia-formal/candidate.mjs';
const POLICY='astral-official-release-v1',sha=/^[a-f0-9]{64}$/,commit=/^[a-f0-9]{40}$/;
const fail=p=>{throw Error('Official resource authority: '+p)};
const hash=x=>createHash('sha256').update(x).digest('hex');
const int=(x,lo,hi=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=lo&&x<=hi;
function exact(x,keys,p){if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).length!==keys.length||keys.some(k=>!Object.hasOwn(x,k)))fail(p)}
function raw(x,max,p){if(!Buffer.isBuffer(x)||x.length<1||x.length>max)fail(p);return x}
function json(bytes,p){try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}catch{fail(p)}}
function canonical(x){
 if(x===null||typeof x==='boolean'||typeof x==='string')return JSON.stringify(x);
 if(typeof x==='number'&&Number.isFinite(x))return JSON.stringify(x);
 if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';
 if(x&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype)return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
 fail('non-JSON canonical value');
}
export const canonicalBytes=x=>Buffer.from(canonical(x),'utf8');
function key(value){
 let k;try{k=value?.type==='public'?value:createPublicKey(value)}catch{fail('invalid trusted public key')}
 if(k.asymmetricKeyType!=='rsa'||!int(k.asymmetricKeyDetails?.modulusLength,2048,8192))fail('RSA trust key requirements');
 return k;
}
function fingerprint(k){return hash(k.export({type:'spki',format:'der'}))}
export async function pinnedResourceKey(){
 const encoded=(await readFile(new URL('../../android/app/src/main/assets/resource-signing-public.b64',import.meta.url),'utf8')).trim();
 return key({key:Buffer.from(encoded,'base64'),format:'der',type:'spki'});
}
function signature(bytes,sig,k,p){raw(sig,1024,p+' signature');if(sig.length!==k.asymmetricKeyDetails.modulusLength/8||!verify('sha256',bytes,{key:k,padding:constants.RSA_PKCS1_PADDING},sig))fail(p+' signature invalid')}
function trustedContext(ctx){
 exact(ctx,['characterId','expectedRevision','sourceCommit','clientVersionCode','minimumResourceVersion','approvalId'],'trusted context');
 if(!/^CHR-[0-9]{6}$/.test(ctx.characterId)||!int(ctx.expectedRevision,0,2147483646)||!commit.test(ctx.sourceCommit)||!int(ctx.clientVersionCode,131)||!int(ctx.minimumResourceVersion,1)||typeof ctx.approvalId!=='string'||!/^[A-Za-z0-9_-]{8,100}$/.test(ctx.approvalId))fail('trusted context fields');
}
function resourceBinding(bytes,sig,k,ctx,pkg){
 raw(bytes,2_000_000,'resource manifest size');signature(bytes,sig,k,'resource manifest');const m=json(bytes,'resource manifest JSON');
 if(m.schema!==1||m.clientVersionCode!==ctx.clientVersionCode||!int(m.resourceVersion,ctx.minimumResourceVersion)||!Array.isArray(m.files)||!int(m.files.length,1,10000))fail('resource manifest target/version');
 const index=new Map();let total=0;
 for(const e of m.files){
  if(!e||typeof e.path!=='string'||e.path.length>512||!e.path.startsWith('assets/')||e.path.split('/').some(p=>!p||p==='.'||p==='..')||e.path.includes('\\')||/[\u0000-\u001f\u007f]/.test(e.path)||!int(e.size,1,100_000_000)||typeof e.sha256!=='string'||!sha.test(e.sha256)||index.has(e.path))fail('resource index entry');
  index.set(e.path,e);total+=e.size;
 }
 if(total>250_000_000)fail('resource budget');
 for(const a of pkg.assets){const e=index.get(a.path);if(!e||e.sha256!==a.sha256||e.size!==a.bytes)fail('asset not bound to signed resources '+a.kind)}
 return {clientVersionCode:m.clientVersionCode,resourceVersion:m.resourceVersion,manifestSha256:hash(bytes),signatureSha256:hash(sig),keyFingerprint:fingerprint(k)};
}
// This pins the *whole* approved R1 package after canonical normalization.
const FELICIA_R1='a6c848cf034b7abd1ca25447c67cd9318e22e75287ae4e490d4db73951d5af1d';
const FELICIA_POLICY='astral-official-release-felicia-r1-public-v1';
// Validate before the runtime uses any package-controlled path, including download paths.
export function readApprovedResourcePackage(packageBytes){
 raw(packageBytes,4_000_000,'package size');
 const pkg=json(packageBytes,'package JSON');
 if(pkg?.battleConfig?.engine==='APB-extension/1'){
  if(hash(packageBytes)!==FELICIA_R1)fail('character revision/engine mismatch');
 }else validatePackage(pkg);
 return pkg;
}
export async function feliciaReleasePackage(dir){
 const {payload:p}=await sealedFelicia(dir);
 const bytes=canonicalBytes({schemaVersion:p.schema_version,characterId:p.character_id,revision:p.revision,
  displayName:p.display_name,element:p.element,role:p.role,profile:p.profile,battleConfig:p.battle_config,assets:p.asset_manifest});
 if(hash(bytes)!==FELICIA_R1)fail('unexpected Felicia release package');
 return bytes;
}
async function verifyFeliciaReleaseAssets(pkg,repoRoot){
 const {realpath,stat}=await import('node:fs/promises');
 const {resolve,sep}=await import('node:path');
 const {checkPng}=await import('./png-profile.mjs');
 const root=await realpath(repoRoot);
 for(const a of pkg.assets){
  const file=await realpath(resolve(root,a.path));
  if(!file.startsWith(root+sep))fail('Felicia asset outside repository');
  const st=await stat(file);if(!st.isFile()||st.size!==a.bytes)fail('Felicia asset size '+a.kind);
  const b=await readFile(file);if(hash(b)!==a.sha256)fail('Felicia asset digest '+a.kind);
  checkPng(b,a.kind);
 }
 return {character_id:pkg.characterId,revision:pkg.revision,schema_version:pkg.schemaVersion,
  display_name:pkg.displayName,element:pkg.element,role:pkg.role,profile:pkg.profile,
  battle_config:pkg.battleConfig,asset_manifest:pkg.assets};
}
// All context/key arguments are supplied by trusted deployment configuration, NOT request JSON.
// Build a signing candidate only after exact package, PNG and APB validation.
export async function prepareOfficialBinding({packageBytes,resourceManifestBytes,resourceSignature,repoRoot,context,resourcePublicKey,authorityPublicKey}){
 trustedContext(context);const rk=key(resourcePublicKey),ak=key(authorityPublicKey);
 if(fingerprint(rk)===fingerprint(ak))fail('separate authority and resource trust keys required');
 raw(packageBytes,4_000_000,'package size');const pkg=json(packageBytes,'package JSON');
 if(!canonicalBytes(pkg).equals(packageBytes))fail('package must use canonical JSON bytes');
 const isFelicia=pkg.battleConfig?.engine==='APB-extension/1';
 if(pkg.characterId!==context.characterId||pkg.revision!==context.expectedRevision+1||
   (isFelicia?hash(packageBytes)!==FELICIA_R1:pkg.battleConfig?.engine!==GROWTH_ENGINE))fail('character revision/engine mismatch');
 const payload=isFelicia?await verifyFeliciaReleaseAssets(pkg,repoRoot):await verifyAssets(pkg,repoRoot);
 const resource=resourceBinding(resourceManifestBytes,resourceSignature,rk,context,pkg);
 const envelope={policy:isFelicia?FELICIA_POLICY:POLICY,characterId:pkg.characterId,revision:pkg.revision,expectedRevision:context.expectedRevision,sourceCommit:context.sourceCommit,approvalId:context.approvalId,packageSha256:hash(packageBytes),payloadSha256:hash(canonicalBytes(payload)),authorityKeyFingerprint:fingerprint(ak),resource};
 return {envelope,payload,signingBytes:canonicalBytes(envelope)};
}
// No private key is accepted; sign offline. Recompute binding and verify before returning payload.
export async function verifyOfficialBinding(input){
 const {envelopeBytes,authoritySignature}=input;raw(envelopeBytes,16384,'envelope size');
 const k=key(input.authorityPublicKey);signature(envelopeBytes,authoritySignature,k,'official authority');
 const prepared=await prepareOfficialBinding(input);
 if(!prepared.signingBytes.equals(envelopeBytes))fail('signed binding mismatch');
 return {status:'verified_offline',envelope:prepared.envelope,envelopeSha256:hash(envelopeBytes),packageSha256:prepared.envelope.packageSha256,payload:prepared.payload};
}
