// Alpha 3C.3F: offline release workbench. No network, database, private keys or approval mutation.
import {createHash} from 'node:crypto';
import {readFile,stat} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {prepareOfficialBinding,verifyOfficialBinding,pinnedResourceKey,canonicalBytes} from './official-resource-authority.mjs';
import {validatePackage} from './publisher.mjs';
const fail=m=>{throw Error('Release workbench: '+m)};
const hash=x=>createHash('sha256').update(x).digest('hex');
export async function draftApproval(input,{actor,ciRunId,expiresAt,reason,expectedAuthorityFingerprint}){
 const now=Date.now(),expiry=Date.parse(expiresAt);
 if(typeof actor!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(actor)||!Number.isSafeInteger(ciRunId)||ciRunId<1||typeof expiresAt!=='string'||!Number.isFinite(expiry)||expiry<=now||expiry>now+86400000||typeof reason!=='string'||reason.trim().length<1||reason.trim().length>500||!/^[a-f0-9]{64}$/.test(expectedAuthorityFingerprint))fail('approval metadata');
 const verified=await verifyOfficialBinding(input),e=verified.envelope;
 if(e.authorityKeyFingerprint!==expectedAuthorityFingerprint)fail('authority fingerprint mismatch');
 const payload=validatePackage(JSON.parse(input.packageBytes.toString('utf8')));
 if(hash(canonicalBytes(payload))!==e.payloadSha256)fail('payload mismatch');
 return {status:'approval_draft_only',productionMutation:false,ciVerified:false,operatorVerified:false,reason:reason.trim(),
  preview:{characterId:e.characterId,revision:e.revision,displayName:payload.display_name,element:payload.element,role:payload.role,assets:payload.asset_manifest.length,engine:payload.battle_config.engine,resourceVersion:e.resource.resourceVersion},
  approval:{approval_id:e.approvalId,actor,character_id:e.characterId,expected_revision:e.expectedRevision,source_commit:e.sourceCommit,ci_run_id:ciRunId,client_version_code:e.resource.clientVersionCode,resource_version:e.resource.resourceVersion,manifest_sha256:e.resource.manifestSha256,envelope_sha256:verified.envelopeSha256,package_sha256:verified.packageSha256,payload,expires_at:new Date(expiry).toISOString(),authority_key_fingerprint:e.authorityKeyFingerprint}};
}
async function bounded(path,max){const s=await stat(path);if(!s.isFile()||s.size<1||s.size>max)fail('input file size');const b=await readFile(path);if(b.length<1||b.length>max)fail('input file size');return b}
async function cli(){
 const [cmd,file,...rest]=process.argv.slice(2);
 if(!['prepare','verify'].includes(cmd)||!file||rest.length)fail('usage: node release-workbench.mjs prepare|verify CONFIG.json');
 const configPath=resolve(file),c=JSON.parse((await bounded(configPath,32768)).toString('utf8')),dir=dirname(configPath);
 const read=(p,max)=>{if(typeof p!=='string'||!p)fail('file path');return bounded(resolve(dir,p),max)};
 const authorityPublicKey=await read(c.authorityPublicKey,16384);
 if(!authorityPublicKey.toString('utf8').startsWith('-----BEGIN PUBLIC KEY-----'))fail('public PEM required');
 const input={packageBytes:await read(c.package,4000000),resourceManifestBytes:await read(c.resourceManifest,2000000),resourceSignature:await read(c.resourceSignature,1024),repoRoot:resolve(dir,c.repoRoot),context:c.context,resourcePublicKey:await pinnedResourceKey(),authorityPublicKey};
 if(cmd==='prepare'){const p=await prepareOfficialBinding(input);if(p.envelope.authorityKeyFingerprint!==c.approval?.expectedAuthorityFingerprint)fail('authority fingerprint mismatch');process.stdout.write(p.signingBytes);return}
 const out=await draftApproval({...input,envelopeBytes:await read(c.envelope,16384),authoritySignature:await read(c.authoritySignature,1024)},c.approval);
 console.log(JSON.stringify(out,null,2));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)cli().catch(e=>{console.error(e.message);process.exitCode=1});
