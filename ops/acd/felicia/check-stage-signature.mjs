// Exercises the exact canonical asset package with a temporary in-process key.
// No key is written to disk, no production envelope can be emitted.
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {readFileSync as read} from 'node:fs';
import {join} from 'node:path';
import {prepare,verifyStage} from '../../../backend/astral-online/felicia/mechanics/issue-stage.mjs';
const [dir,commit]=process.argv.slice(2);
if(!dir||!commit)throw Error('Usage: node check-stage-signature.mjs extracted-candidate source-commit');
const keys=generateKeyPairSync('rsa',{modulusLength:2048});
const now=Date.now(),art=Object.fromEntries(['portrait','battle-portrait','avatar'].map(k=>[k,read(join(dir,'assets',k+'.png'))]));
const input={candidateBytes:read(join(dir,'candidate.json')),art,project:'testfeliciastagingxx',commit,expiresAt:now+180000,now,stagingPublicKey:keys.publicKey};
const draft=prepare(input),sig=sign('sha256',draft.envelopeBytes,keys.privateKey);
const signed={...input,envelopeBytes:draft.envelopeBytes,signature:sig};
const result=verifyStage(signed);
assert.equal(result.payload.battle_config.extension.id,'CHR-900002');
assert.equal(result.payload.battle_config.skills.length,4);
assert.equal(result.payload.asset_manifest.length,3);
assert.throws(()=>verifyStage({...signed,project:'pzpqkcaqqkkglvbatosc'}),/refuse live/);
assert.throws(()=>verifyStage({...signed,project:'otherfeliciastagexxx'}),/another project/);
assert.throws(()=>verifyStage({...signed,signature:Buffer.alloc(sig.length)}),/signature invalid/);
assert.throws(()=>verifyStage({...signed,now:input.expiresAt}),/expiration/);
assert.throws(()=>verifyStage({...signed,art:{...art,avatar:Buffer.from(art.avatar).fill(0,100,104)}}),/art avatar/);
assert.throws(()=>verifyStage({...signed,candidateBytes:Buffer.concat([input.candidateBytes,Buffer.from(' ')])}),/candidate digest/);
console.log(JSON.stringify({status:'isolated-signing-rehearsal',character:result.payload.character_id,revision:1,checks:7,production:false,registered:false},null,2));
