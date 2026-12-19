// Offline preparation on the isolated staging host. Never an HTTP endpoint.
// No signing keys, database credentials or deployment privileges are required.
import {createHash} from 'node:crypto';
import {copyFile,mkdir,realpath,rm,writeFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import {dirname,isAbsolute,join} from 'node:path';
import {canonicalBytes,readApprovedResourcePackage} from '../official-resource-authority.mjs';
import {verifyReleaseCandidate} from './release-candidate.mjs';
import {makeAcceptanceCandidateLoader} from './studio-storage.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');

// input and verification must come from the trusted staging operator, not
// candidate JSON or the browser. CI and the snapshot are checked again online.
export async function stageVerifiedStudioCandidate({root,input,verification,ciRunId}){
 if(typeof root!=='string'||!isAbsolute(root)||!Number.isSafeInteger(ciRunId)||ciRunId<1)
  throw Error('INVALID_STUDIO_BUNDLE_CONFIG');
 const {results,descriptor:release,candidateSha256}=await verifyReleaseCandidate(input,verification);
 const {requestId,sourceCommit,buildCode}=release;
 const {bindings,authorityPublicKey}=verification;
 const entries=new Map(input.inputs.map(x=>[x.key,x]));
 const assets=new Map();
 let manifestSignature;
 const roles=release.members.map(row=>{
  const b=bindings.get(row.characterId), entry=entries.get(row.key);
  if(!b.packageBytes.equals(entry.packageBytes)||!b.resourceManifestBytes.equals(input.resourceManifestBytes)||
     (manifestSignature&&!manifestSignature.equals(b.resourceSignature)))
   throw Error('STUDIO_BUNDLE_BINDING_MISMATCH');
  manifestSignature=b.resourceSignature;
  for(const a of readApprovedResourcePackage(entry.packageBytes).assets){
   if(!assets.has(a.path))assets.set(a.path,{sha256:a.sha256,bytes:a.bytes,root:b.repoRoot});
   else if(assets.get(a.path).sha256!==a.sha256)throw Error('STUDIO_BUNDLE_ASSET_MISMATCH');
  }
  const verified=results.find(v=>v.characterId===row.characterId);
  return {...row,minimumResourceVersion:b.context.minimumResourceVersion,approvalId:verified.approvalId,
   poolIds:entry.poolIds,packageSha256:verified.packageSha256,envelopeSha256:verified.envelopeSha256,
   authoritySignatureSha256:hash(b.authoritySignature)};
 });
 const descriptorBytes=canonicalBytes({schema:'acd-studio-staged-candidate/1',target:'isolated-acceptance',
  requestId,sourceCommit,buildCode,ciRunId,expectedCandidateSha256:candidateSha256,
  manifestSha256:release.manifestSha256,resourceSignatureSha256:hash(manifestSignature),roles});
 const descriptorSha256=hash(descriptorBytes);
 const folder=join(await realpath(root),requestId);
 // Existing requests are immutable, including after successful retries.
 await mkdir(folder,{mode:0o700});
 const objectInventory=[];
 const put=async(path,bytes)=>{
  await writeFile(join(folder,path),bytes,{flag:'wx',mode:0o600});
  objectInventory.push({path,bytes:bytes.length,sha256:hash(bytes)});
 };
 try{
  await put('manifest.json',input.resourceManifestBytes);
  await put('manifest.sig',manifestSignature);
  for(const {characterId} of roles){
   const b=bindings.get(characterId), path='roles/'+characterId;
   await mkdir(join(folder,path),{recursive:true,mode:0o700});
   await put(path+'/package.json',b.packageBytes);
   await put(path+'/envelope.json',b.envelopeBytes);
   await put(path+'/owner.sig',b.authoritySignature);
  }
  for(const [path,a] of assets){
   // The already-verified candidate only permits safe manifest-relative paths.
   const sourceRoot=await realpath(a.root), from=join(sourceRoot,path), to=join(folder,'resources',path);
   if(await realpath(from)!==from)throw Error('STUDIO_BUNDLE_ASSET_PATH');
   await mkdir(dirname(to),{recursive:true,mode:0o700});
   await copyFile(from,to,constants.COPYFILE_EXCL);
   objectInventory.push({path:'resources/'+path,bytes:a.bytes,sha256:a.sha256});
  }
  await put('candidate.json',descriptorBytes);
  // Verify the actual destination bytes using the exact hosted loader, then
  // verify the old signatures again. Do not return a pin for a partial copy.
  const read=makeAcceptanceCandidateLoader({root,approvedDescriptors:new Map([[requestId,descriptorSha256]]),
   db:{snapshot:async()=>input.snapshot},engineCapabilities:input.engineCapabilities});
  const staged=await read(requestId);
  await verifyReleaseCandidate({...staged.input,pools:input.pools},
   {expectedCandidateSha256:candidateSha256,bindings:staged.bindings,authorityPublicKey});
  return {requestId,descriptorSha256,candidateSha256,ciRunId,objectInventory,
   status:'STAGED_FILES_VERIFIED_OFFLINE',ownerApprovalRequired:true,productionMutation:false};
 }catch(error){
  await rm(folder,{force:true,recursive:true});
  throw error;
 }
}
