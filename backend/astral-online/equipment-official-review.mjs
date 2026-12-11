// Production review candidate, not an issuance endpoint.
import {createHash,createPublicKey,createPrivateKey,verify,sign,constants} from 'node:crypto';
import {createRequire} from 'node:module';
import {canonicalBytes} from './equipment-release-workbench.mjs';
import {probePng} from './equipment-png-profile.mjs';
import {auditEquipmentBattle} from './equipment-battle-authority.mjs';
const require=createRequire(import.meta.url),P=require('../../astral-equipment-package.js'),E=require('../../astral-equipment-studio.js'),hash=b=>createHash('sha256').update(b).digest('hex');
const sha=/^[a-f0-9]{64}$/,commit=/^[a-f0-9]{40}$/;
const fail=m=>{throw Error('Official equipment review: '+m)};
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
function signed(bytes,sig,key,pin,max){if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>max||!Buffer.isBuffer(sig)||!sha.test(pin))fail('signed evidence size');const k=key?.type==='public'?key:createPublicKey(key);if(k.asymmetricKeyType!=='rsa'||k.asymmetricKeyDetails.modulusLength<2048||k.asymmetricKeyDetails.modulusLength>8192||hash(k.export({format:'der',type:'spki'}))!==pin||sig.length!==k.asymmetricKeyDetails.modulusLength/8||!verify('sha256',bytes,{key:k,padding:constants.RSA_PKCS1_PADDING},sig))fail('evidence signature');const x=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));if(!canonicalBytes(x).equals(bytes))fail('noncanonical evidence');return x}
export async function inspectCandidate(packageBytes){if(!Buffer.isBuffer(packageBytes)||!packageBytes.length||packageBytes.length>P.MAX_BYTES)fail('package size');const pkg=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(packageBytes)),v=await P.verify(pkg,{probe:probePng}),d=pkg.design.data,preview=E.preview(pkg.design),blockers=[];
 if(!pkg.design.art)blockers.push('MISSING_REGISTERED_ART');
 if(v.type==='weapon'&&['inherentName','inherentEffect','resonanceName','resonanceEffect'].some(k=>d[k].trim()))blockers.push('UNCOMPILED_WEAPON_EFFECT');
 if(v.type==='contract'&&d.effect.trim())blockers.push('UNCOMPILED_CONTRACT_EFFECT');
 if(v.type==='gear'&&d.affixes.some(a=>a.key.startsWith('skillLevel')))blockers.push('UNREVIEWED_SKILL_SCALING');
 const assets=pkg.design.art?['original','thumbnail'].map(kind=>{const a=pkg.design.art[kind];return {kind,sha256:a.sha256,bytes:a.size,width:a.width,height:a.height}}):[];
 return {identity:{equipmentId:v.id,type:v.type,slot:v.slot,revision:v.revision,packageSha256:hash(packageBytes),designSha256:pkg.manifest.designSha256},assets,previewSha256:hash(canonicalBytes(preview)),blockers};
}
const battleV2='astral-equipment-battle-review-v2';
const dynamicBlockers=new Set(['UNCOMPILED_WEAPON_EFFECT','UNCOMPILED_CONTRACT_EFFECT','UNREVIEWED_SKILL_SCALING']);
const validWindow=(issuedAt,expiresAt,now)=>Number.isSafeInteger(issuedAt)&&Number.isSafeInteger(expiresAt)&&issuedAt<=now&&expiresAt>now&&expiresAt-issuedAt<=86400000;
export async function signBattleCandidate({packageBytes,sourceCommit,issuedAt,expiresAt,reviewedSkillMultipliers=null,privateKey,now=Date.now()}){
 if(!commit.test(sourceCommit)||!validWindow(issuedAt,expiresAt,now))fail('battle evidence window or source commit');
 const i=await inspectCandidate(packageBytes);
 if(i.blockers.some(x=>!dynamicBlockers.has(x)))fail(i.blockers.join(','));
 if(i.identity.type!=='gear'&&reviewedSkillMultipliers!==null)fail('skill tables are for gear only');
 const audit=await auditEquipmentBattle({packageBytes,reviewedSkillMultipliers:reviewedSkillMultipliers??undefined});
 const key=privateKey?.type==='private'?privateKey:createPrivateKey(privateKey);
 if(key.asymmetricKeyType!=='rsa'||key.asymmetricKeyDetails.modulusLength<2048||key.asymmetricKeyDetails.modulusLength>8192)fail('battle private key type');
 const bytes=canonicalBytes({policy:battleV2,identity:i.identity,sourceCommit,issuedAt,expiresAt,previewSha256:i.previewSha256,scope:audit.scope,decision:'approved',auditPolicy:audit.policy,probeDigest:audit.probeDigest,reviewedSkillMultipliers});
 if(bytes.length>65536)fail('battle evidence size');
 return {bytes,signature:sign('sha256',bytes,{key,padding:constants.RSA_PKCS1_PADDING}),audit};
}
export async function verifyOfficialEquipmentReview({packageBytes,sourceCommit,resourceBytes,resourceSignature,battleBytes,battleSignature,resourcePublicKey,resourceFingerprint,battlePublicKey,battleFingerprint,minimumRegistrySequence,registryBytes,registrySignature,now=Date.now()}){
 if(!commit.test(sourceCommit)||resourceFingerprint===battleFingerprint||!Number.isSafeInteger(minimumRegistrySequence)||minimumRegistrySequence<1)fail('trusted configuration');const i=await inspectCandidate(packageBytes);if(i.blockers.length&&(!battleBytes||i.blockers.some(x=>!dynamicBlockers.has(x))))fail(i.blockers.join(','));
 const r=signed(resourceBytes,resourceSignature,resourcePublicKey,resourceFingerprint,65536),b=signed(battleBytes,battleSignature,battlePublicKey,battleFingerprint,65536);
 const registry=signed(registryBytes,registrySignature,resourcePublicKey,resourceFingerprint,2_000_000);
 if(!exact(registry,['policy','sequence','issuedAt','expiresAt','entries'])||registry.policy!=='astral-equipment-resource-registry-v1'||!Number.isSafeInteger(registry.sequence)||registry.sequence<minimumRegistrySequence||!Number.isSafeInteger(registry.issuedAt)||!Number.isSafeInteger(registry.expiresAt)||registry.issuedAt>now||registry.expiresAt<=now||registry.expiresAt-registry.issuedAt>86400000||!Array.isArray(registry.entries)||registry.entries.length>1000)fail('active registry invalid');
 const seen=new Set();for(const e of registry.entries){if(!exact(e,['identity','sourceCommit','assets','status'])||!e.identity||typeof e.identity.equipmentId!=='string'||!Number.isSafeInteger(e.identity.revision)||!commit.test(e.sourceCommit)||!['active','withdrawn'].includes(e.status)||!Array.isArray(e.assets))fail('registry entry');const id=e.identity.equipmentId+':'+e.identity.revision;if(seen.has(id))fail('duplicate registry identity');seen.add(id)}
 const active=registry.entries.find(e=>e.identity.equipmentId===i.identity.equipmentId&&e.identity.revision===i.identity.revision);
 if(!active||active.status!=='active'||active.sourceCommit!==sourceCommit||!canonicalBytes(active.identity).equals(canonicalBytes(i.identity))||!canonicalBytes(active.assets).equals(canonicalBytes(i.assets)))fail('package absent from active registry');
 const common=['policy','identity','sourceCommit','issuedAt','expiresAt'];const bound=x=>canonicalBytes(x.identity).equals(canonicalBytes(i.identity))&&x.sourceCommit===sourceCommit&&Number.isSafeInteger(x.issuedAt)&&Number.isSafeInteger(x.expiresAt)&&x.issuedAt<=now&&x.expiresAt>now&&x.expiresAt-x.issuedAt<=86400000;
 if(!exact(r,[...common,'registrySequence','assets'])||r.policy!=='astral-equipment-resource-review-v1'||!bound(r)||!Number.isSafeInteger(r.registrySequence)||r.registrySequence!==registry.sequence||!canonicalBytes(r.assets).equals(canonicalBytes(i.assets)))fail('resource registry binding');
 const battleCommon=[...common,'previewSha256','scope','decision'];
 let dynamic=false;
 if(b.policy===battleV2){
  if(!exact(b,[...battleCommon,'auditPolicy','probeDigest','reviewedSkillMultipliers'])||!bound(b)||b.previewSha256!==i.previewSha256||b.decision!=='approved'||!sha.test(b.probeDigest)||i.identity.type!=='gear'&&b.reviewedSkillMultipliers!==null)fail('battle audit binding');
  const audit=await auditEquipmentBattle({packageBytes,reviewedSkillMultipliers:b.reviewedSkillMultipliers??undefined});
  if(b.auditPolicy!==audit.policy||b.scope!==audit.scope||b.probeDigest!==audit.probeDigest)fail('battle probe digest mismatch');
  dynamic=true;
 }else if(i.blockers.length||!exact(b,battleCommon)||b.policy!=='astral-equipment-battle-review-v1'||!bound(b)||b.previewSha256!==i.previewSha256||b.scope!=='static-only'||b.decision!=='approved')fail('battle review binding'+(i.blockers.length?': '+i.blockers.join(','):''));
 return {status:dynamic?'verified_battle_candidate':'verified_static_candidate',resourceHash:hash(resourceBytes),battleHash:hash(battleBytes),identity:i.identity,registrySequence:registry.sequence,registryHash:hash(registryBytes),productionMutation:false,issuanceEnabled:false};
}
