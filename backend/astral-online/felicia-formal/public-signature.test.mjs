import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {canonicalBytes,prepareOfficialBinding,verifyOfficialBinding} from '../official-resource-authority.mjs';
const repoRoot=fileURLToPath(new URL('../../../',import.meta.url));
test('public Felicia issuance binds the confirmed profile, three signed images, client and source', async()=>{
 const packageBytes=await readFile(new URL('../../../official-characters/CHR-900002/r1/package.json',import.meta.url));
 const p=JSON.parse(packageBytes), {publicKey:authorityPublicKey,privateKey:owner}=generateKeyPairSync('rsa',{modulusLength:2048}),
 {publicKey:resourcePublicKey,privateKey:resource}=generateKeyPairSync('rsa',{modulusLength:2048});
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
