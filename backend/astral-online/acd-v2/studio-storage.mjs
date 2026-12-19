// Private staging host only: neither uploaded files nor client requests can
// pick a candidate path, CI run, verifier context, database or environment.
import {createHash} from 'node:crypto';
import {constants} from 'node:fs';
import {open,realpath} from 'node:fs/promises';
import {isAbsolute,join} from 'node:path';
import {makeStagingCandidateMaterializer} from './studio-private-objects.mjs';
import {makeAcceptanceStudioHandler} from './studio-http.mjs';

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const sha=/^[a-f0-9]{64}$/;
const git=/^[a-f0-9]{40}$/;
const character=/^CHR-(?!000000)[0-9]{6}$/;
const key=/^[a-z0-9][a-z0-9-]{0,62}$/;
const approval=/^[a-zA-Z0-9_-]{8,100}$/;
const matches=(re,x)=>typeof x==='string'&&re.test(x);
const n=(x,lo,hi=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=lo&&x<=hi;
const exact=(o,fields)=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype&&
 Object.keys(o).length===fields.length&&fields.every(f=>Object.hasOwn(o,f));
const digest=b=>createHash('sha256').update(b).digest('hex');
const fail=code=>{throw Error(code)};

async function readPinned(root,path,hash,max){
 const name=join(root,path);
 if(await realpath(name)!==name)fail('STAGED_CANDIDATE_PATH');
 const fd=await open(name,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  const stat=await fd.stat();
  if(!stat.isFile()||!n(stat.size,1,max))fail('STAGED_CANDIDATE_SIZE');
  const bytes=Buffer.alloc(stat.size+1);
  let count=0;
  while(count<bytes.length){
   const {bytesRead}=await fd.read(bytes,count,bytes.length-count,count);
   if(!bytesRead)break;
   count+=bytesRead;
  }
  if(count!==stat.size||digest(bytes.subarray(0,count))!==hash)fail('STAGED_CANDIDATE_INTEGRITY');
  return bytes.subarray(0,count);
 }finally{await fd.close()}
}

export function makeAcceptanceCandidateLoader({root,approvedDescriptors,db,engineCapabilities}){
 if(typeof root!=='string'||!isAbsolute(root)||!(approvedDescriptors instanceof Map)||
  !(engineCapabilities instanceof Map)||typeof db?.snapshot!=='function')fail('INVALID_STAGED_CANDIDATE_CONFIG');
 const pins=new Map(approvedDescriptors);
 for(const [id,hash] of pins)if(!matches(uuid,id)||!matches(sha,hash))fail('INVALID_STAGED_CANDIDATE_CONFIG');
 const engines=structuredClone(engineCapabilities);
 return async function loadCandidate(requestId){
  if(!matches(uuid,requestId)||!pins.has(requestId))return null;
  const folder=join(await realpath(root),requestId);
  if(await realpath(folder)!==folder)fail('STAGED_CANDIDATE_PATH');
  const descriptor=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(
   await readPinned(folder,'candidate.json',pins.get(requestId),200_000)));
  const {schema,target,sourceCommit,buildCode,ciRunId,expectedCandidateSha256,manifestSha256,resourceSignatureSha256,roles}=descriptor;
  if(!exact(descriptor,['schema','target','requestId','sourceCommit','buildCode','ciRunId','expectedCandidateSha256',
   'manifestSha256','resourceSignatureSha256','roles'])||schema!=='acd-studio-staged-candidate/1'||target!=='isolated-acceptance'||
   descriptor.requestId!==requestId||!matches(git,sourceCommit)||!n(buildCode,131)||
   !n(ciRunId,1)||![expectedCandidateSha256,manifestSha256,resourceSignatureSha256].every(x=>matches(sha,x))||
   !Array.isArray(roles)||!n(roles.length,1,100))fail('INVALID_STAGED_CANDIDATE');
  const snapshot=await db.snapshot(requestId);
  if(!snapshot||snapshot.requestId!==requestId)fail('BATCH_CANDIDATE_MISMATCH');
  const resourceManifestBytes=await readPinned(folder,'manifest.json',manifestSha256,2_000_000);
  const resourceSignature=await readPinned(folder,'manifest.sig',resourceSignatureSha256,1024);
  const repoRoot=join(folder,'resources');
  if(await realpath(repoRoot)!==repoRoot)fail('STAGED_CANDIDATE_PATH');
  const inputs=[],bindings=new Map(),keys=new Set();
  let remaining=32_000_000;
  for(const r of roles){
   if(!exact(r,['key','characterId','expectedRevision','minimumResourceVersion','approvalId','poolIds',
    'packageSha256','envelopeSha256','authoritySignatureSha256'])||
    !matches(key,r.key)||keys.has(r.key)||!matches(character,r.characterId)||bindings.has(r.characterId)||
    !n(r.expectedRevision,0,2147483646)||!n(r.minimumResourceVersion,1)||!matches(approval,r.approvalId)||
    !Array.isArray(r.poolIds)||r.poolIds.length>100||r.poolIds.some(p=>!matches(key,p))||
    ![r.packageSha256,r.envelopeSha256,r.authoritySignatureSha256].every(x=>matches(sha,x)))
     fail('INVALID_STAGED_CANDIDATE_MEMBER');
   const stem='roles/'+r.characterId;
   const packageBytes=await readPinned(folder,stem+'/package.json',r.packageSha256,Math.min(remaining,4_000_000));
   remaining-=packageBytes.length;
   const envelopeBytes=await readPinned(folder,stem+'/envelope.json',r.envelopeSha256,32000);
   const authoritySignature=await readPinned(folder,stem+'/owner.sig',r.authoritySignatureSha256,1024);
   inputs.push({key:r.key,packageBytes,poolIds:r.poolIds});
   keys.add(r.key);
   const {characterId,approvalId,expectedRevision,minimumResourceVersion}=r;
   bindings.set(characterId,{context:{characterId,approvalId,expectedRevision,minimumResourceVersion,
    sourceCommit,clientVersionCode:buildCode},packageBytes,resourceManifestBytes,resourceSignature,
    envelopeBytes,authoritySignature,repoRoot});
  }
  return {input:{requestId,sourceCommit,buildCode,resourceManifestBytes,inputs,snapshot,
   engineCapabilities:structuredClone(engines),pools:new Map()},ciRunId,expectedCandidateSha256,bindings};
 };
}

