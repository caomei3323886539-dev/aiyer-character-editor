import test from 'node:test';
import assert from 'node:assert/strict';
import {validatePackage,verifyAssets} from '../publisher.mjs';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import {crc32,checkPng} from '../png-profile.mjs';
const sig=Buffer.from([137,80,78,71,13,10,26,10]);
function chunk(type,data){const h=Buffer.alloc(8),tail=Buffer.alloc(4);h.writeUInt32BE(data.length);h.write(type,4);tail.writeUInt32BE(crc32(Buffer.concat([h.subarray(4),data])));return Buffer.concat([h,data,tail])}
function makePng({w=64,h=64,filter=0,truncate=false,extra=Buffer.alloc(0),rasterLength}={}){const header=Buffer.alloc(13);header.writeUInt32BE(w);header.writeUInt32BE(h,4);header[8]=8;header[9]=6;const raw=Buffer.alloc(rasterLength??h*(w*4+1));raw[0]=filter;return Buffer.concat([sig,chunk('IHDR',header),chunk('IDAT',deflateSync(raw)),...(truncate?[]:[chunk('IEND',Buffer.alloc(0))]),extra])}
const png=makePng();
const fresh=()=>({schemaVersion:1,characterId:'CHR-000001',revision:1,displayName:'测试占位',element:'空数',role:'输出',profile:{race:'天翼族',description:'仅供测试'},battleConfig:{engine:'APB-1.0-RC1-static-v1',base:{hp:1000,mp:100,attack:100,defense:100,speed:20},regen:0,skills:['普通攻击','主力技能','衍生技能','绝招'].map((slot,i)=>({slot,name:slot,cost:i*10,cooldown:i,minAction:1,effects:[{type:'damage',stat:'attack',percent:100+i*50,element:'innate'}]}))},assets:['portrait','battle-portrait','avatar'].map(kind=>({kind,path:'assets/character/official/CHR-000001/r1/'+kind+'.png',sha256:createHash('sha256').update(png).digest('hex'),bytes:png.length}))});
test('strict package rejects unreviewed fields and incompatible effects',()=>{assert.equal(validatePackage(fresh()).revision,1);for(const mutate of [x=>x.battleConfig.base.speed=1.5,x=>x.battleConfig.skills.pop(),x=>x.battleConfig.skills[0].cost=1,x=>x.battleConfig.skills[0].effects[0].type='summon',x=>x.assets[0].path='../a.png',x=>x.assets[1].sha256='bad',x=>x.profile.privateEmail='x',x=>x.battleConfig.synergy={},x=>x.battleConfig.skills[1].effects.push({...x.battleConfig.skills[1].effects[0]}),x=>x.displayName='<script>']){const x=fresh();mutate(x);assert.throws(()=>validatePackage(x))}});
test('file digest and APB execution probe',async()=>{const root=await mkdtemp(join(tmpdir(),'astral-publisher-'));try{const x=fresh();for(const a of x.assets){const path=join(root,a.path);await mkdir(dirname(path),{recursive:true});await writeFile(path,png)}assert.equal((await verifyAssets(x,root)).character_id,x.characterId);await writeFile(join(root,x.assets[0].path),Buffer.alloc(png.length));await assert.rejects(verifyAssets(x,root),/digest/)}finally{await rm(root,{recursive:true,force:true})}});
test('PNG profile rejects truncated, corrupt, malformed and oversized images with matching hashes',async()=>{
 const broken=Buffer.from(png);broken[broken.length-1]^=1;
 for(const v of [png.subarray(0,33),broken,makePng({truncate:true}),makePng({filter:5}),makePng({rasterLength:1}),makePng({extra:Buffer.from([0])}),makePng({w:65,h:64}),makePng({w:63,h:64})])assert.throws(()=>checkPng(v,'avatar'));
 const root=await mkdtemp(join(tmpdir(),'astral-invalid-'));
 try{const x=fresh();for(const a of x.assets){const path=join(root,a.path);await mkdir(dirname(path),{recursive:true});await writeFile(path,png)}
 const invalid=makePng({filter:5});const a=x.assets[0];a.sha256=createHash('sha256').update(invalid).digest('hex');a.bytes=invalid.length;await writeFile(join(root,a.path),invalid);await assert.rejects(verifyAssets(x,root),/PNG.*row filter/);
 }finally{await rm(root,{recursive:true,force:true})}
});

