const test=require('node:test'),assert=require('node:assert/strict'),E=require('../astral-portrait-combat.js');
const a={hp:6000,mp:100,attack:1200,defense:300,speed:120},b={hp:7000,mp:100,attack:650,defense:250,speed:95};
test('speed and immutable snapshot',()=>{let s=E.create(a,b);assert.equal(E.actor(s),'ally');let n=E.step(s,1);assert.equal(s.ally.mp,60);assert.equal(n.ally.mp,35);assert.equal(n.ally.cool,2);assert.equal(n.ally.chain,true);assert.equal(n.enemy.hp,4600);assert.equal(a.hp,6000)});
test('cooldown and derived gate',()=>{let s=E.create(a,b);assert.equal(E.available(s,2),false);assert.throws(()=>E.step(s,2));s=E.step(s,1);while(E.actor(s)==='enemy')s=E.step(s);assert.equal(E.available(s,1),false);assert.equal(E.available(s,2),true);s=E.step(s,2);assert.equal(s.ally.chain,false)});
test('victory and defeat',()=>{for(const [aa,bb,result] of [[{...a,attack:100000},b,'win'],[{...a,hp:1},{...b,speed:999},'lose']]){let s=E.create(aa,bb);s=E.step(s);assert.equal(s.result,result);assert.equal(E.step(s),s)}});
test('invalid attributes rejected',()=>{assert.throws(()=>E.create({...a,speed:0},b));assert.throws(()=>E.create({...a,hp:'—'},b))});

test('preview is deterministic, matches action ordering, does not change state',()=>{let s=E.create(a,b);const before=JSON.stringify(s),order=E.preview(s,8);assert.equal(order[0],E.actor(s));assert.deepEqual(order,["ally","enemy","ally","enemy","ally","enemy","ally","ally"]);assert.equal(JSON.stringify(s),before);assert.deepEqual(E.preview({...s,result:'win'}),[]);assert.equal(E.preview(s,100).length,20)});
test('empty required attributes rejected',()=>{assert.throws(()=>E.create({...a,mp:''},b));assert.throws(()=>E.create({...a,defense:null},b))});

const S=require('../astral-portrait-skills.js');
function profile(skills,combat){return S.compile({skills,combat},{base:a})}
const skill=(effect,cost='0',cooldown='0')=>({name:'档案技能',effect,cost,cooldown});
function allyTurn(s){while(!s.result&&E.actor(s)==='enemy')s=E.step(s);return s}
test('profile direct formula, percentage mana, independent cooldown, no training chain',()=>{const cfg=profile([skill('造成攻击力的200%魔法伤害','最大魔力的25%','2'),skill('恢复1000点生命'),skill('造成100点伤害'),skill('获得300点护盾')]);assert.equal(cfg.skills.filter(k=>k.enabled).length,4);let s=E.create(a,b,cfg);assert.equal(s.ally.mp,100);assert.equal(E.available(s,2),true);const n=E.step(s,0);assert.equal(n.ally.mp,75);assert.equal(n.enemy.hp,5080);assert.equal(n.ally.cd[0],2);assert.equal(s.ally.cd[0],0);assert.equal(E.available(allyTurn(n),0),false)});
test('unrecognized conditional or repeated effects disabled; no silent fallback',()=>{const cfg=profile([skill('若敌人生命低于30%，造成1000点伤害'),skill('造成100点伤害；造成200点伤害'),skill('造成100点伤害','未知'),skill('造成100点伤害','0','未知')]);assert.equal(cfg.skills.filter(k=>k.enabled).length,0);let s=E.create(a,b,cfg);assert.equal(E.available(s,0),false);assert.equal(E.available(s,-1),true);assert.throws(()=>E.step(s,0));assert.equal(E.step(s,-1).enemy.hp,b.hp)});
test('shield absorbs enemy hit, self heal, mana recovery and buff expiry',()=>{const cfg=profile([skill('获得700点护盾'),skill('为自身恢复1000点生命；自身恢复10点魔力'),skill('自身攻击力提高50%，持续2回合'),skill('造成攻击力的100%伤害')]);assert.equal(cfg.skills.filter(k=>k.enabled).length,4);let s=E.create(a,b,cfg);s=E.step(s,0);s=allyTurn(s);assert.equal(s.ally.hp,a.hp);assert.equal(s.ally.shield,200);s=E.step(s,2);s=allyTurn(s);assert.equal(s.ally.buffs[0].remaining,2);s=E.step(s,3);assert.equal(s.log.at(-1).damage,1440);assert.equal(s.ally.buffs[0].remaining,1);s=allyTurn(s);s=E.step(s,1);assert.equal(s.ally.buffs.length,0);assert.equal(s.ally.hp,a.hp)});
test('confirmed V5 values, explicit no-effect fields and unconfirmed disabled',()=>{const x={cost:10,interval:3,damage:800,heal:0,shield:0,manaGain:0,hpCost:0,supportTurns:0,minRound:2,conditionsConfirmed:true};const cfg=profile([skill('复杂原描述'),skill('造成100点伤害')],{numericDesign:{cycleV54:{enabled:true,manaRegen:5,skills:{0:x,1:{conditionsConfirmed:false}}}}});assert.equal(cfg.skills[0].enabled,true);assert.equal(cfg.skills[0].cooldown,2);assert.equal(cfg.skills[1].enabled,false);let s=E.create(a,b,cfg);assert.equal(E.available(s,0),false);s=allyTurn(E.step(s,-1));assert.equal(E.available(s,0),true);s=E.step(s,0);assert.equal(s.ally.mp,95);assert.equal(s.log.at(-1).damage,640)});
test('companion uses isolated profile and does not mutate archive',()=>{const c={characterType:'companion',skills:[skill('造成999点伤害')],companionProfile472:{skills:[skill('造成123点伤害')]}};const before=JSON.stringify(c),cfg=S.compile(c,{base:a});assert.equal(cfg.skills[0].effects[0].value,123);assert.equal(JSON.stringify(c),before)});

