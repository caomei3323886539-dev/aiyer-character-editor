// AEL v0.7A isolated orchestrator. No production route, credentials or database adapter.
import {createHash} from 'node:crypto';
import {makeAuth} from './publisher-runtime.mjs';
import {verifyDraft} from './equipment-release-workbench.mjs';
const hash=x=>createHash('sha256').update(x).digest('hex'),sha=/^[a-f0-9]{64}$/,id=/^[A-Za-z0-9_-]{8,100}$/;
const fail=m=>{throw Error('Equipment publisher: '+m)};
const repo='caomei3323886539-dev/aiyer-character-editor',workflow='.github/workflows/ael-authorization.yml',branch='integration/ael-v1-rc2';
export async function verifyEquipmentAcceptance({runId,commit,workflowSha256,fetcher}){
 if(!Number.isSafeInteger(runId)||runId<1||!/^[a-f0-9]{40}$/.test(commit)||!sha.test(workflowSha256)||typeof fetcher!=='function')fail('CI context');
 const get=async p=>{const r=await fetcher('https://api.github.com/repos/'+repo+p,{redirect:'error',signal:AbortSignal.timeout(15000)});if(!r.ok)fail('CI unavailable');return r.json()};
 const r=await get('/actions/runs/'+runId);
 if(r.id!==runId||r.head_sha!==commit||r.head_branch!==branch||r.event!=='push'||r.repository?.full_name!==repo||r.head_repository?.full_name!==repo||r.path!==workflow||r.status!=='completed'||r.conclusion!=='success'||!Number.isSafeInteger(r.run_attempt)||r.run_attempt<1)fail('CI identity or status mismatch');
 const w=await get('/contents/'+workflow+'?ref='+commit);if(w.encoding!=='base64'||typeof w.content!=='string'||hash(Buffer.from(w.content,'base64'))!==workflowSha256)fail('CI workflow not pinned');
 const j=await get('/actions/runs/'+runId+'/attempts/'+r.run_attempt+'/jobs?per_page=100');
 if(j.total_count!==2||!Array.isArray(j.jobs)||j.jobs.length!==2||j.jobs.map(x=>x.name).sort().join(',')!=='equipment-db,equipment-regression'||j.jobs.some(x=>x.head_sha!==commit||x.status!=='completed'||x.conclusion!=='success'))fail('CI jobs incomplete');
 return true;
}
// All adapters are trusted, server-owned test dependencies. No request can supply key, approval, artifact or review result.
export function createIsolatedEquipmentPublisher(d){
 if(d.mode!=='isolated'||typeof d.authFetcher!=='function'||typeof d.ciFetcher!=='function'||!sha.test(d.workflowSha256)||!sha.test(d.authorityFingerprint)||['getApproval','loadArtifact','verifyReviews','issue'].some(k=>typeof d[k]!=='function'))fail('isolated configuration required');
 const auth=makeAuth({publicKey:d.publicKey,fetcher:d.authFetcher,requireMfa:true});
 return async ({accessToken,approvalId})=>{
  if(typeof approvalId!=='string'||!id.test(approvalId))fail('request');
  const user=await auth(accessToken),a=await d.getApproval(approvalId);
  if(!a||a.approvalId!==approvalId||a.actor!==user.id||a.revoked!==false||!(Date.parse(a.expiresAt)>Date.now())||a.authorityKeyFingerprint!==d.authorityFingerprint||!sha.test(a.resourceReviewHash)||!sha.test(a.battleReviewHash))fail('approval invalid');
  await verifyEquipmentAcceptance({runId:a.ciRunId,commit:a.sourceCommit,workflowSha256:d.workflowSha256,fetcher:d.ciFetcher});
  const x=await d.loadArtifact(a);
  try{
   const packageBytes=Buffer.from(x.packageBytes),envelopeBytes=Buffer.from(x.envelopeBytes),authoritySignature=Buffer.from(x.authoritySignature);
   const approvalContext=Object.fromEntries(['equipmentId','type','slot','expectedRevision','sourceCommit','approvalId','actor','ciRunId','expiresAt','reason'].map(k=>[k,a[k]]));
   const v=await verifyDraft({packageBytes,envelopeBytes,authoritySignature,authorityPublicKey:d.authorityPublicKey,expectedAuthorityFingerprint:d.authorityFingerprint,approvalContext});
   for(const k of ['packageSha256','envelopeSha256','signatureSha256'])if(v.approval[k]!==a[k])fail('approved artifact changed');
   const review=await d.verifyReviews({approval:a,packageBytes:Buffer.from(packageBytes)});
   if(review?.resourceVerified!==true||review?.battleVerified!==true||review.resourceHash!==a.resourceReviewHash||review.battleHash!==a.battleReviewHash)fail('review evidence missing or changed');
   if((await auth(accessToken)).id!==user.id)fail('identity changed');
   const revision=await d.issue({actor:user.id,approvalId,packageBytes,envelopeHash:a.envelopeSha256,signatureHash:a.signatureSha256,resourceReviewHash:a.resourceReviewHash,battleReviewHash:a.battleReviewHash});
   if(revision!==a.expectedRevision+1)fail('issuance receipt mismatch');
   return {mode:'isolated',equipmentId:a.equipmentId,revision,approvalId};
  }finally{await x.cleanup?.()}
 };
}