import {ENGINE,ELEMENTS,validateAdvanced,battleInputs,advancedFromSettlement} from '../advanced-profile.mjs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),APB=require('../../../astral-portrait-combat.js'),X=require('../../../astral-portrait-elements.js');
const adv=()=>({critRate:100,critDamage:200,energyEfficiency:150,healingBonus:50,elements:Object.fromEntries(ELEMENTS.map(e=>[e,{elementDamage:e==='空数'?50:0,elementResistance:0,elementPen:e==='空数'?1000:0,neutralResistance:e==='空数'?50:0}]))});
const modern=()=>{const x=fresh();x.battleConfig.engine=ENGINE;x.battleConfig.advanced=adv();return x};
test('v2 advanced strict ten elements, finite bounds, no hidden fields',()=>{assert.deepEqual(validatePackage(modern()).battle_config.advanced,adv());for(const m of [a=>delete a.elements.空数,a=>a.elements.木={},a=>a.critRate=101,a=>a.critDamage=99,a=>a.energyEfficiency=-1,a=>a.healingBonus=Infinity,a=>a.elements.火.elementResistance=-101,a=>a.elements.水.elementPen=-1,a=>a.elements.风.neutralResistance=101,a=>a.elements.暗.elementDamage='15',a=>a.extra=0]){const x=modern();m(x.battleConfig.advanced);assert.throws(()=>validatePackage(x),/advanced/)}});
test('v2 uses actual APB crit, penetration, resistance, healing and mana efficiency',()=>{
 const x=modern(),b=x.battleConfig;b.regen=10;b.skills[1].effects=[{type:'heal',value:100},{type:'manaGain',value:20}];
 const inp=battleInputs(validatePackage(x).battle_config,x.element),enemy={hp:10000,mp:100,attack:1,defense:1000,speed:1},target={element:'火',elements:{空数:{elementResistance:40}}};
 let st=APB.create(inp.base,enemy,inp.config,{ally:inp.elemental,enemy:target,seed:1});st=APB.step(st,0);
 assert.equal(st.log.at(-1).elemental.critical,true);assert.equal(st.log.at(-1).elemental.effectiveResistance,10);assert.equal(st.log.at(-1).damage,135);
 let q=APB.create(inp.base,enemy,inp.config,{ally:inp.elemental,enemy:target,seed:1});q.ally.hp=500;q.ally.mp=40;q=APB.step(q,1);assert.equal(q.ally.hp,650);assert.equal(q.ally.mp,75);assert.equal(q.log.at(-1).manaGain,45);
 const m=adv();m.elements.火.elementResistance=-15;const meta=battleInputs({...b,advanced:m},x.element);assert.deepEqual(X.normalize(meta.elemental).elements,m.elements);
});
test('settlement mapping preserves all ten values and refuses clamping',()=>{
 const a=adv(),snapshot={advanced:{critRate:a.critRate,critDamage:a.critDamage,energyEfficiency:a.energyEfficiency,healingBonus:a.healingBonus}};
 const settle={advanced:(_c,k,e)=>{const base=['elementDamage','elementResistance'].includes(k)?15:0;return {base,total:a.elements[e][k]+(e!=='空数'?base:0)}}};
 assert.deepEqual(advancedFromSettlement({},snapshot,settle,'空数'),a);snapshot.advanced.critRate=120;assert.throws(()=>advancedFromSettlement({},snapshot,settle,'空数'),/advanced/);
});

