import {generateKeyPairSync,sign} from 'node:crypto'
import {readFileSync as read} from 'node:fs'
import assert from 'node:assert/strict'
import {prepareOfficialBinding,verifyOfficialBinding,pinnedResourceKey} from '../official-resource-authority.mjs'
const m=read(process.argv[2]),target=JSON.parse(m)
const key=()=>generateKeyPairSync('rsa',{modulusLength:3072})
const r=key(),a=key()
const input={repoRoot:'.',packageBytes:read('official-characters/CHR-900001/r1/package.json'),resourceManifestBytes:m,resourceSignature:sign('sha256',m,r.privateKey),authorityPublicKey:a.publicKey,resourcePublicKey:r.publicKey,context:{characterId:'CHR-900001',expectedRevision:0,clientVersionCode:target.clientVersionCode,minimumResourceVersion:target.resourceVersion,approvalId:'TEST_ONLY',sourceCommit:'a'.repeat(40)}}
const {signingBytes:envelopeBytes}=await prepareOfficialBinding(input)
const complete={...input,envelopeBytes,authoritySignature:sign('sha256',envelopeBytes,a.privateKey)}
assert.equal((await verifyOfficialBinding(complete)).status,'verified_offline')
for(const change of [{resourcePublicKey:await pinnedResourceKey()},{authorityPublicKey:r.publicKey},{context:{...input.context,sourceCommit:'b'.repeat(40)}},{resourceManifestBytes:Buffer.concat([m,Buffer.from(' ')])},{packageBytes:Buffer.concat([input.packageBytes,Buffer.from(' ')])}])await assert.rejects(verifyOfficialBinding({...complete,...change}))
console.log('Ephemeral dual signature + 5 rejection checks PASS')
