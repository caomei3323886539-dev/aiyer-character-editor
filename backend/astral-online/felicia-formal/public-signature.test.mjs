import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {copyFile,mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {makeArtifactLoader} from '../publisher-runtime.mjs';
import {fileURLToPath} from 'node:url';
import {canonicalBytes,prepareOfficialBinding,readApprovedResourcePackage,verifyOfficialBinding} from '../official-resource-authority.mjs';
const repoRoot=fileURLToPath(new URL('../../../',import.meta.url));
test('public Felicia issuance binds the confirmed profile, three signed images, client and source', async()=>{
 const packageBytes=await readFile(new URL('../../../official-characters/CHR-900002/r1/package.json',import.meta.url));
 const p=JSON.parse(packageBytes), {publicKey:authorityPublicKey,privateKey:owner}=generateKeyPairSync('rsa',{modulusLength:2048}),
 {publicKey:resourcePublicKey,privateKey:resource}=generateKeyPairSync('rsa',{modulusLength:2048});
 assert.equal(readApprovedResourcePackage(packageBytes).characterId,'CHR-900002');
 const mutated=structuredClone(p);mutated.assets[0].path='../unapproved.png';
 assert.throws(()=>readApprovedResourcePackage(canonicalBytes(mutated)),/revision\/engine mismatch/);
 const context={characterId:'CHR-900002',expectedRevision:0,sourceCommit:'a'.repeat(40),clientVersionCode:292,minimumResourceVersion:3,approvalId:'ci-felicia-public'};
 const manifest={schema:1,clientVersionCode:292,resourceVersion:3,files:p.assets.map(a=>({path:a.path,size:a.bytes,sha256:a.sha256}))};
 const resourceManifestBytes=canonicalBytes(manifest);
 const i={packageBytes,context,repoRoot,resourcePublicKey,authorityPublicKey,resourceManifestBytes,resourceSignature:sign('sha256',resourceManifestBytes,resource)};
 const b=await prepareOfficialBinding(i);
 assert.equal(b.envelope.policy,'astral-official-release-felicia-r1-public-v1');
 assert.equal(b.payload.battle_config.engine,'APB-extension/1');
 const signed={...i,envelopeBytes:b.signingBytes,authoritySignature:sign('sha256',b.signingBytes,owner)};
 assert.deepEqual((await verifyOfficialBinding(signed)).payload,b.payload);
 const sql=await readFile(new URL('./publisher-compatibility.sql',import.meta.url),'utf8');
 assert.deepEqual(JSON.parse(sql.split('$felicia$')[1]),b.payload);
 const pilot=canonicalBytes({...b.envelope,policy:'owner-whitelist-pilot'});
 await assert.rejects(verifyOfficialBinding({...signed,envelopeBytes:pilot,authoritySignature:sign('sha256',pilot,owner)}),/binding mismatch/);
 await assert.rejects(verifyOfficialBinding({...signed,context:{...context,sourceCommit:'b'.repeat(40)}}),/binding mismatch/);
 await assert.rejects(prepareOfficialBinding({...i,packageBytes:canonicalBytes({...p,displayName:'菲莉娅（非签发版）'})}),/mismatch/);
 const missing=canonicalBytes({...manifest,files:manifest.files.slice(1)});
 await assert.rejects(prepareOfficialBinding({...i,resourceManifestBytes:missing,resourceSignature:sign('sha256',missing,resource)}),/asset not bound/);
});

test('runtime loads exact linked Git assets and checks deployed bytes before issuance', async()=>{
 const temp=await mkdtemp(join(tmpdir(),'felicia-release-load-'));
 const source=join(temp,'source'),approvalRoot=join(temp,'approval'),approvalId='felicia-r1-pipeline-fixture';
 const packagePath='official-characters/CHR-900002/r1/package.json', bytes=await readFile(join(repoRoot,packagePath));
 const pkg=JSON.parse(bytes);
 const digest=b=>createHash('sha256').update(b).digest('hex');
 try{
  await mkdir(source);await mkdir(join(approvalRoot,approvalId),{recursive:true});
  for(const f of [packagePath,...pkg.assets.map(v=>v.path)]){
   const dest=join(source,f);await mkdir(dirname(dest),{recursive:true});await copyFile(join(repoRoot,f),dest);
  }
  const git=(...args)=>execFileSync('git',['-C',source,...args],{encoding:'utf8'}).trim();
  git('init','-q');git('add','.');git('-c','user.email=ci@example.invalid','-c','user.name=CI','commit','-qm','release fixture');
  const sourceCommit=git('rev-parse','HEAD');
  const {publicKey:authorityPublicKey,privateKey:owner}=generateKeyPairSync('rsa',{modulusLength:2048}),
   {publicKey:resourcePublicKey,privateKey:resource}=generateKeyPairSync('rsa',{modulusLength:2048});
  const context={approvalId,sourceCommit,characterId:pkg.characterId,expectedRevision:0,clientVersionCode:292,minimumResourceVersion:1};
  const manifest=canonicalBytes({schema:1,clientVersionCode:292,resourceVersion:1,files:pkg.assets.map(a=>({path:a.path,size:a.bytes,sha256:a.sha256}))});
  const sig=sign('sha256',manifest,resource);
  const prepared=await prepareOfficialBinding({packageBytes:bytes,resourceManifestBytes:manifest,resourceSignature:sig,repoRoot,context,authorityPublicKey,resourcePublicKey});
  const envelope=prepared.signingBytes;
  await writeFile(join(approvalRoot,approvalId,'envelope.json'),envelope);
  await writeFile(join(approvalRoot,approvalId,'envelope.sig'),sign('sha256',envelope,owner));
  let stale=false;
  const loader=makeArtifactLoader({gitDir:join(source,'.git'),approvalRoot,fetcher:async url=>{
   if(url.endsWith('/manifest.json'))return new Response(manifest);
   if(url.endsWith('/manifest.sig'))return new Response(sig);
   const file=pkg.assets.find(a=>url.endsWith('/1/'+a.path));
   assert.ok(file);
   return new Response(stale?new Uint8Array(file.bytes):await readFile(join(repoRoot,file.path)));
  }});
  const info={...context,packageSha256:digest(bytes),manifestSha256:digest(manifest),resourceVersion:1};
  const artifact=await loader(info);
  try{assert.equal((await verifyOfficialBinding({...artifact,context,authorityPublicKey,resourcePublicKey})).payload.display_name,'菲莉娅');}
  finally{await artifact.cleanup();}
  stale=true;
  await assert.rejects(loader(info),/deployed PNG mismatch/);
 }finally{await rm(temp,{recursive:true,force:true});}
});
