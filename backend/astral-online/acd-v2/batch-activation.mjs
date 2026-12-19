import {verifyReleaseCandidate} from './release-candidate.mjs';

// Offline operator tooling only. Neither an owner approval nor a runtime API.
// CI run linkage must be checked by the existing trusted publisher before
// an authenticated owner can authorize any deployed batches.
export async function prepareAcceptanceActivation(input,verification,ciRunId) {
 if(!Number.isSafeInteger(ciRunId)||ciRunId<1||ciRunId>9999999999999999)
  throw Error('INVALID_ACCEPTANCE_CI_RUN');
 const verified=await verifyReleaseCandidate(input,{...verification,includeActivationEvidence:true});
 const {descriptor,review,candidateSha256,results}=verified;
 if(review.evidence.bindings.length)throw Error('BATCH_POOL_ACTIVATION_NOT_CONFIGURED');
 const resultByRole=new Map(results.map(r=>[r.characterId,r]));
 const authorityKeyFingerprint=results[0].authorityKeyFingerprint;
 if(!results.every(r=>r.authorityKeyFingerprint===authorityKeyFingerprint))throw Error('BATCH_KEY_MISMATCH');
 return {schema:'acd-activation/2',target:'isolated-acceptance',request_id:descriptor.requestId,
  candidate_sha256:candidateSha256,source_commit:descriptor.sourceCommit,ci_run_id:ciRunId,
  client_version_code:descriptor.buildCode,resource_version:descriptor.resourceVersion,
  manifest_sha256:descriptor.manifestSha256,authority_key_fingerprint:authorityKeyFingerprint,pools:[],
  members:descriptor.members.map(m=>{
   const r=resultByRole.get(m.characterId);
   return {key:m.key,character_id:m.characterId,expected_revision:m.expectedRevision,approval_id:r.approvalId,
    envelope_sha256:r.envelopeSha256,package_sha256:r.packageSha256,payload:r.payload,pool_ids:[]};
  })
 };
}
