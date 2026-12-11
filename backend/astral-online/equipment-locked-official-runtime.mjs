// Locked, server-owned official candidate review. No production writes or issuance route.
import {createHash,createPublicKey} from 'node:crypto';
import {makeAuth} from './publisher-runtime.mjs';
import {verifyEquipmentAcceptance} from './equipment-publisher.mjs';
import {makeEquipmentArtifacts} from './equipment-artifact-adapter.mjs';
import {verifyDraft} from './equipment-release-workbench.mjs';
import {verifyOfficialEquipmentReview} from './equipment-official-review.mjs';
import {makeRegistryCheckpoint} from './equipment-registry-checkpoint.mjs';
const sha=/^[a-f0-9]{64}$/,hash=b=>createHash('sha256').update(b).digest('hex');
function pin(k,p){const key=k?.type==='public'?k:createPublicKey(k);if(key.asymmetricKeyType!=='rsa'||key.asymmetricKeyDetails.modulusLength<2048||key.asymmetricKeyDetails.modulusLength>8192||!sha.test(p)||hash(key.export({format:'der',type:'spki'}))!==p)throw Error('Trusted key pin mismatch');return key}
export function makeLockedOfficialReview(config){
 if(config.mode!=='locked-review'||typeof config.loadActiveRegistry!=='function'||typeof config.ciFetcher!=='function'||!sha.test(config.workflowSha256)||new Set([config.authorityFingerprint,config.resourceFingerprint,config.battleFingerprint]).size!==3)throw Error('Locked review configuration required');
 const authorityPublicKey=pin(config.authorityPublicKey,config.authorityFingerprint),resourcePublicKey=pin(config.resourcePublicKey,config.resourceFingerprint),battlePublicKey=pin(config.battlePublicKey,config.battleFingerprint);
 const auth=makeAuth({publicKey:config.publicKey,fetcher:config.authFetcher,requireMfa:true}),artifacts=makeEquipmentArtifacts(config.artifacts),checkpoint=makeRegistryCheckpoint({directory:config.checkpointDirectory,resourcePublicKey,resourceFingerprint:config.resourceFingerprint,initialMinimumSequence:config.minimumRegistrySequence});
 return async ({accessToken,approval})=>{
 const user=await auth(accessToken),a=structuredClone(approval);if(!a||a.actor!==user.id||a.authorityKeyFingerprint!==config.authorityFingerprint||a.revoked!==false||!sha.test(a.resourceReviewHash)||!sha.test(a.battleReviewHash))throw Error('Candidate approval invalid');
 await verifyEquipmentAcceptance({runId:a.ciRunId,commit:a.sourceCommit,workflowSha256:config.workflowSha256,fetcher:config.ciFetcher});
 const x=await artifacts.loadArtifact(a,{official:true}),approvalContext=Object.fromEntries(['equipmentId','type','slot','expectedRevision','sourceCommit','approvalId','actor','ciRunId','expiresAt','reason'].map(k=>[k,a[k]]));
 const v=await verifyDraft({...x,authorityPublicKey,expectedAuthorityFingerprint:config.authorityFingerprint,approvalContext});
 for(const k of ['packageSha256','envelopeSha256','signatureSha256'])if(v.approval[k]!==a[k])throw Error('Candidate artifact mismatch');
 if(hash(x.resourceBytes)!==a.resourceReviewHash||hash(x.battleBytes)!==a.battleReviewHash)throw Error('Candidate review digest mismatch');
 // Registry source must be deployment-owned, not chosen by the caller.
 const source=await config.loadActiveRegistry(),registryBytes=Buffer.from(source.bytes),registrySignature=Buffer.from(source.signature),now=Date.now();
 const cp=await checkpoint.accept(registryBytes,registrySignature,{now});
 const result=await verifyOfficialEquipmentReview({...x,registryBytes,registrySignature,resourcePublicKey,resourceFingerprint:config.resourceFingerprint,battlePublicKey,battleFingerprint:config.battleFingerprint,minimumRegistrySequence:cp.sequence,sourceCommit:a.sourceCommit,now});
 if(result.registryHash!==cp.hash||result.registrySequence!==cp.sequence||(await auth(accessToken)).id!==user.id||Date.parse(a.expiresAt)<=Date.now())throw Error('Candidate context changed');
 return Object.freeze({...result,status:result.status==='verified_battle_candidate'?'locked_official_battle_review':'locked_official_static_review',operatorVerified:true,ciVerified:true,approvalId:a.approvalId,productionMutation:false,issuanceEnabled:false});
 };
}
