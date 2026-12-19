// Private server orchestration. Not a route, deployer, or database credential.
// Only trusted operator storage/artifact loaders may be supplied by the server.
import {createHash,randomUUID} from 'node:crypto';
import {canonicalBytes} from '../official-resource-authority.mjs';
import {makeAcceptanceOwnerAuth} from '../publisher-runtime.mjs';
import {verifyGithubAcceptance} from '../trusted-publisher.mjs';
import {prepareAcceptanceActivation} from './batch-activation.mjs';
import {verifyReleaseCandidate} from './release-candidate.mjs';
import {makeApprovedRecruitmentReader} from './recruitment-snapshot.mjs';

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const sha=/^[a-f0-9]{64}$/;
const same=(a,b)=>a.id===b.id&&a.sessionId===b.sessionId;
const validId=x=>typeof x==='string'&&uuid.test(x);
const digest=x=>createHash('sha256').update(canonicalBytes(x)).digest('hex');
const fail=code=>{throw Error(code)};

export function makeAcceptanceOwnerConfirmation({auth,ci,authorityPublicKey,loadCandidate,reviews,recruitment,clock=Date.now}){
 const authenticate=makeAcceptanceOwnerAuth(auth);
 const readRecruitment=recruitment?makeApprovedRecruitmentReader(recruitment):null;
 // Pin trusted runtime settings, never accept them from browser input.
 const {branch,workflowSha256,token,fetcher}=ci;
 async function loadVerified(requestId){
  const prepared=await loadCandidate(requestId);
  if(!prepared)fail('BATCH_CANDIDATE_MISSING');
  try {
   if(prepared.input.requestId!==requestId||!sha.test(prepared.expectedCandidateSha256))fail('BATCH_CANDIDATE_MISMATCH');
   const acceptance=await verifyGithubAcceptance({runId:prepared.ciRunId,commit:prepared.input.sourceCommit,branch,workflowSha256,token,fetcher});
   const verification={expectedCandidateSha256:prepared.expectedCandidateSha256,bindings:prepared.bindings,authorityPublicKey};
   if(prepared.input.inputs?.some(x=>Array.isArray(x.poolIds)&&x.poolIds.length)){
    if(!readRecruitment)fail('RECRUITMENT_SOURCE_NOT_APPROVED');
    const snapshot=await readRecruitment();
    // Discard any pool map supplied with the candidate. Only the current
    // operator-approved Git commit/file digest drives this review.
    const checked=await verifyReleaseCandidate({...prepared.input,pools:snapshot.pools},verification);
    const check={source:snapshot.source,bindings:checked.review.evidence.bindings.map(b=>({
     ...b,slotCount:snapshot.notices.get(b.poolId).slotCount,
     unresolvedConfigSlotCount:snapshot.notices.get(b.poolId).unresolvedConfigSlots.length,
    }))};
    return {poolReview:true,checked,check,attempt:acceptance.attempt,
     reviewSha256:digest({candidateSha256:checked.candidateSha256,check,ciRunId:prepared.ciRunId,ciAttempt:acceptance.attempt}),
     ciRunId:prepared.ciRunId};
   }
   const document=await prepareAcceptanceActivation(prepared.input,verification,prepared.ciRunId);
   return {document,attempt:acceptance.attempt,reviewSha256:digest({document,ciAttempt:acceptance.attempt})};
  }finally{await prepared.cleanup?.()}
 }
 return {
  async review({accessToken,requestId}){
   if(!validId(requestId))fail('INVALID_BATCH_REQUEST');
   const owner=await authenticate(accessToken);
   const v=await loadVerified(requestId);
   if(!same(owner,await authenticate(accessToken)))fail('BATCH_OWNER_SESSION_CHANGED');
   if(v.poolReview){
    const {descriptor,candidateSha256}=v.checked;
    return {reviewId:null,requestId,reviewSha256:v.reviewSha256,candidateSha256,
     roles:descriptor.members.map(x=>({characterId:x.characterId,revision:x.expectedRevision+1})),
     sourceCommit:descriptor.sourceCommit,buildCode:descriptor.buildCode,resourceVersion:descriptor.resourceVersion,
     manifestSha256:descriptor.manifestSha256,ciRunId:v.ciRunId,ciAttempt:v.attempt,
     poolCheck:v.check,status:'POOL_REVIEW_ONLY',authorizationReady:false,activationReady:false,
     blockers:['POOL_TRANSACTION_NOT_CONNECTED'],target:'isolated-acceptance'};
   }
   const record={reviewId:randomUUID(),requestId,ownerId:owner.id,sessionId:owner.sessionId,
    reviewSha256:v.reviewSha256,expiresAt:clock()+300_000};
   await reviews.insert({record,document:v.document});
   return {reviewId:record.reviewId,requestId,candidateSha256:v.document.candidate_sha256,
    reviewSha256:v.reviewSha256,sourceCommit:v.document.source_commit,buildCode:v.document.client_version_code,
    resourceVersion:v.document.resource_version,manifestSha256:v.document.manifest_sha256,
    ciRunId:v.document.ci_run_id,ciAttempt:v.attempt,expiresAt:record.expiresAt,
    roles:v.document.members.map(x=>({characterId:x.character_id,revision:x.expected_revision+1})),
    target:'isolated-acceptance',activationReady:false};
  },
  async confirm({accessToken,reviewId,reviewSha256}){
   if(!validId(reviewId)||typeof reviewSha256!=='string'||!sha.test(reviewSha256))fail('INVALID_BATCH_REVIEW');
   const owner=await authenticate(accessToken);
   const record=await reviews.get(reviewId);
   const check=()=>{
    if(!record||record.reviewId!==reviewId||!validId(record.requestId)||record.ownerId!==owner.id||
      record.sessionId!==owner.sessionId||record.reviewSha256!==reviewSha256||
      !Number.isSafeInteger(record.expiresAt)||clock()>=record.expiresAt)fail('BATCH_REVIEW_INVALID');
   };
   check();
   const v=await loadVerified(record.requestId);
   if(v.poolReview||v.reviewSha256!==record.reviewSha256)fail('BATCH_REVIEW_CHANGED');
   if(!same(owner,await authenticate(accessToken)))fail('BATCH_OWNER_SESSION_CHANGED');
   check();
   // Production wiring must compare-and-consume this exact stored review and
   // create private batch authorization in one transaction. No direct issue.
   // No DB adapter or public HTTP endpoint is installed by this module.
   const result=await reviews.confirmExact({record,document:v.document});
   if(result?.authorizationId!==reviewId||result?.status!=='AUTHORIZED_NOT_ACTIVATED')fail('BATCH_AUTHORIZATION_RECEIPT_INVALID');
   return {authorizationId:reviewId,status:result.status,candidateSha256:v.document.candidate_sha256};
  }
 };
}
