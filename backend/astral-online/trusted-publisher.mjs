// Server-only orchestration; no public route, no keys from request, no deployment.
import {createHash} from 'node:crypto';
import {canonicalBytes,verifyOfficialBinding} from './official-resource-authority.mjs';
import {validatePackage} from './publisher.mjs';
const REPO='caomei3323886539-dev/aiyer-character-editor';
const jobs=['account-client','database','gateway','hosted-smoke','publisher'];
const fail=p=>{throw Error('Trusted publisher: '+p)};
const sha=/^[a-f0-9]{64}$/,uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hash=x=>createHash('sha256').update(x).digest('hex');
export async function verifyGithubAcceptance({runId,commit,branch,workflowSha256,token,fetcher=fetch}){
 if(!Number.isSafeInteger(runId)||runId<1||!/^[a-f0-9]{40}$/.test(commit)||typeof branch!=='string'||!branch||!sha.test(workflowSha256))fail('CI context');
 const base='https://api.github.com/repos/'+REPO;
 const get=async path=>{const res=await fetcher(base+path,{redirect:'error',signal:AbortSignal.timeout(15000),headers:{Accept:'application/vnd.github+json',...(token?{Authorization:'Bearer '+token}:{})}});if(!res.ok)fail('GitHub unavailable');return res.json()};
 const run=await get('/actions/runs/'+runId);
 if(run.id!==runId||run.head_sha!==commit||run.head_branch!==branch||run.repository?.full_name!==REPO||run.head_repository?.full_name!==REPO||run.path!=='.github/workflows/astral-online-foundation.yml'||run.status!=='completed'||run.conclusion!=='success'||!Number.isSafeInteger(run.run_attempt)||run.run_attempt<1)fail('CI run mismatch');
 const wf=await get('/contents/.github/workflows/astral-online-foundation.yml?ref='+commit);
 if(wf.encoding!=='base64'||typeof wf.content!=='string'||hash(Buffer.from(wf.content,'base64'))!==workflowSha256)fail('unapproved CI workflow');
 const result=await get('/actions/runs/'+runId+'/attempts/'+run.run_attempt+'/jobs?per_page=100');
 if(result.total_count!==jobs.length||!Array.isArray(result.jobs)||result.jobs.length!==jobs.length||JSON.stringify(result.jobs.map(x=>x.name).sort())!==JSON.stringify(jobs)||result.jobs.some(x=>x.status!=='completed'||x.conclusion!=='success'||x.head_sha!==commit))fail('CI jobs incomplete');
 return {runId,commit,attempt:run.run_attempt};
}
// deps are fixed by a trusted server, never derived from the client. loadArtifact must
// verify immutable Git checkout, approval binding and resource deployment before returning.
export function createTrustedPublisher(deps){
 const {authenticate,getApproval,loadArtifact,issue,resourcePublicKey,authorityPublicKey,branch,workflowSha256,githubToken,fetcher}=deps;
 return async function publish({accessToken,approvalId}){
  if(typeof accessToken!=='string'||accessToken.length<20||typeof approvalId!=='string'||!/^[A-Za-z0-9_-]{8,100}$/.test(approvalId))fail('request');
  const user=await authenticate(accessToken);
  if(!user||!uuid.test(user.id)||user.role!=='authenticated'||user.is_anonymous!==false||!user.email_confirmed_at)fail('verified identity required');
  const a=await getApproval(approvalId);
  if(!a||a.approvalId!==approvalId||a.actor!==user.id||a.revoked!==false||!Number.isFinite(Date.parse(a.expiresAt))||Date.parse(a.expiresAt)<=Date.now())fail('approval invalid');
  await verifyGithubAcceptance({runId:a.ciRunId,commit:a.sourceCommit,branch,workflowSha256,token:githubToken,fetcher});
  const artifact=await loadArtifact(a);
  try{
  const context={characterId:a.characterId,expectedRevision:a.expectedRevision,sourceCommit:a.sourceCommit,clientVersionCode:a.clientVersionCode,minimumResourceVersion:a.resourceVersion,approvalId};
  const binding=await verifyOfficialBinding({...artifact,context,resourcePublicKey,authorityPublicKey});
  const e=binding.envelope;
  if(binding.envelopeSha256!==a.envelopeSha256||binding.packageSha256!==a.packageSha256||e.resource.resourceVersion!==a.resourceVersion||e.resource.manifestSha256!==a.manifestSha256)fail('approval binding mismatch');
  const payload=validatePackage(JSON.parse(artifact.packageBytes.toString('utf8')));
  if(hash(canonicalBytes(payload))!==e.payloadSha256)fail('payload changed');
  const fresh=await authenticate(accessToken);if(!fresh||fresh.id!==user.id||fresh.role!=='authenticated'||fresh.is_anonymous!==false||!fresh.email_confirmed_at)fail('identity changed');
  const rev=await issue({actor:user.id,approvalId,payload,envelopeSha256:binding.envelopeSha256,packageSha256:binding.packageSha256,sourceCommit:a.sourceCommit,ciRunId:a.ciRunId,clientVersionCode:a.clientVersionCode,resourceVersion:a.resourceVersion,manifestSha256:a.manifestSha256});
  if(rev!==a.expectedRevision+1)fail('unexpected issuance receipt');
  return {characterId:a.characterId,revision:rev,approvalId};
  }finally{await artifact.cleanup?.()}
 };
}