import {DYNAMIC_ENGINE} from '../dynamic-profile.mjs';
const dynamic=()=>{const x=modern(),b=x.battleConfig;b.engine=DYNAMIC_ENGINE;b.dynamic={talents:[{source:'talent-0',name:'CI talent',skillId:'1',costReduction:.2,manaRegen:5,onCastMana:2,cooldownReduction:1,damageBonus:.1}],weapon:null};return x};
test('v3 dynamic strict source and explicit weapon loadout',()=>{
 const x=dynamic(),b=x.battleConfig,w={name:'CI weapon',element:'空数',inherentBonus:20,rules:[{kind:'共鸣效果',event:'main',effect:'mana',value:.1,interval:3}],loadout:{base:{...b.base,attack:150},advanced:structuredClone(b.advanced),regen:b.regen,skills:structuredClone(b.skills)}};b.dynamic.weapon=w;
 assert.equal(validatePackage(x).battle_config.dynamic.weapon.name,w.name);
 assert.equal(battleInputs(b,x.element).base.attack,100);assert.equal(battleInputs(b,x.element).config.synergy.weapon.rules.length,0);
 const equipped=battleInputs(b,x.element,{equipWeapon:true});assert.equal(equipped.base.attack,150);assert.equal(equipped.config.synergy.weapon.inherentBonus,20);
 const enemy={hp:100000,mp:100,attack:1,defense:0,speed:1};const bare=battleInputs(b,x.element);
 let st=APB.create(bare.base,enemy,bare.config,{ally:bare.elemental,seed:1});st.ally.mp=50;st=APB.step(st,1);assert.equal(st.log.at(-1).cost,8);assert.equal(st.ally.mp,52.5);assert.equal(st.log.at(-1).damage,495);
 let q=APB.create(equipped.base,enemy,equipped.config,{ally:equipped.elemental,seed:1});q.ally.mp=50;q=APB.step(q,1);assert.equal(q.ally.mp,67.5);assert.equal(q.log.at(-1).damage,891);
 for(const mutate of [x=>x.dynamic.talents.push({...x.dynamic.talents[0]}),x=>x.dynamic.talents[0].costReduction=1,x=>x.dynamic.weapon.rules[0].event='enemyHigh',x=>x.dynamic.weapon.rules[0].interval=1,x=>x.dynamic.weapon.loadout.base.speed=0,x=>x.dynamic.weapon.loadout.skills.pop(),x=>x.dynamic.weapon.rules[0].effect='arbitrary']){const y=structuredClone(x);mutate(y.battleConfig);assert.throws(()=>validatePackage(y))}
});

test('spent mana rule is a supported APB event and equipped probe uses its own thresholds',async()=>{
 const x=dynamic(),b=x.battleConfig;
 const rules=[{kind:'共鸣效果',event:'spent',effect:'mana',value:.1,interval:3}];
 b.dynamic.weapon={name:'CI weapon',element:'空数',inherentBonus:0,rules,loadout:{base:{...b.base,attack:150},advanced:structuredClone(b.advanced),regen:b.regen,skills:structuredClone(b.skills)}};
 b.dynamic.weapon.loadout.skills[1].minAction=3;
 assert.equal(validatePackage(x).battle_config.dynamic.weapon.rules[0].event,'spent');
 const root=await mkdtemp(join(tmpdir(),'astral-loadout-'));
 try{for(const a of x.assets){const path=join(root,a.path);await mkdir(dirname(path),{recursive:true});await writeFile(path,png)}
 assert.equal((await verifyAssets(x,root)).battle_config.dynamic.weapon.loadout.skills[1].minAction,3);
 }finally{await rm(root,{recursive:true,force:true})}
});

