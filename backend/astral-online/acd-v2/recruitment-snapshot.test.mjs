import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {indexApprovedRecruitment,makeApprovedRecruitmentReader} from './recruitment-snapshot.mjs';
const bytes=await readFile(new URL('../../../assets/recruitment/season-one.json',import.meta.url));
const sourceFor=b=>({commit:'a'.repeat(40),revision:1,sha256:createHash('sha256').update(b).digest('hex')});
const edited=fn=>{const p=JSON.parse(bytes);fn(p);return Buffer.from(JSON.stringify(p));};

test('actual first-period pools have 13/13/12 reserved slots without opening recruitment',()=>{
 const s=indexApprovedRecruitment(bytes,sourceFor(bytes));
 assert.deepEqual([...s.notices.values()].map(x=>x.slotCount),[13,13,12]);
 assert.ok([...s.notices.values()].every(x=>x.unresolvedConfigSlots.length===12));
 assert.ok([...s.pools.values()].every(p=>p.status==='browse-only'&&p.configSha256===s.source.sha256));
 assert.ok(s.pools.get('limited-felicia-s1').allowedCharacterIds.includes('CHR-900002'));
 assert.ok(!s.pools.get('standard-s1').allowedCharacterIds.includes('CHR-900002'));
 assert.ok(s.pools.get('limited-felicia-s1').allowedCharacterIds.includes('CHR-900011'));
});

test('refuses changed odds, unmapped or repeated slots, invalid target and opened configs',()=>{
 const changed=edited(p=>{p.pools[0].groups[0].weight_bp++;p.pools[0].groups[1].weight_bp--;});
 assert.throws(()=>indexApprovedRecruitment(changed,sourceFor(bytes)),/CONFIG_CHANGED/);
 for(const [mutate,code] of [
  [p=>p.pools[0].enabled=true,/NOT_CLOSED/],
  [p=>p.paid_currency_enabled=true,/NOT_CLOSED/],
  [p=>p.pools[0].groups[1].character_keys.push('slaytia'),/INVALID_RECRUITMENT_MEMBERSHIP/],
  [p=>p.pools[0].groups[1].character_keys.push('missing'),/INVALID_RECRUITMENT_MEMBERSHIP/],
  [p=>p.roster[1].official_id=p.roster[0].official_id,/INVALID_RECRUITMENT_ROSTER/],
  [p=>p.pools[0].groups[0].weight_bp++,/INVALID_RECRUITMENT_WEIGHT_TOTAL/],
  [p=>p.pools[0].milestone.character_key='felicia',/INVALID_RECRUITMENT_REWARD_TARGET/],
  [p=>p.first_period.pool_ids.pop(),/INVALID_RECRUITMENT_PERIOD/],
 ]){const b=edited(mutate);assert.throws(()=>indexApprovedRecruitment(b,sourceFor(b)),code)}
});

test('reader checks current approved source each time using a fixed, immutable Git path',async()=>{
 let approved=sourceFor(bytes);
 const fetched=[];
 const reader=makeApprovedRecruitmentReader({getApprovedSource:async()=>approved,fetcher:async(url,opts)=>{
  fetched.push(url);assert.equal(opts.redirect,'error');return new Response(bytes);
 }});
 assert.equal((await reader()).source.revision,1);
 approved={...approved,commit:'b'.repeat(40),revision:2};
 assert.equal((await reader()).source.revision,2);
 assert.deepEqual(fetched,['a','b'].map(k=>'https://raw.githubusercontent.com/caomei3323886539-dev/aiyer-character-editor/'+k.repeat(40)+'/assets/recruitment/season-one.json'));
 approved={...approved,commit:'main'};
 await assert.rejects(reader(),/RECRUITMENT_SOURCE_NOT_APPROVED/);
 assert.equal(fetched.length,2);
});
