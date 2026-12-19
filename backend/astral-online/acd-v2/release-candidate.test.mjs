import {prepareForwardRollback} from './rollback-plan.mjs';
import {ACCEPTANCE_EDGE_ORIGIN,ACCEPTANCE_STUDIO_ORIGIN,makeAcceptanceEdgeFetch,makeAcceptanceEdgeIngress} from './studio-edge.mjs';
import {stageVerifiedStudioCandidate} from './studio-candidate-bundle.mjs';
import {listenAcceptanceStudio} from './studio-server.mjs';
import {makeAcceptanceStudioHandler} from './studio-http.mjs';
import {makeAcceptanceStudioClient} from './studio-browser.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,symlink,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {makeStoredAcceptanceStudio,makeAcceptanceCandidateLoader} from './studio-storage.mjs';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {canonicalBytes,pinnedResourceKey,prepareOfficialBinding} from '../official-resource-authority.mjs';
import {reviewArchive} from '../archive-review.mjs';
import {GROWTH_ENGINE} from '../growth-profile.mjs';
import {prepareReleaseCandidate,verifyReleaseCandidate} from './release-candidate.mjs';
import {prepareAcceptanceActivation} from './batch-activation.mjs';
import {makeAcceptanceOwnerConfirmation} from './owner-confirmation.mjs';
import {indexApprovedRecruitment} from './recruitment-snapshot.mjs';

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
test('prepare a forward rollback without replacing current or archived role data',()=>{
 const r2={...standard,revision:2,displayName:'CI R2',assets:standard.assets.map(a=>({...a,path:a.path.replace('/r1/','/r2/')}))};
 const hash=b=>createHash('sha256').update(b).digest('hex');
 const currentBytes=canonicalBytes(r2),previousBytes=canonicalBytes(standard);
 const request={characterId:standard.characterId,expectedCurrentRevision:2,currentBytes,previousBytes,
  currentSha256:hash(currentBytes),previousSha256:hash(previousBytes)};
 const plan=prepareForwardRollback(request);
 const draft=JSON.parse(plan.candidateBytes);
 assert.equal(draft.characterId,standard.characterId);
 assert.equal(draft.revision,3);
 assert.equal(draft.displayName,standard.displayName);
 assert.deepEqual(draft.battleConfig,standard.battleConfig);
 assert.equal(plan.status,'ROLLBACK_DRAFT_NOT_SIGNED');
 assert.equal(plan.requiresNewSignedResources,true);assert.equal(plan.requiresNewOwnerApproval,true);
 assert.equal(plan.productionMutation,false);
 assert.equal(plan.assetCopies.length,3);
 assert.ok(plan.assetCopies.every(x=>x.from.includes('/r1/')&&x.to.includes('/r3/')));
 assert.equal(prepareForwardRollback(request).planSha256,plan.planSha256);
 assert.equal(JSON.parse(currentBytes).displayName,'CI R2');
 assert.throws(()=>prepareForwardRollback({...request,expectedCurrentRevision:3}),/ROLLBACK_HISTORY_MISMATCH/);
 assert.throws(()=>prepareForwardRollback({...request,previousBytes:currentBytes}),/ROLLBACK_ARCHIVE_PIN_MISMATCH/);
 assert.throws(()=>prepareForwardRollback({...request,characterId:felicia.characterId}),/ROLLBACK_HISTORY_MISMATCH/);
});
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

