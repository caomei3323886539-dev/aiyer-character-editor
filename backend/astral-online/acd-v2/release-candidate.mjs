// Trusted offline preflight. This module neither reserves an ID nor approves/activates a release.
import {createHash} from 'node:crypto';
import {canonicalBytes,readApprovedResourcePackage} from '../official-resource-authority.mjs';
import {verifyBatch} from './verified-batch.mjs';
import {GROWTH_ENGINE} from '../growth-profile.mjs';
import {fingerprintRegistry,preflightPlan} from './preflight-plan.mjs';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const ID=/^CHR-(?!000000)[0-9]{6}$/;
const key=/^[a-z0-9][a-z0-9-]{0,62}$/;
const digest=/^[0-9a-f]{64}$/;
const ref=/^[0-9a-f]{40}$/;
const n=(x,lo,hi=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=lo&&x<=hi;
const matches=(re,x)=>typeof x==='string'&&re.test(x);
const fail=code=>{throw Error(code)};
const records=(a,max)=>Array.isArray(a)&&a.length>=1&&a.length<=max;
const exact=(o,fields)=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===fields.length&&fields.every(f=>Object.hasOwn(o,f));
const safePath=p=>typeof p==='string'&&p.startsWith('assets/')&&p.length<=512&&!/[\\\u0000-\u001f\u007f]/.test(p)&&p.split('/').every(s=>s!==''&&s!=='.'&&s!=='..');

function manifestIndex(bytes,buildCode){
 if(!Buffer.isBuffer(bytes)||!n(bytes.length,1,2_000_000))fail('INVALID_RESOURCE_MANIFEST');
 let m;
 try{m=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}catch{fail('INVALID_RESOURCE_MANIFEST')}
 if(m?.schema!==1||m.clientVersionCode!==buildCode||!n(m.resourceVersion,1)||!records(m.files,10_000))fail('INVALID_RESOURCE_MANIFEST');
 let total=0;
 const files=new Map();
 for(const e of m.files){
  if(!e||!safePath(e.path)||!n(e.size,1,100_000_000)||!matches(digest,e.sha256)||files.has(e.path))fail('INVALID_RESOURCE_MANIFEST');
  total+=e.size;files.set(e.path,e);
 }
 if(total>250_000_000)fail('INVALID_RESOURCE_MANIFEST');
 return {files,sha256:hash(bytes),resourceVersion:m.resourceVersion};
}

// snapshot is obtained by the trusted operator from get_reservation_snapshot,
// not supplied by an uploaded package. A prior receipt alone proves no freshness.
function parseSnapshot(snapshot,requestId){
 if(!exact(snapshot,['requestId','roles','registry'])||snapshot.requestId!==requestId||
    !records(snapshot.roles,100)||!records(snapshot.registry,100_000))fail('INVALID_RESERVATION_SNAPSHOT');
 const registry=new Map(), keys=new Set(), reserved=new Map(), claimed=new Set();
 for(const row of snapshot.registry){
  if(!exact(row,['characterId','key','status','revision'])||!matches(ID,row.characterId)||
    !(row.key===null||matches(key,row.key))||registry.has(row.characterId)||
    (row.key!==null&&keys.has(row.key))||!n(row.revision,0,2147483647)||
    !['published','retired','reserved'].includes(row.status)||
    (row.status==='reserved'?row.revision!==0:row.revision===0))fail('INVALID_RESERVATION_SNAPSHOT');
  if(row.key!==null)keys.add(row.key);
  registry.set(row.characterId,row);
 }
 for(const role of snapshot.roles){
  if(!exact(role,['key','characterId','expectedRevision'])||!matches(key,role.key)||!matches(ID,role.characterId)||
     !n(role.expectedRevision,0,2147483646)||reserved.has(role.key)||claimed.has(role.characterId))fail('INVALID_RESERVATION_SNAPSHOT');
  const row=registry.get(role.characterId);
  if(!row||row.key!==role.key||row.revision!==role.expectedRevision||
     row.status!==(role.expectedRevision===0?'reserved':'published'))fail('RESERVATION_CATALOG_CHANGED');
  reserved.set(role.key,role);claimed.add(role.characterId);
 }
 return {registry,reserved};
}

export function prepareReleaseCandidate({requestId,sourceCommit,buildCode,resourceManifestBytes,inputs,snapshot,engineCapabilities,pools}){
 if(!matches(uuid,requestId)||!matches(ref,sourceCommit)||!n(buildCode,131)||!records(inputs,100))fail('INVALID_CANDIDATE_INPUT');
 const {registry,reserved}=parseSnapshot(snapshot,requestId);
 if(reserved.size!==inputs.length)fail('RESERVATION_MEMBERSHIP_MISMATCH');
 const resource=manifestIndex(resourceManifestBytes,buildCode);
 let packageBudget=0;
 const seen=new Set(), entries=[], membership=[];
 for(const input of inputs){
  if(!exact(input,['key','packageBytes','poolIds'])||seen.has(input.key)||!reserved.has(input.key))fail('RESERVATION_MEMBERSHIP_MISMATCH');
  if(!Buffer.isBuffer(input.packageBytes))fail('INVALID_CANDIDATE_PACKAGE');
  packageBudget+=input.packageBytes.length;
  if(packageBudget>32_000_000)fail('CANDIDATE_PACKAGE_BUDGET');
  const role=reserved.get(input.key);
  const pkg=readApprovedResourcePackage(input.packageBytes);
  if(!canonicalBytes(pkg).equals(input.packageBytes))fail('NON_CANONICAL_CANDIDATE_PACKAGE');
  if(pkg.characterId!==role.characterId||pkg.revision!==role.expectedRevision+1)fail('CANDIDATE_REVISION_MISMATCH');
  if(![GROWTH_ENGINE,'APB-extension/1'].includes(pkg.battleConfig.engine))fail('CANDIDATE_ENGINE_NOT_SIGNABLE');
  for(const asset of pkg.assets){
   const entry=resource.files.get(asset.path);
   if(!entry||asset.bytes!==entry.size||asset.sha256!==entry.sha256)fail('CANDIDATE_ASSET_MISMATCH');
  }
  seen.add(input.key);
  entries.push({characterId:pkg.characterId,revision:pkg.revision,engine:pkg.battleConfig.engine,
   packageSha256:hash(input.packageBytes),manifestSha256:resource.sha256,poolIds:input.poolIds});
  membership.push({key:role.key,characterId:role.characterId,expectedRevision:role.expectedRevision});
 }
 const review=preflightPlan({entries,registry,engineCapabilities,pools,target:{buildCode,registrySnapshotSha256:fingerprintRegistry(registry)}});
 const descriptor={schema:'acd-release-candidate/2',requestId,sourceCommit,buildCode,resourceVersion:resource.resourceVersion,
  manifestSha256:resource.sha256,reviewSha256:review.reviewSha256,
  members:membership.sort((a,b)=>a.characterId<b.characterId?-1:a.characterId>b.characterId?1:0)};
 return {descriptor,review,candidateSha256:hash(canonicalBytes(descriptor)),
  status:'READY_FOR_SIGNATURE_VERIFICATION',productionMutation:false,signaturesVerified:false,ownerApprovalRequired:true};
}

/** Recompute the reviewed inputs, then use the unchanged V1 trust checks.
 * expectedCandidateSha256 is the operator's recorded candidate, not an approval.
 * Success does not authorize activation or recruitment.
 */
export async function verifyReleaseCandidate(input,{expectedCandidateSha256,bindings,authorityPublicKey,includeActivationEvidence=false}){
 const candidate=prepareReleaseCandidate(input);
 if(candidate.candidateSha256!==expectedCandidateSha256)fail('CANDIDATE_REVIEW_CHANGED');
 const {descriptor,review}=candidate;
 const {registry}=parseSnapshot(input.snapshot,input.requestId);
 const verified=await verifyBatch({entries:review.plan.roles,registry,
  supportedEngines:new Set(review.evidence.engineCapabilities.map(x=>x.engine)),bindings,authorityPublicKey,
  sourceCommit:descriptor.sourceCommit,clientVersionCode:descriptor.buildCode,includeActivationEvidence});
 if(verified.plan.planSha256!==review.plan.planSha256)fail('CANDIDATE_PLAN_MISMATCH');
 return {...candidate,status:verified.status,signaturesVerified:true,results:verified.results,liveChecksRequired:true};
}
