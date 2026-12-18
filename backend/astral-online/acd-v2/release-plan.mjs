// Pure planning only: no signing, approval, database writes or publication.
import {createHash} from 'node:crypto';
const digest=/^[a-f0-9]{64}$/;
const id=/^CHR-[0-9]{6}$/;
const maxRevision=2147483647;
const required=['catalog','growth','battle','recruitment'];
export function planRelease(entries, registry, supportedEngines) {
 if(!Array.isArray(entries)||!entries.length||entries.length>100||!(registry instanceof Map)||!(supportedEngines instanceof Set)) throw Error('INVALID_INPUT');
 const seen=new Set();
 const roles=entries.map(e=>{
  if(!e||typeof e.characterId!=='string'||!id.test(e.characterId)||seen.has(e.characterId)||!Number.isSafeInteger(e.revision)||e.revision<1||e.revision>maxRevision||typeof e.packageSha256!=='string'||!digest.test(e.packageSha256)||typeof e.manifestSha256!=='string'||!digest.test(e.manifestSha256)) throw Error('INVALID_RELEASE_IDENTITY');
  seen.add(e.characterId);
  const current=registry.get(e.characterId);
  const expected=current?.revision??0;
  if(!Number.isSafeInteger(expected)||expected<0||expected>=maxRevision||e.revision!==expected+1) throw Error('REVISION_CONFLICT');
  if(typeof e.engine!=='string'||!supportedEngines.has(e.engine)) throw Error('UNSUPPORTED_ENGINE');
  if(!Array.isArray(e.poolIds)||e.poolIds.length>100||e.poolIds.some(p=>typeof p!=='string'||!/^[a-z0-9-]{1,100}$/.test(p))||new Set(e.poolIds).size!==e.poolIds.length) throw Error('INVALID_POOL_BINDING');
  return {characterId:e.characterId,revision:e.revision,expectedRevision:expected,packageSha256:e.packageSha256,manifestSha256:e.manifestSha256,engine:e.engine,poolIds:[...e.poolIds].sort(),requiredChecks:[...required]};
 }).sort((a,b)=>a.characterId<b.characterId?-1:a.characterId>b.characterId?1:0);
 const planSha256=createHash('sha256').update(JSON.stringify(roles)).digest('hex');
 return {schema:'acd-release-plan/2',roles,planSha256,status:'DRAFT',productionMutation:false,approvalRequired:true};
}