import {generateKeyPairSync,sign} from 'node:crypto';
import {canonicalBytes,prepareOfficialBinding,verifyOfficialBinding,pinnedResourceKey} from '../official-resource-authority.mjs';
import {reviewArchive} from '../archive-review.mjs';
test('official dual signatures bind exact package, resource generation, approved commit and revision',async()=>{
 const {publicKey:resourcePublicKey,privateKey:resourcePrivate}=generateKeyPairSync('rsa',{modulusLength:2048});
 const {publicKey:authorityPublicKey,privateKey:authorityPrivate}=generateKeyPairSync('rsa',{modulusLength:2048});
 assert.equal((await pinnedResourceKey()).asymmetricKeyType,'rsa');
 const f=fresh(),a={name:'CI release',race:'天翼族',element:'空数',role:'输出',combat:{level:1,numericDesign:{stats:Object.fromEntries(Object.entries(f.battleConfig.base).map(([k,v])=>[k,{base:v}]))}},skills:f.battleConfig.skills.map((k,i)=>({name:k.name,effect:'造成攻击力的'+(100+i*50)+'%伤害',cost:String(i*10),cooldown:'0'}))};
 const review=await reviewArchive(a,{characterId:f.characterId,revision:1,publicDescription:'CI only',assets:f.assets,reviewGrowth:true});assert.equal(review.status,'review_only',JSON.stringify(review.blockers));
 const pkg=review.package,packageBytes=canonicalBytes(pkg),repoRoot=await mkdtemp(join(tmpdir(),'astral-authority-'));
 try{
  for(const a of pkg.assets){const path=join(repoRoot,a.path);await mkdir(dirname(path),{recursive:true});await writeFile(path,png)}
  const manifest={schema:1,clientVersionCode:150,resourceVersion:3,files:pkg.assets.map(a=>({path:a.path,size:a.bytes,sha256:a.sha256}))};
  const resourceManifestBytes=Buffer.from(JSON.stringify(manifest)),resourceSignature=sign('sha256',resourceManifestBytes,resourcePrivate);
  const context={characterId:pkg.characterId,expectedRevision:0,sourceCommit:'a'.repeat(40),clientVersionCode:150,minimumResourceVersion:3,approvalId:'CI-approval-01'};
  const input={packageBytes,resourceManifestBytes,resourceSignature,repoRoot,context,resourcePublicKey,authorityPublicKey};
  const prep=await prepareOfficialBinding(input),envelopeBytes=prep.signingBytes,authoritySignature=sign('sha256',envelopeBytes,authorityPrivate),verified={...input,envelopeBytes,authoritySignature};
  assert.equal((await verifyOfficialBinding(verified)).status,'verified_offline');assert.equal(prep.envelope.resource.resourceVersion,3);
  const changed=structuredClone(pkg);changed.profile.description='different';
  await assert.rejects(verifyOfficialBinding({...verified,packageBytes:canonicalBytes(changed)}),/binding mismatch/);
  await assert.rejects(verifyOfficialBinding({...verified,packageBytes:Buffer.from(JSON.stringify(pkg,null,2))}),/canonical/);
  await assert.rejects(verifyOfficialBinding({...verified,context:{...context,sourceCommit:'b'.repeat(40)}}),/binding mismatch/);
  await assert.rejects(verifyOfficialBinding({...verified,context:{...context,expectedRevision:1}}),/revision/);
  await assert.rejects(verifyOfficialBinding({...verified,context:{...context,minimumResourceVersion:4}}),/version/);
  await assert.rejects(verifyOfficialBinding({...verified,context:{...context,clientVersionCode:151}}),/target/);
  await assert.rejects(verifyOfficialBinding({...verified,authorityPublicKey:resourcePublicKey}),/signature/);
  await assert.rejects(prepareOfficialBinding({...input,authorityPublicKey:resourcePublicKey}),/separate/);
  const tampered=Buffer.from(envelopeBytes);tampered[10]^=1;await assert.rejects(verifyOfficialBinding({...verified,envelopeBytes:tampered}),/signature/);
  for(const m of [{...manifest,files:manifest.files.slice(1)},{...manifest,files:[...manifest.files,manifest.files[0]]},{...manifest,files:manifest.files.map((a,i)=>i===0?{...a,sha256:'b'.repeat(64)}:a)}]){
   const bytes=Buffer.from(JSON.stringify(m));await assert.rejects(prepareOfficialBinding({...input,resourceManifestBytes:bytes,resourceSignature:sign('sha256',bytes,resourcePrivate)}),/resource|asset/);
  }
  await writeFile(join(repoRoot,pkg.assets[0].path),Buffer.alloc(png.length));await assert.rejects(verifyOfficialBinding(verified),/digest/);
 }finally{await rm(repoRoot,{recursive:true,force:true})}
});

