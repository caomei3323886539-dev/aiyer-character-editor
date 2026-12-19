import {planRelease} from './release-plan.mjs';
import {verifyOfficialBinding,pinnedResourceKey} from '../official-resource-authority.mjs';

// Trusted server configuration only. Never expose this as a request handler.
// This module does not grant approval or activate production records.
export async function verifyBatch({entries,registry,supportedEngines,bindings,authorityPublicKey,sourceCommit,clientVersionCode,includeActivationEvidence=false}) {
 const plan=planRelease(entries,registry,supportedEngines);
 if(!(bindings instanceof Map)||bindings.size!==plan.roles.length||typeof sourceCommit!=='string'||!/^[a-f0-9]{40}$/.test(sourceCommit)||!Number.isSafeInteger(clientVersionCode))throw Error('INVALID_BATCH_CONTEXT');
 const resourcePublicKey=await pinnedResourceKey();
 const results=[];
 const approvals=new Set();
 for(const role of plan.roles){
  const binding=bindings.get(role.characterId);
  if(!binding||!binding.context)throw Error('MISSING_BINDING');
  const verified=await verifyOfficialBinding({...binding,resourcePublicKey,authorityPublicKey});
  const e=verified.envelope;
  if(e.characterId!==role.characterId||e.revision!==role.revision||e.expectedRevision!==role.expectedRevision||
     e.packageSha256!==role.packageSha256||e.resource.manifestSha256!==role.manifestSha256||
     e.sourceCommit!==sourceCommit||e.resource.clientVersionCode!==clientVersionCode||
     verified.payload.battle_config.engine!==role.engine||approvals.has(e.approvalId))throw Error('BATCH_BINDING_MISMATCH');
  approvals.add(e.approvalId);
  results.push({characterId:role.characterId,revision:role.revision,approvalId:e.approvalId,envelopeSha256:verified.envelopeSha256,packageSha256:e.packageSha256,
   ...(includeActivationEvidence?{payload:verified.payload,authorityKeyFingerprint:e.authorityKeyFingerprint}:{})});
 }
 return {schema:'acd-verified-batch/2',plan,results,sourceCommit,clientVersionCode,status:'SIGNATURES_VERIFIED_OFFLINE',productionMutation:false,approvalRequired:true,liveChecksRequired:true};
}
