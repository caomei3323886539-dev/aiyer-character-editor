import test from 'node:test';import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {createHash,generateKeyPairSync,sign} from 'node:crypto';import {deflateSync} from 'node:zlib';import {crc32,probePng} from '../backend/astral-online/equipment-png-profile.mjs';import {canonicalBytes} from '../backend/astral-online/equipment-release-workbench.mjs';import {inspectCandidate,verifyOfficialEquipmentReview,signBattleCandidate} from '../backend/astral-online/equipment-official-review.mjs';
const require=createRequire(import.meta.url),E=require('../astral-equipment-studio.js'),P=require('../astral-equipment-package.js'),A=require('../astral-equipment-art.js'),h=b=>createHash('sha256').update(b).digest('hex'),keys=generateKeyPairSync('rsa',{modulusLength:2048}),battleKeys=generateKeyPairSync('rsa',{modulusLength:2048}),fp=k=>h(k.publicKey.export({type:'spki',format:'der'}));
function chunk(type,b){const t=Buffer.from(type),n=Buffer.alloc(4),c=Buffer.alloc(4);n.writeUInt32BE(b.length);c.writeUInt32BE(crc32(Buffer.concat([t,b])));return Buffer.concat([n,t,b,c])}
function png(w,h){const head=Buffer.alloc(13);head.writeUInt32BE(w);head.writeUInt32BE(h,4);head[8]=8;head[9]=6;const raster=Buffer.alloc((w*4+1)*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const o=y*(w*4+1)+1+x*4;raster[o]=42;raster[o+1]=124;raster[o+2]=220;raster[o+3]=x<w/2?0:255}return 'data:image/png;base64,'+Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',head),chunk('IDAT',deflateSync(raster)),chunk('IEND',Buffer.alloc(0))]).toString('base64')}
async function fixture(type,patch=()=>{}){const d=E.template(type,'official-'+type);d.data.name='Synthetic review';patch(d.data);d.schema=2;const side=type==='contract'?128:256;d.art={schema:1,original:await A.meta(png(32,32),A.MAX_ART,1024),thumbnail:await A.meta(png(side,side),A.MAX_THUMB,side)};const packageBytes=Buffer.from(JSON.stringify(await P.create(d,probePng))),i=await inspectCandidate(packageBytes),now=Date.now(),sourceCommit='a'.repeat(40),window={issuedAt:now-1000,expiresAt:now+3600000},common={identity:i.identity,sourceCommit,...window},resource={...common,policy:'astral-equipment-resource-review-v1',registrySequence:3,assets:i.assets},battle={...common,policy:'astral-equipment-battle-review-v1',scope:'static-only',decision:'approved',previewSha256:i.previewSha256},registry={policy:'astral-equipment-resource-registry-v1',sequence:3,...window,entries:[{identity:i.identity,sourceCommit,assets:i.assets,status:'active'}]};
const encode=(x,k)=>{const bytes=canonicalBytes(x);return [bytes,sign('sha256',bytes,k.privateKey)]};const [resourceBytes,resourceSignature]=encode(resource,keys),[battleBytes,battleSignature]=encode(battle,battleKeys),[registryBytes,registrySignature]=encode(registry,keys);
return {input:{packageBytes,sourceCommit,resourceBytes,resourceSignature,battleBytes,battleSignature,registryBytes,registrySignature,resourcePublicKey:keys.publicKey,resourceFingerprint:fp(keys),battlePublicKey:battleKeys.publicKey,battleFingerprint:fp(battleKeys),minimumRegistrySequence:3,now},registry,battle,encode}}
test('all three static candidate categories verify actual transparent PNG and independent signatures',async()=>{for(const type of E.TYPES){const {input}=await fixture(type),r=await verifyOfficialEquipmentReview(input);assert.equal(r.status,'verified_static_candidate');assert.equal(r.identity.type,type);assert.equal(r.registrySequence,3);assert.equal(r.issuanceEnabled,false)}});
test('signed registry withdrawal, replay, wrong key, missing entry and stale evidence rejected',async()=>{const {input,registry,encode}=await fixture('weapon');for(const update of [{entries:[]},{entries:registry.entries.map(e=>({...e,status:'withdrawn'}))},{sequence:2},{expiresAt:input.now-1},{entries:[...registry.entries,...registry.entries]}]){const [registryBytes,registrySignature]=encode({...registry,...update},keys);await assert.rejects(verifyOfficialEquipmentReview({...input,registryBytes,registrySignature}))}await assert.rejects(verifyOfficialEquipmentReview({...input,battleSignature:input.registrySignature}));await assert.rejects(verifyOfficialEquipmentReview({...input,sourceCommit:'b'.repeat(40)}))});

import {makeLockedOfficialReview} from '../backend/astral-online/equipment-locked-official-runtime.mjs';
import {prepare,verifyDraft} from '../backend/astral-online/equipment-release-workbench.mjs';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
test('locked official review composes real Git, three signatures, checkpoint and fresh operator session',async()=>{
 const root=await mkdtemp(join(tmpdir(),'ael-official-full-'));try{
 const work=join(root,'repo'),stage=join(root,'approvals'),approvalId='official_full_approval',folder=join(stage,approvalId),uid='00000000-0000-4000-8000-000000000001',sid='00000000-0000-4000-8000-000000000002';
 const {input}=await fixture('weapon',d=>{d.inherentEffect='使用此武器造成火属性伤害时，伤害提高20%。'}),packageBytes=input.packageBytes,i=await inspectCandidate(packageBytes),equipmentId=i.identity.equipmentId;
 const rel='official-equipment/weapon/'+equipmentId+'/r1/package.ael.json';
 await mkdir(join(work,'official-equipment/weapon/'+equipmentId+'/r1'),{recursive:true});await mkdir(folder,{recursive:true});await writeFile(join(work,rel),packageBytes);
 const git=(...args)=>execFileSync('git',args,{cwd:work,encoding:'utf8'}).trim();git('init');git('config','user.name','Synthetic CI');git('config','user.email','ci@example.invalid');git('add','.');git('commit','-m','synthetic official review');const sourceCommit=git('rev-parse','HEAD');
 const authority=generateKeyPairSync('rsa',{modulusLength:2048}),now=Date.now(),window={issuedAt:now-1000,expiresAt:now+3600000},common={identity:i.identity,sourceCommit,...window},resource={...common,policy:'astral-equipment-resource-review-v1',registrySequence:3,assets:i.assets},battle={...common,policy:'astral-equipment-battle-review-v1',scope:'static-only',decision:'approved',previewSha256:i.previewSha256},registry={policy:'astral-equipment-resource-registry-v1',sequence:3,...window,entries:[{identity:i.identity,sourceCommit,assets:i.assets,status:'active'}]};
 const approvalContext={equipmentId,type:'weapon',slot:null,expectedRevision:0,sourceCommit,approvalId,actor:uid,ciRunId:1,expiresAt:new Date(now+3600000).toISOString(),reason:'synthetic locked review'},draft={packageBytes,authorityPublicKey:authority.publicKey,expectedAuthorityFingerprint:fp(authority),approvalContext},p=await prepare(draft),authoritySignature=sign('sha256',p.signingBytes,authority.privateKey),verified=await verifyDraft({...draft,envelopeBytes:p.signingBytes,authoritySignature});
 const evidence=await signBattleCandidate({packageBytes,sourceCommit,...window,privateKey:battleKeys.privateKey,now});
 const rb=canonicalBytes(resource),bb=evidence.bytes,rs=sign('sha256',rb,keys.privateKey),bs=evidence.signature,approval={...verified.approval,revoked:false,resourceReviewHash:h(rb),battleReviewHash:h(bb)};
 await Promise.all(Object.entries({'envelope.json':p.signingBytes,'envelope.sig':authoritySignature,'resource-review.json':rb,'resource-review.sig':rs,'battle-review.json':bb,'battle-review.sig':bs}).map(([name,bytes])=>writeFile(join(folder,name),bytes)));
 const wf=Buffer.from('synthetic pinned CI workflow'),repo='caomei3323886539-dev/aiyer-character-editor',reply=x=>new Response(JSON.stringify(x)),token='header.'+Buffer.from(JSON.stringify({sub:uid,aal:'aal2',session_id:sid,exp:Math.floor(now/1000)+3600})).toString('base64url')+'.signature';
 let activeRegistry=registry,authCount=0,revokeOnSecond=false;
 const run=makeLockedOfficialReview({mode:'locked-review',publicKey:'sb_publishable_test',authorityPublicKey:authority.publicKey,authorityFingerprint:fp(authority),resourcePublicKey:keys.publicKey,resourceFingerprint:fp(keys),battlePublicKey:battleKeys.publicKey,battleFingerprint:fp(battleKeys),workflowSha256:h(wf),minimumRegistrySequence:3,checkpointDirectory:join(root,'checkpoint'),artifacts:{gitDir:join(work,'.git'),approvalRoot:stage},loadActiveRegistry:async()=>{const bytes=canonicalBytes(activeRegistry);return {bytes,signature:sign('sha256',bytes,keys.privateKey)}},authFetcher:async url=>url.endsWith('/user')?reply({id:uid,role:'authenticated',is_anonymous:false,email_confirmed_at:new Date().toISOString(),factors:[{factor_type:'totp',status:'verified'}]}):url.endsWith('/astral_account')?reply({user_id:uid,status:'active',authority:'owner'}):reply({schemaVersion:1,authority:'owner',sessionActive:!(revokeOnSecond&&++authCount===2),mfaSession:true,totpBound:true}),ciFetcher:async url=>url.includes('/contents/')?reply({encoding:'base64',content:wf.toString('base64')}):url.includes('/jobs?')?reply({total_count:2,jobs:['equipment-db','equipment-regression'].map(name=>({name,head_sha:sourceCommit,status:'completed',conclusion:'success'}))}):reply({id:1,head_sha:sourceCommit,head_branch:'integration/ael-v1-rc2',event:'push',repository:{full_name:repo},head_repository:{full_name:repo},path:'.github/workflows/ael-authorization.yml',status:'completed',conclusion:'success',run_attempt:1})});
 const request={accessToken:token,approval},result=await run(request);assert.equal(result.status,'locked_official_battle_review');assert.equal(result.productionMutation,false);assert.equal(result.issuanceEnabled,false);
 revokeOnSecond=true;authCount=0;await assert.rejects(run(request),/live operator MFA/);revokeOnSecond=false;
 await writeFile(join(folder,'battle-review.sig'),Buffer.alloc(bs.length));await assert.rejects(run(request));await writeFile(join(folder,'battle-review.sig'),bs);
 activeRegistry={...registry,sequence:4,entries:registry.entries.map(e=>({...e,status:'withdrawn'}))};await assert.rejects(run(request));activeRegistry=registry;await assert.rejects(run(request),/rollback/);
 }finally{await rm(root,{recursive:true,force:true})}
});

test('dynamic contract and reviewed gear use signed, repeatable APB probes',async()=>{
 for(const [type,patch,tables] of [
 ['contract',d=>{d.effect='主人释放主力技能后恢复最大魔力的10%。每3回合最多触发一次。'},null],
 ['gear',d=>{d.affixes[0]={key:'skillLevel0',value:1,unit:'级',element:'',quality:4}},[{1:1,2:1.2},{1:1},{1:1},{1:1}]]
 ]){
 const {input,encode}=await fixture(type,patch);
 const signing={packageBytes:input.packageBytes,sourceCommit:input.sourceCommit,now:input.now,issuedAt:input.now-1000,expiresAt:input.now+120000,privateKey:battleKeys.privateKey};
 await assert.rejects(verifyOfficialEquipmentReview(input),/battle review binding/);
 if(type==='gear')await assert.rejects(signBattleCandidate(signing),/scaling/);
 const e=await signBattleCandidate({...signing,reviewedSkillMultipliers:tables});
 const r=await verifyOfficialEquipmentReview({...input,battleBytes:e.bytes,battleSignature:e.signature});
 assert.equal(r.status,'verified_battle_candidate');assert.equal(r.issuanceEnabled,false);
 assert.equal(e.audit.probes.length,type==='contract'?91:4);
 if(type==='contract')assert.equal(e.audit.probes[0].mana,100);
 else assert.ok(e.audit.probes[0].damage>e.audit.probes[0].baselineDamage);
 const wrongDigest={...JSON.parse(e.bytes),probeDigest:'0'.repeat(64)};
 const [battleBytes,battleSignature]=encode(wrongDigest,battleKeys);
 await assert.rejects(verifyOfficialEquipmentReview({...input,battleBytes,battleSignature}),/probe digest/);
 }
});