test('hand off actual Felicia resource signature to unchanged V1 verifier without granting approval',async t=>{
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

 const ownerId='ba977544-7ffb-4f30-a4be-34002b39c681';
 const sessionId='0dab8ea3-dc57-44ea-a940-637a6ebc70fd';
 const otherSession='0dab8ea3-dc57-44ea-a940-637a6ebc70fe';
 const token=(sid=sessionId,aal='aal2')=>'eyJhbGciOiJSUzI1NiJ9.'+
  Buffer.from(JSON.stringify({sub:ownerId,session_id:sid,aal,exp:Date.now()/1000+1000})).toString('base64url')+'.fixture';
 let live=true, authority='owner', runAttempt=1, complete=true, now=Date.now(), successes=0;
 const workflow=Buffer.from('approved fixture workflow');
 const branch='release-fixture';
 const repository={full_name:'caomei3323886539-dev/aiyer-character-editor'};
 const goodJobs=['account-client','database','gateway','hosted-smoke','publisher'];
 const records=new Map();
 const rosterBytes=await readFile(new URL('assets/recruitment/season-one.json',cwd));
 let approvedSource={commit:'a'.repeat(40),revision:1,sha256:createHash('sha256').update(rosterBytes).digest('hex')};
 const pinned=snapshot=>indexApprovedRecruitment(rosterBytes,snapshot).pools;
 const linked={...input,pools:pinned(approvedSource),inputs:[{...input.inputs[0],poolIds:['limited-felicia-s1']}]};
 const linkedDigest=prepareReleaseCandidate(linked).candidateSha256;
 let poolMode=false;
 const confirmationConfig={
  auth:{publicKey:'sb_publishable_fixture',fetcher:async url=>{
   const u=new URL(url);
   assert.equal(u.origin,'https://ertlbibrsblzyhlijmir.supabase.co');
   if(u.pathname==='/auth/v1/user')return Response.json({id:ownerId,role:'authenticated',is_anonymous:false,
    email_confirmed_at:'2025-01-01T00:00:00Z',factors:[{factor_type:'totp',status:'verified'}]});
   if(u.pathname==='/rest/v1/rpc/astral_account')return Response.json({user_id:ownerId,status:'active',authority});
   assert.equal(u.pathname,'/rest/v1/rpc/astral_operator_status');
   return Response.json({schemaVersion:1,authority,sessionActive:live,mfaSession:true,totpBound:true});
  }},
  ci:{branch,workflowSha256:createHash('sha256').update(workflow).digest('hex'),fetcher:async url=>{
   const p=new URL(url).pathname;
   if(p.endsWith('/actions/runs/123'))return Response.json({id:123,head_sha:sourceCommit,head_branch:branch,repository,head_repository:repository,
    run_attempt:runAttempt,path:'.github/workflows/astral-online-foundation.yml',status:'completed',conclusion:'success'});
   if(p.includes('/contents/'))return Response.json({encoding:'base64',content:workflow.toString('base64')});
   assert.ok(p.endsWith('/attempts/'+runAttempt+'/jobs'));
   return Response.json({total_count:5,jobs:goodJobs.map((name,i)=>({name,head_sha:sourceCommit,status:'completed',
    conclusion:complete||i?'success':'failure'}))});
  }},
  authorityPublicKey,
  recruitment:{getApprovedSource:async()=>approvedSource,fetcher:async()=>new Response(rosterBytes)},
  loadCandidate:async()=>({
   // Ignore even an empty or mislabeled map from the candidate loader.
   input:poolMode?{...linked,pools:new Map()}:input,ciRunId:123,
   expectedCandidateSha256:poolMode?linkedDigest:unbound.expectedCandidateSha256,bindings:unbound.bindings
  }),
  reviews:{
   insert:async({record,document:reviewed})=>{assert.deepEqual(reviewed,document);records.set(record.reviewId,record)},
   get:async id=>records.get(id),
   confirmExact:async({record,document:confirmed})=>{
    assert.deepEqual(confirmed,document);successes++;return {authorizationId:record.reviewId,status:'AUTHORIZED_NOT_ACTIVATED'}
   },
  },
  clock:()=>now,
 };
 const service=makeAcceptanceOwnerConfirmation(confirmationConfig);
 await assert.rejects(service.review({accessToken:token(sessionId,'aal1'),requestId}),/TOTP MFA required/);
 authority='admin';
 await assert.rejects(service.review({accessToken:token(),requestId}),/Owner required/);
 authority='owner';
 const view=await service.review({accessToken:token(),requestId});
 const confirmation={accessToken:token(),reviewId:view.reviewId,reviewSha256:view.reviewSha256};
 assert.equal(view.activationReady,false);assert.equal(view.ciAttempt,1);assert.equal(records.size,1);
 assert.deepEqual(view.roles,[{characterId:felicia.characterId,revision:1}]);
 await assert.rejects(service.confirm({...confirmation,accessToken:token(otherSession)}),/BATCH_REVIEW_INVALID/);
 await assert.rejects(service.confirm({...confirmation,reviewSha256:'f'.repeat(64)}),/BATCH_REVIEW_INVALID/);
 live=false;
 await assert.rejects(service.confirm(confirmation),/live operator MFA session required/);
 live=true;
 complete=false;
 await assert.rejects(service.confirm(confirmation),/CI jobs incomplete/);
 complete=true;
 runAttempt=2;
 await assert.rejects(service.confirm(confirmation),/BATCH_REVIEW_CHANGED/);
 assert.equal(successes,0);
 runAttempt=1;
 assert.equal((await service.confirm(confirmation)).status,'AUTHORIZED_NOT_ACTIVATED');
 now=view.expiresAt;
 await assert.rejects(service.confirm(confirmation),/BATCH_REVIEW_INVALID/);
 assert.equal(successes,1);
 poolMode=true;
 const withPool=await service.review({accessToken:token(),requestId});
 assert.equal(withPool.status,'POOL_REVIEW_ONLY');
 assert.equal(withPool.poolCheck.bindings[0].poolId,'limited-felicia-s1');
 assert.equal(withPool.poolCheck.bindings[0].poolStatus,'browse-only');
 assert.equal(withPool.poolCheck.bindings[0].slotCount,13);
 assert.equal(withPool.poolCheck.bindings[0].unresolvedConfigSlotCount,12);
 assert.equal(withPool.authorizationReady,false);
 assert.equal(withPool.reviewId,null);
 assert.equal(records.size,1);
 await assert.rejects(service.confirm({accessToken:token(),reviewId:withPool.reviewId,reviewSha256:withPool.reviewSha256}),/INVALID_BATCH_REVIEW/);
 approvedSource={...approvedSource,revision:2};
 await assert.rejects(service.review({accessToken:token(),requestId}),/CANDIDATE_REVIEW_CHANGED/);
 assert.equal(successes,1);


 const origin='https://acd-studio.acceptance.test';
 const handler=makeAcceptanceStudioHandler({origin,confirmation:confirmationConfig});
 let sessionToken=token();
 const submit=(path,init)=>handler(new Request(origin+path,{...init,headers:{...init.headers,origin}}));
 const browser=makeAcceptanceStudioClient({getAccessToken:async()=>sessionToken,fetcher:submit,clock:()=>now});
 const route=(path,body,headers={})=>handler(new Request(origin+'/acd-v2/owner/'+path,{method:'POST',
  body:JSON.stringify(body),headers:{'content-type':'application/json',authorization:'Bearer '+sessionToken,origin,...headers}}));
 const noActivate=await route('activate',{requestId});
 assert.equal(noActivate.status,404);
 assert.equal((await route('review',{requestId,environment:'production'})).status,400);
 assert.equal((await route('review',{requestId},{origin:'https://elsewhere.test'})).status,403);
 assert.equal((await route('review',{requestId},{authorization:''})).status,401);
 assert.equal((await route('review',{data:'x'.repeat(3000)})).status,400);
 assert.equal(noActivate.headers.get('cache-control'),'no-store');
 approvedSource={...approvedSource,revision:1};
 const linkedPreview=await browser.review(requestId);
 assert.equal(linkedPreview.canConfirm,false);
 await assert.rejects(browser.confirm(),/REVIEW_NOT_CONFIRMABLE/);
 poolMode=false;
 assert.equal((await browser.review(requestId)).canConfirm,true);
 sessionToken=token(otherSession);
 await assert.rejects(browser.confirm(),/BATCH_REVIEW_INVALID/);
 sessionToken=token();
 assert.equal((await browser.review(requestId)).canConfirm,true);
 const approvedViaBrowser=await browser.confirm();
 assert.equal(approvedViaBrowser.status,'AUTHORIZED_NOT_ACTIVATED');
 await assert.rejects(browser.confirm(),/REVIEW_NOT_CONFIRMABLE/);
 assert.equal(successes,2);
 await t.test('stored Studio serves pinned files and uses only the private review and snapshot statements',async t=>{
  const root=await mkdtemp(join(tmpdir(),'acd-studio-storage-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const dir=join(root,requestId);
  const roleDir=join(dir,'roles',felicia.characterId);
  const hash=b=>createHash('sha256').update(b).digest('hex');
  const config={root,input,verification:unbound,ciRunId:123};
  await assert.rejects(stageVerifiedStudioCandidate({...config,verification:{...bad,
   expectedCandidateSha256:unbound.expectedCandidateSha256}}),/signature invalid/);
  const staged=await stageVerifiedStudioCandidate(config);
  assert.equal(staged.status,'STAGED_FILES_VERIFIED_OFFLINE');
  assert.equal(staged.ownerApprovalRequired,true);
  await assert.rejects(stageVerifiedStudioCandidate(config),{code:'EEXIST'});
  const descriptorBytes=await readFile(join(dir,'candidate.json'));
  const descriptor=JSON.parse(descriptorBytes);
  assert.equal(staged.descriptorSha256,hash(descriptorBytes));
  const approvedDescriptors=new Map([[requestId,staged.descriptorSha256]]);
  const candidates={root,approvedDescriptors,engineCapabilities:input.engineCapabilities};
  const store=new Map();
  let snaps=0, confirms=0, revokedAtWrite=false, failStore=false;
  const query=async(statement,params)=>{
   if(failStore)throw Error('internal staging connection failure');
   const value=value=>({rows:[{value}]});
   if(statement==='select astral_acd_studio_private.snapshot($1::uuid) as value'){
    assert.deepEqual(params,[requestId]);snaps++;return value(input.snapshot);
   }
   if(statement==='select astral_acd_studio_private.read_review($1::uuid,$2::uuid,$3::uuid) as value'){assert.deepEqual(params.slice(1),[ownerId,sessionId]);return value(store.get(params[0])?.record??null);}
   const [record,doc]=params.map(raw=>JSON.parse(raw));
   assert.deepEqual(doc,document);
   if(statement==='select astral_acd_studio_private.save_review($1::jsonb,$2::jsonb)'){
    store.set(record.reviewId,{record,doc});return value(null);
   }
   assert.equal(statement,'select astral_acd_studio_private.confirm_review($1::jsonb,$2::jsonb) as value');
   assert.deepEqual(store.get(record.reviewId),{record,doc});
   if(revokedAtWrite)throw Object.assign(Error('BATCH_OWNER_SESSION_CHANGED'),{code:'P0001'});
   confirms++;return value({authorizationId:record.reviewId,status:'AUTHORIZED_NOT_ACTIVATED'});
  };
  const deps={origin,query,candidates,auth:confirmationConfig.auth,ci:confirmationConfig.ci,authorityPublicKey};
  assert.throws(()=>makeStoredAcceptanceStudio({...deps,projectRef:'production'}),/STUDIO_ACCEPTANCE_PROJECT_REQUIRED/);
  const stored=makeStoredAcceptanceStudio({...deps,projectRef:'ertlbibrsblzyhlijmir'});
  // The loopback server is a Node-only deployment target. Deno exercises
  // the same candidate and policy below through its Fetch API ingress.
  const edgeOnly=process.env.ACD_TEST_EDGE_ONLY==='1';
  if(!edgeOnly){
   const listener=await listenAcceptanceStudio({origin,handle:stored});
   t.after(listener.close);
   const client=makeAcceptanceStudioClient({getAccessToken:async()=>token(),fetcher:(path,init)=>
    fetch(listener.localOrigin+path,{...init,headers:{...init.headers,origin}})});
   const unknown='00000000-0000-4000-8000-000000000009';
   await assert.rejects(client.review(unknown),/BATCH_CANDIDATE_MISSING/);
   assert.equal(snaps,0);
   assert.equal((await client.review(requestId)).canConfirm,true);
   revokedAtWrite=true;
   await assert.rejects(client.confirm(),/BATCH_OWNER_SESSION_CHANGED/);
   assert.equal(confirms,0);
   revokedAtWrite=false;
   await client.review(requestId);
   assert.equal((await client.confirm()).status,'AUTHORIZED_NOT_ACTIVATED');
   assert.equal(confirms,1);
   failStore=true;
   await assert.rejects(client.review(requestId),/STUDIO_STORAGE_UNAVAILABLE/);
   failStore=false;
  }
  const prefix=ACCEPTANCE_EDGE_ORIGIN+'/storage/v1/object/sign/acd-v2-private-review/'+requestId+'/';
  const files=staged.objectInventory.map(file=>({...file,
   signedUrl:prefix+file.path+'?token=fixture-storage-read-token'}));
  let storageCalls=0;
  const objects={approvedObjects:new Map([[requestId,files]]),engineCapabilities:input.engineCapabilities,
   fetcher:async(url,init)=>{
    const file=files.find(x=>x.signedUrl===url);
    assert.ok(file);assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');
    storageCalls++;
    return new Response(await readFile(join(dir,file.path)));
   }};
  const edgeHandle=makeAcceptanceEdgeIngress({handle:makeStoredAcceptanceStudio({...deps,candidates:objects,
   origin:ACCEPTANCE_STUDIO_ORIGIN,projectRef:'ertlbibrsblzyhlijmir'})});
  const edgeClient=makeAcceptanceStudioClient({getAccessToken:async()=>token(),
   fetcher:makeAcceptanceEdgeFetch({fetcher:(url,init)=>edgeHandle(new Request(url,{
    ...init,headers:{...init.headers,origin:ACCEPTANCE_STUDIO_ORIGIN},
   }))})});
  assert.equal((await edgeClient.review(requestId)).canConfirm,true);
  assert.equal((await edgeClient.confirm()).status,'AUTHORIZED_NOT_ACTIVATED');
  assert.equal(confirms,edgeOnly?1:2);
  assert.equal(storageCalls,2*files.length);
  const loader=makeAcceptanceCandidateLoader({...candidates,db:{snapshot:async()=>input.snapshot}});
  approvedDescriptors.clear();
  assert.equal((await loader(requestId)).ciRunId,123);
  await writeFile(join(dir,'candidate.json'),canonicalBytes({...descriptor,ciRunId:124}));
  await assert.rejects(loader(requestId),/STAGED_CANDIDATE_INTEGRITY/);
  await writeFile(join(dir,'candidate.json'),descriptorBytes);
  await writeFile(join(roleDir,'package.json'),Buffer.from('replacement'));
  await assert.rejects(loader(requestId),/STAGED_CANDIDATE_INTEGRITY/);
  if(!edgeOnly){
   await rm(join(roleDir,'package.json'));
   await symlink(join(dir,'manifest.json'),join(roleDir,'package.json'));
   await assert.rejects(loader(requestId),/STAGED_CANDIDATE_PATH/);
  }
 });
 if(process.env.ACD_ACTIVATION_FIXTURE) await writeFile(process.env.ACD_ACTIVATION_FIXTURE,Buffer.from(JSON.stringify(document)).toString('base64'));

});

if(process.env.ACD_REGISTRY_FIXTURE) test('native PostgreSQL snapshot flows into mixed release preflight without translation',async()=>{
 const snapshot=JSON.parse(await readFile(process.env.ACD_REGISTRY_FIXTURE,'utf8'));
 const candidate=prepareReleaseCandidate({...configure(),snapshot});
 assert.deepEqual(candidate.descriptor.members,[role('felicia','CHR-900002'),role('new-role','CHR-920015')]);
 assert.equal(snapshot.registry.find(r=>r.characterId==='CHR-900001').revision,2);
 assert.equal(candidate.signaturesVerified,false);
});
