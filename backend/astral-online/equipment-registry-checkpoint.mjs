// Durable trusted registry checkpoint. Server operator filesystem only; no issuance.
import {mkdir,open,readFile,rename,unlink} from 'node:fs/promises';
import {join} from 'node:path';
import {randomBytes,createHash,verify,createPublicKey,constants} from 'node:crypto';
import {canonicalBytes} from './equipment-release-workbench.mjs';
const sha=/^[a-f0-9]{64}$/,hash=b=>createHash('sha256').update(b).digest('hex');
export function makeRegistryCheckpoint({directory,resourcePublicKey,resourceFingerprint,initialMinimumSequence}){
 const key=resourcePublicKey?.type==='public'?resourcePublicKey:createPublicKey(resourcePublicKey);
 if(!sha.test(resourceFingerprint)||key.asymmetricKeyType!=='rsa'||key.asymmetricKeyDetails.modulusLength<2048||key.asymmetricKeyDetails.modulusLength>8192||hash(key.export({format:'der',type:'spki'}))!==resourceFingerprint||!Number.isSafeInteger(initialMinimumSequence)||initialMinimumSequence<1||typeof directory!=='string'||!directory.startsWith('/'))throw Error('Trusted checkpoint configuration required');
 const file=join(directory,resourceFingerprint+'.json'),lock=file+'.lock';
 async function state(){try{const s=JSON.parse(await readFile(file,'utf8'));if(!Number.isSafeInteger(s.sequence)||s.sequence<initialMinimumSequence||!sha.test(s.hash))throw Error('Checkpoint corrupted');return s}catch(e){if(e.code==='ENOENT')return null;throw e}}
 async function accept(bytes,signature,{now=Date.now()}={}){
 if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>2_000_000||!Buffer.isBuffer(signature)||signature.length!==key.asymmetricKeyDetails.modulusLength/8||!verify('sha256',bytes,{key,padding:constants.RSA_PKCS1_PADDING},signature))throw Error('Invalid registry signature');
 const r=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));if(!canonicalBytes(r).equals(bytes)||Object.keys(r).sort().join(',')!=='entries,expiresAt,issuedAt,policy,sequence'||r.policy!=='astral-equipment-resource-registry-v1'||!Number.isSafeInteger(r.sequence)||r.sequence<initialMinimumSequence||!Number.isSafeInteger(r.issuedAt)||!Number.isSafeInteger(r.expiresAt)||r.issuedAt>now||r.expiresAt<=now||r.expiresAt-r.issuedAt>86400000||!Array.isArray(r.entries)||r.entries.length>1000)throw Error('Invalid registry snapshot');
 const seen=new Set();for(const e of r.entries){if(!e||Object.keys(e).sort().join(',')!=='assets,identity,sourceCommit,status'||!e.identity||typeof e.identity.equipmentId!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(e.identity.equipmentId)||!Number.isSafeInteger(e.identity.revision)||e.identity.revision<1||!/^[a-f0-9]{40}$/.test(e.sourceCommit)||!['active','withdrawn'].includes(e.status)||!Array.isArray(e.assets))throw Error('Invalid registry entry');const id=e.identity.equipmentId+':'+e.identity.revision;if(seen.has(id))throw Error('Duplicate registry entry');seen.add(id)}
 await mkdir(directory,{recursive:true,mode:0o700});const handle=await open(lock,'wx',0o600);let tmp;
 try{const prior=await state(),digest=hash(bytes);if(prior&&(r.sequence<prior.sequence||(r.sequence===prior.sequence&&digest!==prior.hash)))throw Error('Registry rollback or equivocation');
 if(!prior||r.sequence>prior.sequence){tmp=file+'.'+randomBytes(12).toString('hex');const out=await open(tmp,'wx',0o600);try{await out.writeFile(JSON.stringify({sequence:r.sequence,hash:digest}));await out.sync()}finally{await out.close()}await rename(tmp,file);tmp=null;const dir=await open(directory,'r');try{await dir.sync()}finally{await dir.close()}}
 return {sequence:r.sequence,hash:digest};
 }finally{if(tmp)await unlink(tmp).catch(()=>{});await handle.close();await unlink(lock)}
 }
 return Object.freeze({accept});
}
