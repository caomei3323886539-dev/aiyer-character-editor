import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {assessCompanionCandidate} from '../companion-candidate.mjs';

const row=(hp,mp,attack,defense,speed)=>({hp,mp,attack,defense,speed});
const stats=Object.fromEntries(Object.entries(row(700,500,250,80,100)).map(([k,base])=>[k,{base}]));
const fixture=()=>({characterType:'companion',name:'wrong name',race:'龙族',role:'坦克',element:'空数',portrait:'private-image',
 companionProfile472:{name:'演练一号',race:'天翼族',position:'输出',story:'private-lore',numericDesign840:{stats:structuredClone(stats)},
 skills:Array.from({length:4},(_,i)=>({name:'演练'+i,cost:'0',cooldown:'无',effect:'造成攻击力的100%物理伤害'}))},
 combat:{level:1,numericDesign:{previewStage:0,stats:structuredClone(stats)}},
 equipment:{exclusive:{equipped:true,attack:120,element:'空数',elementDamage:5,artwork:'private-weapon-art'},ownerContractBonus2128:{hp:20,attack:30,speed:15},
 magicGear:{items:{speed:{activeSlot330:0,crestAffixes300:[{key:'speed',value:12,unit:''}]}}}}});
const wrap=x=>({archiveType:'astral-single-character',list:[x]});
test('maps independent identity and isolates each source, with actual settlement parity',async()=>{
 const j=fixture(),before=JSON.stringify(j),r=await assessCompanionCandidate(wrap(j));
 assert.equal(JSON.stringify(j),before);
 assert.deepEqual(r.identity,{name:'演练一号',race:'天翼族',element:'空数',role:'输出'});
 assert.deepEqual(r.rawBase,row(700,500,250,80,100));
 assert.deepEqual(r.bare,row(900,800,350,680,140));
 assert.deepEqual(r.projections.weapon.deltaFromBare,row(0,0,120,0,0));
 assert.deepEqual(r.projections.contract.deltaFromBare,row(20,0,30,0,15));
 assert.deepEqual(r.projections.magic.deltaFromBare,row(0,0,0,0,12));
 assert.deepEqual(r.nativeBase,row(920,800,500,680,167));
 assert.equal(r.parity,true);
 assert.equal(r.productionReady,false);
 assert.ok(r.skills.every(s=>s.executable));
 assert.doesNotMatch(JSON.stringify(r),/private-|wrong name|"battleConfig"|"package"/);
});
test('does not fall back to totals when duplicated raw fields are absent or disagree',async()=>{
 for(const edit of [j=>delete j.companionProfile472.numericDesign840.stats.attack,j=>j.combat.numericDesign.stats.attack.base=500,j=>delete j.combat.numericDesign.stats.attack,j=>j.combat.level=31,j=>j.combat.numericDesign.previewStage=2,j=>delete j.companionProfile472.race]){
  const j=fixture();j.combat.baseAttributes={attack:{total:500}};edit(j);
  await assert.rejects(assessCompanionCandidate(j),/伴生器候选/);
 }
 await assert.rejects(assessCompanionCandidate({archiveType:'astral-single-character',list:[fixture(),fixture()]}),/单角色导出/);
});
test('deselected weapon and unsupported raw moves cannot become release-ready',async()=>{
 const j=fixture();j.equipment.exclusive.equipped=false;j.companionProfile472.skills[0].effect='瞬移到目标身后';j.companionProfile472.talentEffect='开场特殊机制';
 const r=await assessCompanionCandidate(j);
 assert.equal(r.active.weapon,false);
 assert.equal(r.projections.weapon.deltaFromBare.attack,0);
 assert.equal(r.skills[0].executable,false);
 assert.equal(r.parity,true);
 assert.equal(r.productionReady,false);
 assert.ok(r.blockers.some(x=>x.includes('固有天赋')));
});
test('CLI emits diagnostic JSON without modifying its input file',()=>{
 const dir=mkdtempSync(join(tmpdir(),'companion-candidate-ci-')),file=join(dir,'archive.json'),source=JSON.stringify(wrap(fixture()));
 try{
  writeFileSync(file,source);
  const r=JSON.parse(execFileSync(process.execPath,[fileURLToPath(new URL('../companion-candidate.mjs',import.meta.url)),file],{encoding:'utf8'}));
  assert.equal(r.status,'offline_review_only');
  assert.equal(readFileSync(file,'utf8'),source);
 }finally{rmSync(dir,{recursive:true,force:true})}
});
