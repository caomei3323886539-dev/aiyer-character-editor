const test=require('node:test'),assert=require('node:assert/strict'),C=require('../astral-portrait-combat.js'),T=require('../astral-portrait-team.js'),S=require('../astral-portrait-skills.js'),Y=require('../astral-portrait-synergy.js');
const base={hp:1000,mp:100,attack:100,defense:0,speed:100},skill=(effect,cost='0')=>({name:'测试技',effect,cost,cooldown:'0'}),compile=(skills,extra={},advanced={})=>S.compile({skills,...extra},{base,advanced});
const d=(name,speed,config)=>({name,base:{...base,speed},config}), enemy=d('敌',10);
test('explicit whole-team heal and lowest-life shield, no implicit team targets',()=>{const c=compile([skill('我方全体恢复100点生命'),skill('生命比例最低的我方角色获得200点护盾'),skill('我方全体攻击力提高20%，持续2回合'),skill('我方全体造成100点伤害')],{}, {healingBonus:50});assert.deepEqual(c.skills.map(k=>k.enabled),[true,true,true,false]);let s=T.create([d('治疗',120,c),d('队友',20,c)], [enemy]);s={...s,allies:s.allies.map((u,i)=>({...u,hp:i?400:800}))};const before=JSON.stringify(s);let n=T.step(s,0);assert.deepEqual(n.allies.map(u=>u.hp),[950,550]);assert.equal(n.log.at(-1).heal,300);assert.equal(JSON.stringify(s),before);n=T.step(n,1);assert.equal(n.allies[1].shield,200);n=T.step(n,2);assert.ok(n.allies.every(u=>u.buffs[0].remaining===2));assert.equal(n.allies[1].actions,0)});
test('confirmed V5 talent cost, cooldown, damage and mana modifiers; inactive excluded',()=>{const t={confirmed:true,costReduction:.2,manaRegen:4,onCastMana:5,cooldownReduction:1,damageBonus:.5,skillId:'0'};const cfg=compile([skill('造成100点伤害','20')],{combat:{talents:[{active:true,name:'联动'},{active:false}],numericDesign:{cycleV54:{enabled:true,talents:{0:t,1:t},manaRegen:1}}}},{energyEfficiency:150});assert.equal(cfg.synergy.talents.length,1);const s=C.create({...base,speed:120},base,cfg),n=C.step(s,0);assert.equal(n.log[0].damage,150);assert.equal(n.log[0].cost,16);assert.equal(n.ally.mp,99);assert.equal(n.log[0].triggers[0],'联动')});
test('weapon cooldown and health condition, no duplicated flat attack',()=>{const c={element:'火',skills:[skill('造成100点火元素伤害'),skill('造成100点火元素伤害')],equipment:{exclusive:{name:'试验武器',element:'火',attack:'20',inherentEffect:'使用此武器造成火属性伤害时，伤害提高20%。',resonanceEffect:'对生命高于70%的目标造成直接伤害时，该次伤害提高50%。每2回合最多触发一次。'}}};const cfg=S.compile(c,{base});let s=C.create({...base,speed:120},{...base,speed:10},cfg,{ally:{element:'火'}});let n=C.step(s,0);assert.equal(n.log[0].damage,180);assert.equal(n.ally.attack,100);n=C.step(n,0);assert.equal(n.log.at(-1).damage,120);assert.equal(Y.compile({...c,equipment:{exclusive:{...c.equipment.exclusive,equipped:false}}},{base}).weapon.rules.length,0)});
test('unconfirmed talents and unsupported weapon conditions do not execute',()=>{const c=compile([skill('造成100点伤害')],{combat:{talents:[{active:true,name:'未确认'}],numericDesign:{cycleV54:{enabled:true,talents:{0:{confirmed:false}}}}}});assert.equal(c.synergy.talents.length,0);assert.ok(c.synergy.pending.length);assert.equal(C.step(C.create({...base,speed:120},base,c),0).log[0].damage,100)});
test('team mana gain uses caster efficiency and excludes defeated units',()=>{const c=compile([skill('我方全体恢复10点魔力')],{},{energyEfficiency:150});let s=T.create([d('A',120,c),d('B',20,c),d('C',15,c)],[enemy]);s={...s,allies:s.allies.map((u,i)=>({...u,mp:50,hp:i===2?0:1000}))};const n=T.step(s,0);assert.deepEqual(n.allies.map(u=>u.mp),[65,65,50]);assert.equal(n.log.at(-1).manaGain,30)});

test('bound contract effects share APB execution and keep their own cooldown',()=>{
 const effect='主人释放主力技能后恢复最大魔力的10%。每3回合最多触发一次。';
 const active={ownerBonus2128:true,effect};
 const weapon={name:'书',attack:'1',element:'火',inherentEffect:'释放主力技能后恢复最大魔力的10%。每3回合最多触发一次。'};
 const make=contract=>compile([skill('造成100点伤害'),skill('造成100点伤害','30')],{equipment:{contract,exclusive:weapon}});
 const run=(cfg)=>C.step(C.create({...base,speed:120},{...base,speed:10},cfg),1);
 const enabled=run(make(active)),unbound=run(make({...active,ownerBonus2128:false}));
 assert.deepEqual(enabled.log[0].triggers,['固有能力·mana','契约物能力·mana']);
 assert.equal(enabled.ally.mp-unbound.ally.mp,10);
 assert.deepEqual(C.step(enabled,1).log.at(-1).triggers,[]);
 assert.equal(run(make({...active,effect:'召唤伙伴'})).ally.mp,unbound.ally.mp);
});