test('hunt-only commands for an entirely unparsed legacy profile preserve the archive and MP gates',()=>{
 const c={name:'旧档案角色',element:'空数',skills:['空·置换','空·传送','空·魔枪','空·天击'].map(name=>({name}))};
 const before=JSON.stringify(c);
 assert.ok(S.compile(c,{base:a}).skills.every(k=>!k.enabled));
 const cfg=S.compileHunt(c,{base:a},E.skills);
 assert.ok(cfg.skills.every(k=>k.generic&&k.enabled));
 let s=E.create(a,b,cfg);
 s=allyTurn(E.step(s,1));
 assert.ok(s.enemy.hp<b.hp);
 assert.equal(s.ally.mp,a.mp-E.skills[1].cost);
 assert.equal(E.available(s,1),false);
 assert.equal(E.available(E.create({...a,mp:0},b,cfg),3),false);
 assert.equal(JSON.stringify(c),before);
 c.skills[0]=skill('造成100点伤害');
 const partial=S.compileHunt(c,{base:a},E.skills);
 assert.equal(partial.skills[0].enabled,true);
 assert.equal(partial.skills[1].enabled,false);
});

test('published Slaytia skills replace the old four slots in hunt',()=>{
 const c={name:'斯蕾缇娅',element:'空数',skills:['空·置换','空·传送','空·魔枪','空·天击'].map(name=>({name}))};
 const cfg=S.compileHunt(c,{base:a},E.skills);
 assert.deepEqual(cfg.skills.map(k=>k.name),['空之镰·裁断','空域魔枪','虚空置换','神羽天击']);
 assert.deepEqual(cfg.skills.map(k=>k.cost),[0,15,5,50]);
 assert.deepEqual(cfg.skills.map(k=>k.cooldown),[0,2,1,7]);
 const start=()=>E.create(a,{...b,hp:100000,defense:0},cfg);
 const lance=E.step(start(),1);
 assert.equal(lance.log.at(-1).hits,5);
 assert.equal(lance.log.at(-1).damage,3900);
 const shifted=allyTurn(E.step(start(),2));
 assert.equal(shifted.ally.buffs[0].percent,18);
 const cut=E.step(shifted,0);
 assert.equal(cut.log.at(-1).damage,1416);
 assert.equal(cut.log.at(-1).manaGain,5);
 assert.equal(cut.ally.buffs.length,0);
 assert.equal(E.step(start(),3).log.at(-1).damage,12252);
});

test('Slaytia talents only activate from saved named unlocks',()=>{
 const c={id:'CHR-900001',combat:{talents:['星间回响','天羽谐律','空枢行迹','裂界神辉'].map(name=>({name,active:true}))}};
 const cfg=S.compile(c,{base:a});
 assert.equal(cfg.regen,10);
 assert.equal(cfg.skills[1].cost,13);
 assert.equal(cfg.skills[2].effects[1].percent,25);
 assert.equal(cfg.skills[3].effects[0].percent,1225.2);
 c.combat.talents[0].active=false;
 assert.equal(S.compile(c,{base:a}).skills[2].effects[1].percent,18);
});

test('legacy companion-profile Slaytia uses official skills, including spaced names and element suffix',()=>{
 const c={id:'archive-local',characterType:'companion',companionProfile472:{
  name:' 斯蕾缇娅 ',element:'空数元素',
  skills:['空 ・ 置换','空 • 传送','空 · 魔枪','空 · 天击'].map(name=>({name}))
 }};
 const cfg=S.compileHunt(c,{base:{...a,mp:1026}},E.skills);
 assert.deepEqual(cfg.skills.map(k=>k.name),['空之镰·裁断','空域魔枪','虚空置换','神羽天击']);
 assert.deepEqual(cfg.skills.map(k=>k.cost),[0,154,51,513]);
 assert.ok(cfg.skills.every(k=>!k.generic));
 c.companionProfile472.name='其他角色';
 assert.ok(S.compileHunt(c,{base:a},E.skills).skills.every(k=>k.generic));
});
