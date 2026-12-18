import {createHash} from 'node:crypto';
import {planRelease} from './release-plan.mjs';

const SHA=/^[a-f0-9]{64}$/;
const POOL=/^[a-z0-9-]{1,100}$/;
const ID=/^CHR-[0-9]{6}$/;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const fail=code=>{throw Error(code)};
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function integer(value,min){return Number.isSafeInteger(value)&&value>=min}
export function fingerprintRegistry(registry){
 if(!(registry instanceof Map)||registry.size>100000)fail('INVALID_REGISTRY');
 const items=[];
 for(const [id,entry] of registry){
  if(typeof id!=='string'||!ID.test(id)||!entry||!integer(entry.revision,0)||
   !['reserved','published','retired'].includes(entry.status)||
   (entry.status==='reserved'?entry.revision!==0:entry.revision===0))fail('INVALID_REGISTRY');
  items.push([id,entry.revision,entry.status]);
 }
 return hash(items.sort((a,b)=>cmp(a[0],b[0])));
}

// Both maps and the target come from the operator-controlled, read-only snapshot.
// Output is a candidate only. In particular, poolIds in a plan are not signed
// recruitment approval and must not be interpreted as an instruction to modify a pool.
export function preflightPlan({entries,registry,engineCapabilities,pools,target}){
 if(!target||!integer(target.buildCode,1)||typeof target.registrySnapshotSha256!=='string'||
  !SHA.test(target.registrySnapshotSha256)||!(engineCapabilities instanceof Map)||!(pools instanceof Map))fail('INVALID_PREFLIGHT');
 if(fingerprintRegistry(registry)!==target.registrySnapshotSha256)fail('STALE_REGISTRY_SNAPSHOT');
 const supported=new Set();
 for(const [engine,cap] of engineCapabilities){
  if(typeof engine!=='string'||!cap||!integer(cap.minBuildCode,1)||
   !['standard','pinned-extension'].includes(cap.kind)||!Array.isArray(cap.characterIds)||
   cap.characterIds.some(id=>typeof id!=='string'||!ID.test(id))||
   (cap.kind==='standard'?cap.characterIds.length!==0:cap.characterIds.length===0))fail('INVALID_ENGINE_CAPABILITY');
  if(target.buildCode>=cap.minBuildCode)supported.add(engine);
 }
 const plan=planRelease(entries,registry,supported);
 const bindings=[];
 const capabilities=new Map();
 for(const role of plan.roles){
  const cap=engineCapabilities.get(role.engine);
  if(registry.get(role.characterId)?.status==='retired')fail('IDENTITY_NOT_RELEASABLE');
  capabilities.set(role.engine,{engine:role.engine,kind:cap.kind,minBuildCode:cap.minBuildCode,characterIds:[...cap.characterIds].sort()});
  if(cap.kind==='pinned-extension'&&!cap.characterIds.includes(role.characterId))fail('EXTENSION_ID_NOT_ALLOWED');
  for(const poolId of role.poolIds){
   if(!POOL.test(poolId))fail('INVALID_POOL_BINDING');
   const p=pools.get(poolId);
   if(!p||!integer(p.revision,1)||typeof p.configSha256!=='string'||!SHA.test(p.configSha256)||
    !Array.isArray(p.allowedCharacterIds)||!p.allowedCharacterIds.includes(role.characterId)||
    !['scheduled','active','browse-only'].includes(p.status))fail('POOL_TARGET_NOT_IN_APPROVED_ROSTER');
   bindings.push({poolId,poolRevision:p.revision,poolConfigSha256:p.configSha256,characterId:role.characterId,
    characterRevision:role.revision,poolStatus:p.status});
  }
 }
 bindings.sort((a,b)=>cmp(a.poolId,b.poolId)||cmp(a.characterId,b.characterId));
 const evidence={planSha256:plan.planSha256,registrySnapshotSha256:target.registrySnapshotSha256,
  buildCode:target.buildCode,engineCapabilities:[...capabilities.values()].sort((a,b)=>cmp(a.engine,b.engine)),bindings};
 const reviewSha256=hash(evidence);
 return {schema:'acd-preflight-review/2',plan,evidence,reviewSha256,
  status:'DRAFT_CHECKED',productionMutation:false,ownerApprovalRequired:true,
  poolApprovalRequired:bindings.length>0,liveAcceptanceRequired:true};
}
