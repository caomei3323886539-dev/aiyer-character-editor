import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {generateKeyPairSync,sign} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {canonicalBytes,pinnedResourceKey,prepareOfficialBinding} from '../official-resource-authority.mjs';
import {reviewArchive} from '../archive-review.mjs';
import {GROWTH_ENGINE} from '../growth-profile.mjs';
import {prepareReleaseCandidate,verifyReleaseCandidate} from './release-candidate.mjs';
import {prepareAcceptanceActivation} from './batch-activation.mjs';

const cwd=new URL('../../../',import.meta.url);
const requestId='00000000-0000-4000-8000-000000000008', buildCode=292, sourceCommit='a'.repeat(40);
const feliciaBytes=await readFile(new URL('official-characters/CHR-900002/r1/package.json',cwd));
const felicia=JSON.parse(feliciaBytes);
const buildStandard=async()=>{
 const characterId='CHR-920015';
 const stats=Object.fromEntries(Object.entries({hp:1000,mp:100,attack:100,defense:100,speed:20}).map(([stat,base])=>[stat,{base}]));
 const skills=['普通攻击','主力技能','衍生技能','绝招'].map((name,i)=>({name,effect:'造成攻击力的'+(100+i*50)+'%伤害',cost:String(i*10),cooldown:'0'}));
 const assets=['portrait','battle-portrait','avatar'].map((kind,i)=>({kind,path:'assets/character/official/'+characterId+'/r1/'+kind+'.png',sha256:String(i+1).repeat(64),bytes:640+i}));
 const result=await reviewArchive({name:'CI only',race:'天翼族',element:'空数',role:'输出',combat:{level:1,numericDesign:{stats}},skills},
 {characterId,revision:1,publicDescription:'CI only',assets,reviewGrowth:true});
 assert.equal(result.status,'review_only',JSON.stringify(result.blockers));
 return result.package;
};
const standard=await buildStandard();
const role=(key,characterId,expectedRevision=0)=>({key,characterId,expectedRevision});
const row=({key,characterId,expectedRevision})=>({key,characterId,revision:expectedRevision,status:expectedRevision?'published':'reserved'});
const member=(key,pkg,poolIds=[])=>({key,packageBytes:canonicalBytes(pkg),poolIds});
const configure=({onlyFelicia=false}={})=>{
 const roles=[role('felicia',felicia.characterId)];
 const inputs=[{key:'felicia',packageBytes:feliciaBytes,poolIds:['felicia-limited']}];
 const assets=[...felicia.assets];
 if(!onlyFelicia){roles.push(role('new-role',standard.characterId));inputs.push(member('new-role',standard));assets.push(...standard.assets)}
 const files=assets.map(({path,sha256,bytes:size})=>({path,sha256,size}));
 return {requestId,sourceCommit,buildCode,inputs,snapshot:{requestId,roles,registry:roles.map(row)},
  resourceManifestBytes:canonicalBytes({schema:1,clientVersionCode:buildCode,resourceVersion:1,files}),
  engineCapabilities:new Map([[GROWTH_ENGINE,{kind:'standard',minBuildCode:292,characterIds:[]}],
   ['APB-extension/1',{kind:'pinned-extension',minBuildCode:292,characterIds:[felicia.characterId]}]]),
  pools:new Map([['felicia-limited',{allowedCharacterIds:[felicia.characterId],revision:1,configSha256:'f'.repeat(64),status:'browse-only'}]])};
};
function patchManifest(input,fn){const m=JSON.parse(input.resourceManifestBytes);fn(m);input.resourceManifestBytes=canonicalBytes(m)}

test('mixed standard and sealed Felicia batches are stable across input and snapshot row ordering',()=>{
 const f=configure(), a=prepareReleaseCandidate(f);
 f.inputs.reverse();f.snapshot.roles.reverse();f.snapshot.registry.reverse();
 const b=prepareReleaseCandidate(f);
 assert.deepEqual(a,b);
 assert.equal(a.status,'READY_FOR_SIGNATURE_VERIFICATION');assert.equal(a.signaturesVerified,false);
 assert.equal(a.ownerApprovalRequired,true);assert.equal(a.productionMutation,false);
 assert.equal(a.review.evidence.bindings[0].poolStatus,'browse-only');
});

test('review binds full membership, source, exact manifest and pool generation',()=>{
 const initial=prepareReleaseCandidate(configure()).candidateSha256;
 for(const mutate of [
  f=>f.sourceCommit='b'.repeat(40),
  f=>patchManifest(f,m=>m.resourceVersion++),
  f=>{f.pools.get('felicia-limited').revision++},
  f=>{f.pools.get('felicia-limited').configSha256='b'.repeat(64)},
  f=>{f.snapshot.roles[1].key=f.snapshot.registry[1].key=f.inputs[1].key='changed-key'},
  f=>{f.inputs[1].packageBytes=canonicalBytes({...standard,displayName:'Edited'})}
 ]){const f=configure();mutate(f);assert.notEqual(prepareReleaseCandidate(f).candidateSha256,initial)}
});

test('stale catalog, draft collision, retired slot and partial membership fail closed',()=>{
 for(const mutate of [
  f=>{f.snapshot.registry[0].revision=1;f.snapshot.registry[0].status='published'},
  f=>{f.snapshot.registry[1].key=null},
  f=>{f.snapshot.registry[1].revision=1;f.snapshot.registry[1].status='retired'}
 ]){const f=configure();mutate(f);assert.throws(()=>prepareReleaseCandidate(f),/RESERVATION_CATALOG_CHANGED/)}
 const f=configure();f.inputs.pop();assert.throws(()=>prepareReleaseCandidate(f),/RESERVATION_MEMBERSHIP_MISMATCH/);
});

