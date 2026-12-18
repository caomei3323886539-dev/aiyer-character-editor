const test=require('node:test'), assert=require('node:assert/strict');
const config=require('../assets/recruitment/season-one.json');
const rules=require('../astral-recruitment-rules.js');
const [slaytia,felicia,standard]=config.pools;
const state=(misses,total=0,owned=[])=>({misses,total,owned,milestoneGranted:false});
test('19 slots and three closed pools with valid base probabilities',()=>{
 assert.equal(config.roster.length,19);
 for(const pool of config.pools){
  assert.equal(pool.enabled,false);
  const groups=rules.groups(config,pool);
  assert.equal(groups.reduce((n,g)=>n+g.weight,0),10000);
  assert.equal(groups.at(-1).weight,9700);
 }
 assert.equal(standard.groups[0].character_keys.length,7);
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
test('standard pity selects one of seven five-stars and ten pulls cost 1200',()=>{
 const result=rules.settle(config,standard,state(79),10,n=>n-1);
 assert.equal(result.cost,1200);
 assert.equal(result.draws[0].character,standard.groups[0].character_keys[6]);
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

test('probability disclosure aggregates rarity groups and supports a newly configured limited pool',()=>{
 const cfg=JSON.parse(require('node:fs').readFileSync('assets/recruitment/season-one.json','utf8'));
 const rules=require('../astral-recruitment-rules.js');
 for(const [pool, featured] of cfg.pools.map((pool,i)=>[pool,['斯蕾缇娅','菲莉娅',undefined][i]])){
  const result=rules.disclosure(cfg,pool);
  assert.equal(result.featured?.display_name,featured);
  assert.deepEqual(result.summary.map(group=>Math.round(group.weight)), featured?[150,150,9700]:[300,9700]);
 }
 const future={...cfg.pools[0],id:'future-limited',pity:{...cfg.pools[0].pity,qualifying_character_key:'future'},
  groups:[{weight_bp:225,character_keys:['future']},cfg.pools[0].groups[1],{...cfg.pools[0].groups[2],weight_bp:9625}]};
 const result=rules.disclosure({...cfg,roster:[...cfg.roster,{key:'future',display_name:'新角色',rarity:5}]},future);
 assert.equal(result.featured.display_name,'新角色');
 assert.deepEqual(result.summary.map(group=>Math.round(group.weight)),[225,150,9625]);
});
