import assert from 'node:assert/strict';
import test from 'node:test';
import {assignDraftIdentities as plan} from './draft-identities.mjs';
const r=[
 {characterId:'CHR-900001',revision:2,status:'published',key:null},
 {characterId:'CHR-900002',revision:1,status:'published',key:'felicia'},
 {characterId:'CHR-900003',revision:1,status:'retired',key:null},
 {characterId:'CHR-900004',revision:0,status:'reserved',key:'iris'},
];
const run=(requests,over={})=>plan({requests,registry:r,first:900001,last:900010,...over});
test('inherit exact approved historical identity and increment revisions',()=>{
 const p=run([{key:'slaytia',legacyId:'CHR-900001'},{key:'felicia'}]);
 assert.deepEqual(p.roles.map(x=>[x.characterId,x.expectedRevision,x.revision]),[['CHR-900002',1,2],['CHR-900001',2,3]]);
 assert.equal(p.productionMutation,false);assert.equal(p.requiresRegistryReservation,true);
});
test('allocate deterministically around published, reserved and retired IDs',()=>{
 const a=run([{key:'vesta'},{key:'aurora'},{key:'iris'}]);
 assert.deepEqual(a,run([{key:'iris'},{key:'aurora'},{key:'vesta'}]));
 assert.deepEqual(a.roles.map(x=>[x.characterId,x.revision]),[['CHR-900005',1],['CHR-900004',1],['CHR-900006',1]]);
});
test('reject unknown legacy, ownership collisions and second import of one ID',()=>{
 assert.throws(()=>run([{key:'new',legacyId:'CHR-900099'}]),/LEGACY_ID_CONFLICT/);
 assert.throws(()=>run([{key:'other',legacyId:'CHR-900002'}]),/LEGACY_ID_CONFLICT/);
 assert.throws(()=>run([{key:'one',legacyId:'CHR-900001'},{key:'two',legacyId:'CHR-900001'}]),/DUPLICATE_IDENTITY/);
});
test('retired IDs are permanently blocked from automatic draft use',()=>{
 assert.throws(()=>run([{key:'old',legacyId:'CHR-900003'}]),/IDENTITY_NOT_RELEASABLE/);
 assert.throws(()=>run([{key:'new'}],{last:900004}),/ID_RANGE_EXHAUSTED/);
});
test('fail closed on ambiguous or malformed registry snapshot',()=>{
 assert.throws(()=>run([{key:'new'}],{registry:[...r,r[1]]}),/INVALID_REGISTRY/);
 assert.throws(()=>run([{key:'new'}],{registry:[{...r[0],revision:0}]}),/INVALID_REGISTRY/);
 assert.throws(()=>run([{key:'new'}],{registry:[...r,{...r[1],characterId:'CHR-900007'}]}),/INVALID_REGISTRY/);
});