test('canonical role bytes, exact revision, manifest hashes and protected extension are checked',()=>{
 for(const [mutate,error] of [
  [f=>f.inputs[1].packageBytes=Buffer.from(JSON.stringify(standard,null,2)),/NON_CANONICAL/],
  [f=>f.inputs[1].packageBytes=canonicalBytes({...standard,revision:2,assets:standard.assets.map(a=>({...a,path:a.path.replace('/r1/','/r2/')}))}),/CANDIDATE_REVISION_MISMATCH/],
  [f=>patchManifest(f,m=>m.files[0].sha256='b'.repeat(64)),/CANDIDATE_ASSET_MISMATCH/],
  [f=>patchManifest(f,m=>m.files[0].path='assets/../other'),/INVALID_RESOURCE_MANIFEST/],
  [f=>patchManifest(f,m=>m.files.push(m.files[0])),/INVALID_RESOURCE_MANIFEST/],
  [f=>patchManifest(f,m=>m.clientVersionCode++),/INVALID_RESOURCE_MANIFEST/],
  [f=>f.inputs[0].packageBytes=canonicalBytes({...felicia,displayName:'Edited'}),/revision\/engine mismatch/],
  [f=>f.pools.get('felicia-limited').allowedCharacterIds=[],/POOL_TARGET_NOT_IN_APPROVED_ROSTER/]
 ]){const f=configure();mutate(f);assert.throws(()=>prepareReleaseCandidate(f),error)}
});

test('hand off actual Felicia resource signature to unchanged V1 verifier without granting approval',async()=>{
 const input=configure({onlyFelicia:true});
 const [manifestBytes,resourceSignature,resourcePublicKey]=await Promise.all([
  readFile(new URL('resource-updates/292/manifest.json',cwd)),
  readFile(new URL('resource-updates/292/manifest.sig',cwd)),
  pinnedResourceKey()
 ]);
 input.resourceManifestBytes=manifestBytes;
 const {publicKey:authorityPublicKey,privateKey:fixtureKey}=generateKeyPairSync('rsa',{modulusLength:2048});
 const context={approvalId:'ci-owner-fixture-felicia',sourceCommit,clientVersionCode:buildCode,
  expectedRevision:0,characterId:felicia.characterId,minimumResourceVersion:1};
 const binding={context,packageBytes:feliciaBytes,resourceManifestBytes:manifestBytes,resourceSignature,
  repoRoot:fileURLToPath(new URL('resource-updates/292/1/',cwd)),authorityPublicKey,resourcePublicKey};
 const {signingBytes}=await prepareOfficialBinding(binding);
 const finalBinding={...binding,envelopeBytes:signingBytes,authoritySignature:sign('sha256',signingBytes,fixtureKey)};
 const cfg={expectedCandidateSha256:prepareReleaseCandidate(input).candidateSha256,
  bindings:new Map([[felicia.characterId,finalBinding]]),authorityPublicKey};
 const verified=await verifyReleaseCandidate(input,cfg);
 assert.equal(verified.results[0].characterId,felicia.characterId);
 assert.equal(verified.signaturesVerified,true);assert.equal(verified.ownerApprovalRequired,true);
 assert.equal(verified.productionMutation,false);
 await assert.rejects(verifyReleaseCandidate({...input,sourceCommit:'b'.repeat(40)},cfg),/CANDIDATE_REVIEW_CHANGED/);
 const bad={...cfg,bindings:new Map([[felicia.characterId,{...finalBinding,authoritySignature:Buffer.alloc(256)}]])};
 await assert.rejects(verifyReleaseCandidate(input,bad),/signature invalid/);
 await assert.rejects(prepareAcceptanceActivation(input,cfg,123),/BATCH_POOL_ACTIVATION_NOT_CONFIGURED/);
 input.inputs[0].poolIds=[];
 const unbound={...cfg,expectedCandidateSha256:prepareReleaseCandidate(input).candidateSha256};
 const document=await prepareAcceptanceActivation(input,unbound,123);
 assert.equal(document.target,'isolated-acceptance');
 assert.equal(document.members[0].payload.battle_config.engine,'APB-extension/1');
 assert.equal(document.members[0].payload.battle_config.extension.soulRules.schema,'soul-link-v1');
 assert.equal(document.members[0].envelope_sha256,verified.results[0].envelopeSha256);
 await assert.rejects(prepareAcceptanceActivation(input,{...bad,expectedCandidateSha256:unbound.expectedCandidateSha256},123),/signature invalid/);
 if(process.env.ACD_ACTIVATION_FIXTURE) await writeFile(process.env.ACD_ACTIVATION_FIXTURE,Buffer.from(JSON.stringify(document)).toString('base64'));

});

if(process.env.ACD_REGISTRY_FIXTURE) test('native PostgreSQL snapshot flows into mixed release preflight without translation',async()=>{
 const snapshot=JSON.parse(await readFile(process.env.ACD_REGISTRY_FIXTURE,'utf8'));
 const candidate=prepareReleaseCandidate({...configure(),snapshot});
 assert.deepEqual(candidate.descriptor.members,[role('felicia','CHR-900002'),role('new-role','CHR-920015')]);
 assert.equal(snapshot.registry.find(r=>r.characterId==='CHR-900001').revision,2);
 assert.equal(candidate.signaturesVerified,false);
});
