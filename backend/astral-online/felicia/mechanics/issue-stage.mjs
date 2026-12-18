// Offline signing boundary for isolated acceptance. Not accepted by the production publisher.
import { createHash, createPublicKey, constants, verify } from 'node:crypto';
import { digest, engineDigest } from './match.mjs';
import M from './engine.js';
const live='pzpqkcaqqkkglvbatosc';
const id='CHR-900002';
const hex=/^[a-f0-9]{64}$/;
const projectId=/^[a-z]{20}$/;
const repoCommit=/^[a-f0-9]{40}$/;
const pinnedEngine='024678bf0a54f5dcf4b9e630276e34a62fab6c249c504f82a5bc17c77b898b09';
const candidateSha='1eed2fd14b4e561f4f6dcfb3b2788c8996dac80132b0796b8134c269f6fbe26c';
const check=(ok,name)=>{if(!ok)throw Error('Felicia stage: '+name)};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const bytes=o=>Buffer.from(M.canonical(o));
function publicKey(value){
 const key=value?.type==='public'?value:createPublicKey(value);
 check(key.asymmetricKeyType==='rsa'&&key.asymmetricKeyDetails.modulusLength>=2048&&key.asymmetricKeyDetails.modulusLength<=4096,'staging RSA key');
 return key;
}
export function release(candidateBytes,art){
 check(Buffer.isBuffer(candidateBytes)&&hash(candidateBytes)===candidateSha,'approved R1 candidate digest');
 check(engineDigest===pinnedEngine,'engine fingerprint');
 const candidate=JSON.parse(candidateBytes);
 const p=candidate.profile;
 const compiled=M.compile(p);
 check(compiled.id===id&&compiled.revision===1&&compiled.mechanism==='soul-link-v1','role and mechanism');
 const assets=candidate.assets.map(a=>{
  const file=art[a.kind];
  check(['portrait','avatar','battle-portrait'].includes(a.kind)&&hex.test(a.sha256)&&Buffer.isBuffer(file)&&hash(file)===a.sha256,'art '+a.kind);
  return {kind:a.kind,path:'assets/character/official/'+id+'/r1/'+a.kind+'.png',sha256:a.sha256,bytes:file.length};
 });
 return {character_id:id,revision:1,schema_version:1,display_name:p.name,element:p.element,role:p.role,
  profile:{race:p.race,region:candidate.region,rarity:candidate.rarity,description:p.desc},
  battle_config:{engine:'APB-extension/1',skills:p.skills.map(({name,slot})=>({name,slot})),extension:p},
  asset_manifest:assets};
}
export function prepare({candidateBytes,art,project,commit,expiresAt,now=Date.now(),stagingPublicKey}){
 check(projectId.test(project)&&project!==live,'refuse live or unrecognized project');
 check(repoCommit.test(commit),'immutable source commit');
 check(Number.isSafeInteger(expiresAt)&&expiresAt>now&&expiresAt-now<=7*86400_000,'authorization expiration');
 const payload=release(candidateBytes,art),key=publicKey(stagingPublicKey);
 const envelope={protocol:'astral-felicia-stage-issuance/1',environment:'isolated-acceptance',
  project,commit,expiresAt,characterId:id,revision:1,engineSha256:pinnedEngine,candidateSha256:candidateSha,
  keyFingerprint:hash(key.export({type:'spki',format:'der'})),payloadSha256:hash(bytes(payload)),
  battleConfigDigest:digest([1,payload.battle_config])};
 return {payload,envelope,envelopeBytes:bytes(envelope)};
}
export function verifyStage(input){
 const prepared=prepare(input);
 const key=publicKey(input.stagingPublicKey);
 check(Buffer.isBuffer(input.envelopeBytes)&&prepared.envelopeBytes.equals(input.envelopeBytes),'signed envelope changed or bound to another project');
 check(Buffer.isBuffer(input.signature)&&input.signature.length===key.asymmetricKeyDetails.modulusLength/8&&
  verify('sha256',prepared.envelopeBytes,{key,padding:constants.RSA_PKCS1_PADDING},input.signature),'signature invalid');
 return {...prepared,pin:{digest:prepared.envelope.battleConfigDigest,envelope:hash(prepared.envelopeBytes)}};
}