import {execFileSync} from 'node:child_process';
import {makeArtifactLoader,makeAuth} from '../publisher-runtime.mjs';
import {createTrustedPublisher} from '../trusted-publisher.mjs';
test('runtime end-to-end: immutable Git blobs, deployed PNG bytes, dual signatures, fresh actor and issuance receipt',async()=>{
 const root=await mkdtemp(join(tmpdir(),'astral-runtime-e2e-'));
 try{
 const repo=join(root,'source'),stage=join(root,'approvals'),approvalId='runtime-e2e-01';await mkdir(repo);await mkdir(join(stage,approvalId),{recursive:true});
 const git=(...args)=>execFileSync('git',['-C',repo,...args],{encoding:'utf8'}).trim();
 git('init','-q');git('config','user.email','fixture@example.invalid');git('config','user.name','CI');
 const f=fresh();f.characterId='CHR-000002';for(const a of f.assets)a.path=a.path.replace('CHR-000001','CHR-000002');const a={name:'CI runtime',race:'天翼族',element:'空数',role:'输出',combat:{level:1,numericDesign:{stats:Object.fromEntries(Object.entries(f.battleConfig.base).map(([k,v])=>[k,{base:v}]))}},skills:f.battleConfig.skills.map((k,i)=>({name:k.name,effect:'造成攻击力的'+(100+i*50)+'%伤害',cost:String(i*10),cooldown:'0'}))};
 const reviewed=await reviewArchive(a,{characterId:f.characterId,revision:1,publicDescription:'CI only',assets:f.assets,reviewGrowth:true});assert.equal(reviewed.status,'review_only',JSON.stringify(reviewed.blockers));
 const pkg=reviewed.package,packageBytes=canonicalBytes(pkg),pkgPath=join(repo,'official-characters',pkg.characterId,'r1','package.json');await mkdir(dirname(pkgPath),{recursive:true});await writeFile(pkgPath,packageBytes);
 for(const a of pkg.assets){const p=join(repo,a.path);await mkdir(dirname(p),{recursive:true});await writeFile(p,png)}
 git('add','.');git('commit','-qm','fixture');const commit=git('rev-parse','HEAD');
 const {publicKey:resourcePublicKey,privateKey:resourcePrivate}=generateKeyPairSync('rsa',{modulusLength:2048}),{publicKey:authorityPublicKey,privateKey:authorityPrivate}=generateKeyPairSync('rsa',{modulusLength:2048});
 const resourceManifestBytes=Buffer.from(JSON.stringify({schema:1,clientVersionCode:150,resourceVersion:4,files:pkg.assets.map(a=>({path:a.path,size:a.bytes,sha256:a.sha256}))})),resourceSignature=sign('sha256',resourceManifestBytes,resourcePrivate);
 const context={characterId:pkg.characterId,expectedRevision:0,sourceCommit:commit,clientVersionCode:150,minimumResourceVersion:4,approvalId};
 const prep=await prepareOfficialBinding({packageBytes,resourceManifestBytes,resourceSignature,repoRoot:repo,context,resourcePublicKey,authorityPublicKey});
 await writeFile(join(stage,approvalId,'envelope.json'),prep.signingBytes);await writeFile(join(stage,approvalId,'envelope.sig'),sign('sha256',prep.signingBytes,authorityPrivate));
 const actor='00000000-0000-4000-8000-000000000001',user={id:actor,role:'authenticated',is_anonymous:false,email_confirmed_at:'2026-12-10T00:00:00Z'};
 const signed={packageBytes,resourceManifestBytes,resourceSignature,repoRoot:repo,context,resourcePublicKey,authorityPublicKey,envelopeBytes:prep.signingBytes,authoritySignature:sign('sha256',prep.signingBytes,authorityPrivate)};
 const meta={actor,ciRunId:123,expiresAt:new Date(Date.now()+3600000).toISOString(),reason:'CI isolated review',expectedAuthorityFingerprint:prep.envelope.authorityKeyFingerprint};
 const draft=await draftApproval(signed,meta);assert.equal(draft.status,'approval_draft_only');assert.equal(draft.productionMutation,false);assert.equal(draft.ciVerified,false);
 await assert.rejects(draftApproval(signed,{...meta,expectedAuthorityFingerprint:'f'.repeat(64)}),/fingerprint/);
 await assert.rejects(draftApproval(signed,{...meta,expiresAt:'2099-01-01'}),/metadata/);
 await assert.rejects(draftApproval({...signed,authoritySignature:Buffer.alloc(256)},meta),/signature/);
 const d=draft.approval;
 const approval={...context,actor,ciRunId:d.ci_run_id,resourceVersion:d.resource_version,manifestSha256:d.manifest_sha256,packageSha256:d.package_sha256,envelopeSha256:d.envelope_sha256,revoked:false,expiresAt:d.expires_at};
 const workflow=Buffer.from('reviewed CI'),branch='feature/astral-online-foundation-v1',repoName='caomei3323886539-dev/aiyer-character-editor';
 const run={id:123,head_sha:commit,head_branch:branch,repository:{full_name:repoName},head_repository:{full_name:repoName},path:'.github/workflows/astral-online-foundation.yml',status:'completed',conclusion:'success',run_attempt:1},jobs=['account-client','database','gateway','hosted-smoke','publisher'].map(name=>({name,status:'completed',conclusion:'success',head_sha:commit}));
 let authCalls=0,writes=0,corrupt=false;
 const authenticate=makeAuth({publicKey:'sb_publishable_fixture',fetcher:async url=>{if(url.endsWith('/user')){authCalls++;return new Response(JSON.stringify(user))}return new Response(JSON.stringify({user_id:actor,status:'active',authority:'admin'}))}});
 const loader=makeArtifactLoader({gitDir:join(repo,'.git'),approvalRoot:stage,fetcher:async url=>new Response(url.endsWith('/manifest.json')?resourceManifestBytes:url.endsWith('/manifest.sig')?resourceSignature:corrupt?Buffer.alloc(png.length):png)});
 const publish=createTrustedPublisher({authenticate,getApproval:async()=>approval,loadArtifact:loader,issue:async x=>{writes++;assert.equal(x.actor,actor);assert.equal(x.payload.character_id,pkg.characterId);assert.equal(x.envelopeSha256,approval.envelopeSha256);return 1},resourcePublicKey,authorityPublicKey,branch,workflowSha256:createHash('sha256').update(workflow).digest('hex'),fetcher:async url=>({ok:true,json:async()=>url.includes('/jobs?')?{total_count:5,jobs}:url.includes('/contents/')?{encoding:'base64',content:workflow.toString('base64')}:run})});
 // Working tree mutations must not change approved immutable blob.
 await writeFile(pkgPath,'tampered working tree');
 assert.deepEqual(await publish({accessToken:'fixture-token-12345678901234567890',approvalId}),{characterId:pkg.characterId,revision:1,approvalId});assert.equal(authCalls,2);assert.equal(writes,1);
 corrupt=true;await assert.rejects(publish({accessToken:'fixture-token-12345678901234567890',approvalId}),/deployed PNG mismatch/);assert.equal(writes,1);
 if(process.env.ASTRAL_RELEASE_SIM_DB==='1'){
  // Fixed isolated CI database, never accepts host/password from caller.
  const admin=sql=>execFileSync('psql',['-X','-qAt','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p','5432','-U','postgres','-d','astral_test'],{input:sql,encoding:'utf8',env:{PATH:process.env.PATH,PGPASSWORD:'ci-only-password',PGSSLMODE:'disable',PGCONNECT_TIMEOUT:'5',PGCLIENTENCODING:'UTF8'}}).trim();
  const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64');
  const expr=x=>"pg_catalog.convert_from(pg_catalog.decode('"+encode(x)+"','base64'),'UTF8')::jsonb";
  assert.equal(admin("select current_database()||':'||(select count(*) from astral_release_private.issuance where approval_id='runtime-approval-01');"),'astral_test:1');
  const db=makeDatabase({host:'127.0.0.1',database:'astral_test',user:'astral_publisher_login',password:'ci-runtime-only-password',localTest:true});
  const control=enabled=>admin("select astral_release_private.configure_authority("+enabled+",'"+d.authority_key_fingerprint+"','CI simulation');");
  const create=x=>admin("select astral_release_private.create_approval("+expr(x)+",'CI simulated approval');");
  const request={accessToken:'fixture-token-12345678901234567890',approvalId};
  assert.throws(()=>create(d));
  control(false);control(true);
  try{
   assert.equal(create(d),approvalId);
   corrupt=false;
   const sim=createTrustedPublisher({authenticate,getApproval:db.getApproval,loadArtifact:loader,issue:db.issue,resourcePublicKey,authorityPublicKey,branch,workflowSha256:createHash('sha256').update(workflow).digest('hex'),fetcher:async url=>({ok:true,json:async()=>url.includes('/jobs?')?{total_count:5,jobs}:url.includes('/contents/')?{encoding:'base64',content:workflow.toString('base64')}:run})});
   assert.deepEqual(await sim(request),{characterId:pkg.characterId,revision:1,approvalId});
   await assert.rejects(sim(request));
   assert.equal(admin("select count(*) from astral_release_private.issuance where approval_id='runtime-e2e-01';"),'1');
   assert.equal(admin("select current_revision from astral_online.characters where character_id='CHR-000002';"),'1');
   assert.equal(admin("select count(*) from astral_online.release_history where character_id='CHR-000002' and revision=1;"),'1');
  }finally{control(false)}
  assert.equal(admin("select enabled from astral_release_private.authority_control where singleton;"),'f');
 }
 }finally{await rm(root,{recursive:true,force:true})}
});

import {draftApproval} from '../release-workbench.mjs';
import {makeDatabase} from '../publisher-runtime.mjs';
