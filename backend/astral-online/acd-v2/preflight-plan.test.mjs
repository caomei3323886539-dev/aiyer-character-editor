import test from 'node:test';
import assert from 'node:assert/strict';
import {preflightPlan,fingerprintRegistry} from './preflight-plan.mjs';
const h=c=>c.repeat(64);
const row={characterId:'CHR-900002',revision:2,engine:'ext',packageSha256:h('a'),manifestSha256:h('b'),poolIds:['demo']};
const fixture=()=>{
 const registry=new Map([[row.characterId,{revision:1,status:'published'}]]);
 return {entries:[{...row}],registry,
  engineCapabilities:new Map([['ext',{kind:'pinned-extension',minBuildCode:296,characterIds:['CHR-900002']}]]),
  pools:new Map([['demo',{status:'browse-only',revision:1,configSha256:h('c'),allowedCharacterIds:[row.characterId]}]]),
  target:{buildCode:296,registrySnapshotSha256:fingerprintRegistry(registry)}};
};
test('a pool review does not authorize an activation or open a closed pool',()=>{
 const out=preflightPlan(fixture());
 assert.equal(out.plan.status,'DRAFT');assert.equal(out.ownerApprovalRequired,true);
 assert.equal(out.productionMutation,false);assert.equal(out.poolApprovalRequired,true);
 assert.equal(out.evidence.bindings[0].poolStatus,'browse-only');
});
test('changing pool rules, pool revision or registry snapshot changes the review digest',()=>{
 const original=preflightPlan(fixture()).reviewSha256;
 for(const change of [f=>{f.pools.get('demo').configSha256=h('e')},
  f=>{f.pools.get('demo').revision=2},f=>{f.registry.set('CHR-900007',{revision:0,status:'reserved'});f.target.registrySnapshotSha256=fingerprintRegistry(f.registry)}]) {
  const next=fixture();change(next);assert.notEqual(preflightPlan(next).reviewSha256,original);
 }
});
test('refuses unknown pool, roster mismatch, old client and unapproved extension ID',()=>{
 for(const change of [f=>f.pools.clear(),f=>{f.pools.get('demo').allowedCharacterIds=[]}]) {
  const next=fixture();change(next);assert.throws(()=>preflightPlan(next),/POOL_TARGET_NOT_IN_APPROVED_ROSTER/);
 }
 let f=fixture();f.target.buildCode=295;assert.throws(()=>preflightPlan(f),/UNSUPPORTED_ENGINE/);
 f=fixture();f.engineCapabilities.get('ext').characterIds=['CHR-900003'];assert.throws(()=>preflightPlan(f),/EXTENSION_ID_NOT_ALLOWED/);
});
test('a batch without recruitment continues to require owner and live verification',()=>{
 const f=fixture();f.entries[0].poolIds=[];
 const p=preflightPlan(f);
 assert.equal(p.poolApprovalRequired,false);assert.equal(p.liveAcceptanceRequired,true);
 assert.equal(p.ownerApprovalRequired,true);
});
test('a stale registry fingerprint or retired role cannot pass even in a draft',()=>{
 const f=fixture();f.registry.get(row.characterId).status='retired';
 assert.throws(()=>preflightPlan(f),/STALE_REGISTRY_SNAPSHOT/);
 f.target.registrySnapshotSha256=fingerprintRegistry(f.registry);
 assert.throws(()=>preflightPlan(f),/IDENTITY_NOT_RELEASABLE/);
});
