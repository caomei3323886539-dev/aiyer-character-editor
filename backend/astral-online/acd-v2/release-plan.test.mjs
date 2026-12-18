import test from 'node:test';
import assert from 'node:assert/strict';
import {planRelease} from './release-plan.mjs';
const role={characterId:'CHR-999999',revision:1,packageSha256:'a'.repeat(64),manifestSha256:'b'.repeat(64),engine:'fixture',poolIds:['limited-test']};
const engines=new Set(['fixture']);
const plan=(entries,registry=new Map())=>planRelease(entries,registry,engines);
test('draft never publishes',()=>{const p=plan([role]);assert.equal(p.status,'DRAFT');assert.equal(p.productionMutation,false);assert.equal(p.approvalRequired,true)});
test('batch order deterministic',()=>{const b={...role,characterId:'CHR-999998'};assert.equal(plan([role,b]).planSha256,plan([b,role]).planSha256)});
test('reject duplicate identities',()=>assert.throws(()=>plan([role,role]),/INVALID_RELEASE_IDENTITY/));
test('reject stale revision',()=>assert.throws(()=>plan([role],new Map([[role.characterId,{revision:1}]])),/REVISION_CONFLICT/));
test('preserve existing identity on update',()=>assert.equal(plan([{...role,revision:2}],new Map([[role.characterId,{revision:1}]])).roles[0].expectedRevision,1));
test('reject unknown engine',()=>assert.throws(()=>plan([{...role,engine:'unknown'}]),/UNSUPPORTED_ENGINE/));
test('reject malformed hash',()=>assert.throws(()=>plan([{...role,packageSha256:'bad'}]),/INVALID_RELEASE_IDENTITY/));
test('reject duplicate pool',()=>assert.throws(()=>plan([{...role,poolIds:['a','a']}]),/INVALID_POOL_BINDING/));
test('strict type and database bounds reject coercible identifiers and digests',()=>{
 assert.throws(()=>plan([{...role,characterId:[role.characterId]}]),/INVALID_RELEASE_IDENTITY/);
 assert.throws(()=>plan([{...role,packageSha256:[role.packageSha256]}]),/INVALID_RELEASE_IDENTITY/);
 assert.throws(()=>plan([{...role,revision:2147483648}]),/INVALID_RELEASE_IDENTITY/);
});
