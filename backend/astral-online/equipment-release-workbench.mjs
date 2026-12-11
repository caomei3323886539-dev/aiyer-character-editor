// AEL 0.6: offline official equipment candidate workbench. No production mutation.
import {createHash,createPublicKey,verify,constants} from 'node:crypto';
import {readFile,stat} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {probePng} from './equipment-png-profile.mjs';
const require=createRequire(import.meta.url),P=require('../../astral-equipment-package.js');
const POLICY='astral-official-equipment-release-v1',sha=/^[a-f0-9]{64}$/,commit=/^[a-f0-9]{40}$/,uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail=m=>{throw Error('Equipment release: '+m)},hash=b=>createHash('sha256').update(b).digest('hex');
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
function canonical(x){if(x===null||typeof x==='string'||typeof x==='boolean'||typeof x==='number'&&Number.isFinite(x))return JSON.stringify(x);if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';if(x&&Object.getPrototypeOf(x)===Object.prototype)return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';fail('non-JSON value')}
export const canonicalBytes=x=>Buffer.from(canonical(x),'utf8');
function raw(b,max){if(!Buffer.isBuffer(b)||b.length<1||b.length>max)fail('invalid file size');return b}
function parse(b,max){return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw(b,max)))}
function trustedKey(k,fingerprint){let key;try{key=k?.type==='public'?k:createPublicKey(k)}catch{fail('invalid public key')};if(key.asymmetricKeyType!=='rsa'||key.asymmetricKeyDetails.modulusLength<2048||key.asymmetricKeyDetails.modulusLength>8192||!sha.test(fingerprint)||hash(key.export({type:'spki',format:'der'}))!==fingerprint)fail('trusted authority fingerprint mismatch');return key}
function context(c,now){if(!exact(c,['equipmentId','type','slot','expectedRevision','sourceCommit','approvalId','actor','ciRunId','expiresAt','reason'])||!/^[A-Za-z0-9_-]{1,80}$/.test(c.equipmentId)||!['weapon','contract','gear'].includes(c.type)||(c.type==='gear'?!['attack','defense','speed'].includes(c.slot):c.slot!==null)||!Number.isSafeInteger(c.expectedRevision)||c.expectedRevision<0||c.expectedRevision>=2147483647||!commit.test(c.sourceCommit)||!/^[A-Za-z0-9_-]{8,100}$/.test(c.approvalId)||!uuid.test(c.actor)||!Number.isSafeInteger(c.ciRunId)||c.ciRunId<1||typeof c.expiresAt!=='string'||!Number.isFinite(Date.parse(c.expiresAt))||Date.parse(c.expiresAt)<=now||Date.parse(c.expiresAt)>now+86400000||typeof c.reason!=='string'||!c.reason.trim()||c.reason.length>500)fail('approval context');return {...c}}
export async function prepare({packageBytes,authorityPublicKey,expectedAuthorityFingerprint,approvalContext}){
 const c=context(approvalContext,Date.now());trustedKey(authorityPublicKey,expectedAuthorityFingerprint);
 const b=Buffer.from(raw(packageBytes,P.MAX_BYTES)),pkg=parse(b,P.MAX_BYTES);
 const r=await P.verify(pkg,{probe:probePng});
 if(r.id!==c.equipmentId||r.type!==c.type||r.slot!==c.slot||r.revision!==c.expectedRevision+1)fail('equipment identity or revision mismatch');
 const envelope={policy:POLICY,...c,revision:r.revision,packageSha256:hash(b),designSha256:pkg.manifest.designSha256,minAndroidBuild:pkg.manifest.minAndroidBuild,authorityKeyFingerprint:expectedAuthorityFingerprint};
 return {envelope,signingBytes:canonicalBytes(envelope),preview:{name:r.name,type:r.type,slot:r.slot,revision:r.revision,hasArt:!!pkg.design.art}};
}
export async function verifyDraft(input){
 const b=Buffer.from(raw(input.envelopeBytes,16384)),sig=Buffer.from(raw(input.authoritySignature,1024)),key=trustedKey(input.authorityPublicKey,input.expectedAuthorityFingerprint);
 if(sig.length!==key.asymmetricKeyDetails.modulusLength/8||!verify('sha256',b,{key,padding:constants.RSA_PKCS1_PADDING},sig))fail('authority signature invalid');
 const p=await prepare(input);if(!b.equals(p.signingBytes))fail('signed binding mismatch');
 return {status:'equipment_approval_draft_only',productionMutation:false,operatorVerified:false,ciVerified:false,resourceRegistryVerified:false,combatReviewVerified:false,preview:p.preview,approval:{...p.envelope,envelopeSha256:hash(b),signatureSha256:hash(sig)},blockers:['equipment-specific production approval and trusted runtime not connected','official resource registry and battle review not verified','production release remains locked']};
}
async function bounded(path,max){const st=await stat(path);if(!st.isFile()||st.size<1||st.size>max)fail('input file size');return raw(await readFile(path),max)}
async function cli(){const [cmd,file,...rest]=process.argv.slice(2);if(!['prepare','verify'].includes(cmd)||!file||rest.length)fail('usage: node equipment-release-workbench.mjs prepare|verify CONFIG.json');
 const path=resolve(file),dir=dirname(path),c=parse(await bounded(path,32768),32768),read=(p,max)=>{if(typeof p!=='string'||!p)fail('file path');return bounded(resolve(dir,p),max)};
 const authorityPublicKey=await read(c.authorityPublicKey,16384);if(!authorityPublicKey.toString('utf8').startsWith('-----BEGIN PUBLIC KEY-----'))fail('public PEM required');
 const input={packageBytes:await read(c.package,P.MAX_BYTES),authorityPublicKey,expectedAuthorityFingerprint:c.expectedAuthorityFingerprint,approvalContext:c.approvalContext};
 if(cmd==='prepare'){process.stdout.write((await prepare(input)).signingBytes);return}
 const out=await verifyDraft({...input,envelopeBytes:await read(c.envelope,16384),authoritySignature:await read(c.authoritySignature,1024)});console.log(JSON.stringify(out,null,2));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)cli().catch(e=>{console.error(e.message);process.exitCode=1});
