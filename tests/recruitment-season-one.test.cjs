const test=require('node:test'), assert=require('node:assert/strict');
const config=require('../assets/recruitment/season-one.json');
const rules=require('../astral-recruitment-rules.js');
const [slaytia,felicia,standard]=config.pools;
const state=(misses,total=0,owned=[])=>({misses,total,owned,milestoneGranted:false});
test('14 unique roles: two exclusive limited five-stars and 12 shared standard roles',()=>{
 const all=config.roster.map(role=>role.key);
 const regular=standard.groups.flatMap(group=>group.character_keys);
 assert.equal(all.length,14);
 assert.equal(new Set(all).size,14);
 assert.equal(regular.length,12);
 assert.equal(new Set(regular).size,12);
 assert.deepEqual([...all].sort(),[...regular,'slaytia','felicia'].sort());
 assert.deepEqual(rules.groups(config,standard).map(group=>group.roles.map(role=>role.rarity)),
  [Array(5).fill(5),Array(7).fill(4)]);
 assert.deepEqual(config.first_period.pool_ids,[slaytia.id,felicia.id,standard.id]);
 for(const [pool,featured] of [[slaytia,'slaytia'],[felicia,'felicia']]){
  assert.deepEqual(pool.groups[0].character_keys,[featured]);
  assert.deepEqual(pool.groups.slice(1).map(group=>group.character_keys),
   standard.groups.map(group=>group.character_keys));
  assert.equal(rules.entries(config,pool).length,13);
 }
 assert.equal(config.recruitment_enabled,false);
 assert.equal(config.paid_currency_enabled,false);
 for(const pool of config.pools){
  assert.equal(pool.enabled,false);
  const groups=rules.groups(config,pool);
  assert.deepEqual(groups.map(group=>group.weight),pool===standard?[300,9700]:[150,150,9700]);
  assert.equal(groups.reduce((n,g)=>n+g.weight,0),10000);
  assert.equal(rules.entries(config,pool).filter(role=>role.rarity===5&&regular.includes(role.key))
   .every(role=>role.weight===(pool===standard?60:30)),true);
 }
});
test('limited soft pity boundaries and independent featured guarantees',()=>{
 for(const [pool,key] of [[slaytia,'slaytia'],[felicia,'felicia']]){
  for(const [draw,weight] of [[60,150],[61,350],[62,550],[79,3950]]){
   assert.deepEqual(rules.groups(config,pool,draw).map(g=>g.weight),[weight,150,9850-weight]);
  }
  const miss=rules.settle(config,pool,state(60),1,n=>n===10000?350:0);
  assert.equal(miss.state.misses,61);
  assert.equal(miss.draws[0].character,'std-elf');
  const result=rules.settle(config,pool,state(79,119,[key]),1,()=>0);
  assert.equal(result.cost,120);
  assert.equal(result.state.misses,0);
  assert.equal(result.draws[0].character,key);
  assert.deepEqual(result.draws[0].rewards.map(r=>r.quantity),[5,10]);
 }
});
test('standard pity selects one of five five-stars and ten pulls cost 1200',()=>{
 const result=rules.settle(config,standard,state(79),10,n=>n-1);
 assert.equal(result.cost,1200);
 assert.equal(result.draws[0].character,standard.groups[0].character_keys[4]);
 assert.equal(result.draws.filter(r=>r.pity).length,1);
 assert.equal(result.draws[2].rewards[0].quantity,2);
});

test('standard and limited pools declare distinct dedicated tickets',()=>{
 assert.equal(standard.ticket_item,'magic_ticket');
 assert.equal(slaytia.ticket_item,'astral_ticket');
 assert.equal(felicia.ticket_item,'astral_ticket');
 assert.equal(config.ticket_items[standard.ticket_item].display_name,'魔法礼券');
 assert.equal(config.ticket_items[slaytia.ticket_item].display_name,'星界礼券');
});
