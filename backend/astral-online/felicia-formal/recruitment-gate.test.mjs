import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {feliciaRecruitmentPreflight as enter} from './recruitment-gate.mjs';
const config=JSON.parse(await readFile(new URL('../../../assets/recruitment/season-one.json',import.meta.url),'utf8'));
test('Felicia remains closed and unresolved pool slots cannot be silently dropped',()=>{
 const x=enter(config);
 assert.equal(config.recruitment_enabled,false);
 assert.equal(config.paid_currency_enabled,false);
 assert.equal(config.pools.find(p=>p.id===x.pool).enabled,false);
 assert.equal(x.openReady,false);
 assert(x.blockers.includes('FELICIA_FORMAL_PUBLICATION_REQUIRED'));
 assert(x.blockers.includes('UNPUBLISHED_POOL_SLOTS'));
 assert(x.unresolvedSlots.includes('felicia'));
});
test('even with signed Felicia and operator approval, unfinished roster cannot open',()=>{
 const x=enter(config,{transactionVerified:true,operationApproval:true,publishedRows:[{
  character_id:'CHR-900002',revision:1,status:'published',battle_config:{engine:'APB-extension/1',
  candidateSha256:'6fa086aec2556c9bd5ed15394bc10e7a72f4586fba2d83f811da54d281aed775',
  engineSha256:'024678bf0a54f5dcf4b9e630276e34a62fab6c249c504f82a5bc17c77b898b09'}
 }]});
 assert.deepEqual(x.blockers,['UNPUBLISHED_POOL_SLOTS']);
 assert(!x.unresolvedSlots.includes('felicia'));assert.equal(x.openReady,false);
});
test('pity configuration is pin-checked',()=>{
 const c=structuredClone(config);
 c.pools.find(x=>x.id==='limited-felicia-s1').milestone.quantity=20;
 assert.throws(()=>enter(c),/FELICIA_POOL_INVALID/);
});