export const studioStatements=Object.freeze({
 snapshot:'select astral_acd_studio_private.snapshot($1::uuid) as value',
 insert:'select astral_acd_studio_private.save_review($1::jsonb,$2::jsonb)',
 get:'select astral_acd_studio_private.read_review($1::uuid,$2::uuid,$3::uuid) as value',
 confirm:'select astral_acd_studio_private.confirm_review($1::jsonb,$2::jsonb) as value',
});
const safeErrors=new Set(['BATCH_OWNER_SESSION_CHANGED','BATCH_REVIEW_INVALID','BATCH_AUTHORITY_CHANGED',
 'BATCH_AUTHORIZATION_INACTIVE','BATCH_OWNER_REQUIRED','AUTHORITY_LOCKED']);
export function makeAcceptanceStudioStore(query){
 if(typeof query!=='function')fail('INVALID_STUDIO_STORE');
 const value=async(statement,args)=>{
  try{return (await query(statement,args)).rows[0]?.value??null}
  catch(err){
   if(err?.code==='P0001'&&safeErrors.has(err.message))fail(err.message);
   fail('STUDIO_STORAGE_UNAVAILABLE');
  }
 };
 return {
  snapshot:id=>value(studioStatements.snapshot,[id]),
  insert:({record,document})=>value(studioStatements.insert,[JSON.stringify(record),JSON.stringify(document)]),
  get:(id,owner)=>value(studioStatements.get,[id,owner.id,owner.sessionId]),
  confirmExact:({record,document})=>value(studioStatements.confirm,[JSON.stringify(record),JSON.stringify(document)]),
 };
}

// Only wire the existing isolated project. Supply an operator connection to
// that project through trusted deployment, not a Data API key or browser RPC.
export function makeStoredAcceptanceStudio({origin,projectRef,query,candidates,auth,ci,recruitment,authorityPublicKey,clock}){
 if(projectRef!=='ertlbibrsblzyhlijmir')fail('STUDIO_ACCEPTANCE_PROJECT_REQUIRED');
 const db=makeAcceptanceStudioStore(query);
 const remote=candidates?.approvedObjects!==undefined;
 if(remote&&(candidates.root!==undefined||candidates.approvedDescriptors!==undefined))
  fail('INVALID_STAGED_CANDIDATE_CONFIG');
 const materialize=remote?makeStagingCandidateMaterializer(candidates):null;
 const loadCandidate=remote?async id=>{
  const staged=await materialize(id);
  if(!staged)return null;
  try{
   const read=makeAcceptanceCandidateLoader({root:staged.root,
    approvedDescriptors:new Map([[id,staged.descriptorSha256]]),db,
    engineCapabilities:candidates.engineCapabilities});
   const result=await read(id);
   return {...result,cleanup:staged.cleanup};
  }catch(err){await staged.cleanup();throw err}
 }:makeAcceptanceCandidateLoader({...candidates,db});
 return makeAcceptanceStudioHandler({origin,confirmation:{auth,ci,recruitment,authorityPublicKey,
  loadCandidate,reviews:db,clock}});
}
