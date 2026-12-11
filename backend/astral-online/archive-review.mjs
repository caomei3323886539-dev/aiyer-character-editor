// Alpha 3B.1 — read-only archive review, not a publisher.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {createContext,runInContext} from 'node:vm';
import {pathToFileURL} from 'node:url';
import {validatePackage,verifyAssets} from './publisher.mjs';
import {advancedFromSettlement} from './advanced-profile.mjs';
import {DYNAMIC_ENGINE,talentProjection} from './dynamic-profile.mjs';
import {GROWTH_ENGINE,projectGrowth} from './growth-profile.mjs';
const require=createRequire(import.meta.url),Skills=require('../../astral-portrait-skills.js'),Elements=require('../../astral-portrait-elements.js'),V=require('../../combat-adapter-v52.js');
const keys=['hp','mp','attack','defense','speed'];
const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
const finite=x=>['string','number'].includes(typeof x)&&String(x).trim()!==''&&Number.isFinite(Number(x));
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const plain=x=>String(x??'').trim();
export async function settlement(){
 const ctx=createContext({});ctx.window=ctx;
 for(const f of ['magic-settlement-v340.js','character-settlement.js']){
  const code=await readFile(new URL('../../'+f,import.meta.url),'utf8');runInContext(code,ctx,{filename:f,timeout:1000});
 }
 return ctx.aiyerSettlement350;
}
export async function reviewArchive(archive,meta){
 if(!object(archive)||!object(meta))throw Error('Expected one archive object and reviewed metadata');
 const c=structuredClone(archive),blocks=[],notices=[];
 if(c.characterType==='companion')blocks.push('伴生器档案需要独立转换规范');
 if(!object(c.combat))blocks.push('缺少战斗资料');
 if(!plain(c.name)||!plain(c.race)||!Elements.element(c.element)||!['输出','坦克','辅助','治疗','召唤'].includes(c.role))blocks.push('姓名、种族、元素或战斗定位不完整');
 if(!finite(c.combat?.level)||Number(c.combat.level)!==1)blocks.push('官方初始配置必须提供明确的1级档案；不自动反推成长');
 const stage=c.combat?.numericDesign?.previewStage;if(stage!=null&&(!finite(stage)||Number(stage)!==0))blocks.push('突破阶段必须为0');
 if(!Array.isArray(c.skills)||c.skills.length!==4)blocks.push('必须包含四项原始技能');
 for(const k of keys){const raw=c.combat?.numericDesign?.stats?.[k]?.base??c.combat?.baseAttributes?.[k]?.total??c.combat?.[k];if(!finite(raw)||Number(raw)<0||(['hp','attack','speed'].includes(k)&&Number(raw)<=0))blocks.push('缺失或无效基础属性 '+k)}
 const equipment=c.equipment||{};
 const equipped=!!(equipment.exclusive&&equipment.exclusive.equipped!==false&&Object.keys(equipment.exclusive).length);
 if(equipped&&meta.reviewWeapon!==true)blocks.push('已装备武器需明确审核为独立候选装备');
 const cfg=c.combat?.numericDesign?.cycleV54||{},active=(c.combat?.talents||[]).filter(t=>t?.active===true);
 if((equipped||active.some(t=>plain(t.bonus)))&&keys.some(k=>!finite(c.combat?.numericDesign?.stats?.[k]?.base)))blocks.push('需提供原始五维基值，避免旧结算总值重复计入装备或天赋');
 if(equipped&&(cfg.weaponEnabled===false||!plain(equipment.exclusive.name)||!Elements.element(equipment.exclusive.element)||!finite(equipment.exclusive.attack)||Number(equipment.exclusive.attack)<0||!finite(equipment.exclusive.elementDamage)||Number(equipment.exclusive.elementDamage)<0))blocks.push('武器原始资料不完整');
 if(Object.values(equipment.ownerContractBonus2128||{}).some(v=>Number(v)!==0))blocks.push('存在契约物加成');
 if(Object.values(equipment.magicGear?.items||{}).some(v=>v&&v.equipped!==false&&v.activeSlot330!==-1))blocks.push('存在已装备魔装');
 if(active.length>4||(c.combat?.talents||[]).slice(4).some(t=>t?.active===true))blocks.push('专属天赋超出四项');
 if((cfg.raceTalentConfirmed===true||cfg.profileTalentConfirmed===true)&&cfg.enabled!==true)blocks.push('固有天赋配置未启用');
 if([c.talentEffect,c.talentFree,c.talent].some(v=>plain(v))&&(cfg.enabled!==true||(!cfg.raceTalentConfirmed&&!cfg.profileTalentConfirmed)))blocks.push('档案固有天赋未确认');
 if(c.role==='召唤')blocks.push('召唤机制尚未进入官方包规范');
 if(blocks.length)return {status:'blocked',blockers:blocks,notices,package:null,sourceDigest:digest(archive)};
 const engine=await settlement(),bare=structuredClone(c);
 if(equipped)bare.equipment.exclusive.equipped=false;
 const snap=engine.snapshot(bare),compiled=Skills.compile(bare,snap),elemental=Elements.archive(bare,snap,engine);
 for(const k of keys)if(!finite(snap.base[k])||!Number.isSafeInteger(Number(snap.base[k])))blocks.push('结算值无法无损映射为整数 '+k);
 for(const k of compiled.skills)if(!k.enabled)blocks.push(k.slot+'：'+k.issues.join('；'));
 let talents;try{talents=talentProjection(bare,compiled)}catch(e){blocks.push(e.message)}
 if(compiled.synergy.weapon.rules.length||compiled.synergy.weapon.inherentBonus)blocks.push('裸装配置含武器效果');
 let advanced;try{advanced=advancedFromSettlement(bare,snap,engine,elemental.element)}catch(e){blocks.push(e.message)}
 // Detect any divergence from the runtime normalization, rather than publishing clamped values.
 if(advanced){for(const k of ['critRate','critDamage'])if(advanced[k]!==elemental[k])blocks.push('APB advanced mismatch '+k);for(const [e,v] of Object.entries(advanced.elements))for(const [k,n] of Object.entries(v))if(n!==elemental.elements[e][k])blocks.push('APB elemental mismatch '+e+'/'+k);for(const k of ['energyEfficiency','healingBonus'])if(advanced[k]!==compiled.synergy[k])blocks.push('APB synergy mismatch '+k)}
 let weapon=null;
 const skillRows=comp=>comp.skills.map(({slot,name,cost,cooldown,minAction,effects})=>({slot,name,cost,cooldown,minAction,effects:structuredClone(effects)}));
 if(equipped){
  const ws=engine.snapshot(c),wc=Skills.compile(c,ws),we=Elements.archive(c,ws,engine),raw=V.weaponLink(c,{...cfg,enemyHpPercentByTurn:[]});
  if(!raw.enabled||raw.pending.length||wc.synergy.pending.length||raw.rules.length!==wc.synergy.weapon.rules.length||raw.inherentBonus!==wc.synergy.weapon.inherentBonus||JSON.stringify(raw.rules)!==JSON.stringify(wc.synergy.weapon.rules))blocks.push('武器效果未确认或超出 APB 范围');
  if(plain(equipment.exclusive.inherentEffect)&&!raw.inherentBonus&&!raw.rules.some(t=>t.kind==='固有能力'))blocks.push('武器固有能力未映射');
  if(plain(equipment.exclusive.resonanceEffect)&&!raw.resonance)blocks.push('武器共鸣未激活，暂不生成完整装备候选');
  if(plain(equipment.exclusive.resonanceEffect)&&raw.resonance&&!raw.rules.some(t=>t.kind==='共鸣效果'))blocks.push('武器共鸣效果未映射');
  if(keys.some(k=>!finite(ws.base[k])||!Number.isSafeInteger(Number(ws.base[k])))||wc.skills.some(k=>!k.enabled))blocks.push('武器装配结算或技能无效');
  try{const wa=advancedFromSettlement(c,ws,engine,we.element);
   for(const k of ['critRate','critDamage'])if(wa[k]!==we[k])blocks.push('武器进阶属性不一致 '+k);
   for(const [e,v] of Object.entries(wa.elements))for(const [k,n] of Object.entries(v))if(n!==we.elements[e][k])blocks.push('武器元素属性不一致 '+e+'/'+k);
   for(const k of ['energyEfficiency','healingBonus'])if(wa[k]!==wc.synergy[k])blocks.push('武器协同属性不一致 '+k);
   if(JSON.stringify(talentProjection(c,wc))!==JSON.stringify(talents))blocks.push('装配前后天赋配置不一致');
   weapon={name:plain(equipment.exclusive.name),element:wc.synergy.weapon.element,inherentBonus:wc.synergy.weapon.inherentBonus,rules:structuredClone(wc.synergy.weapon.rules),loadout:{base:Object.fromEntries(keys.map(k=>[k,Number(ws.base[k])])),advanced:wa,regen:wc.regen,skills:skillRows(wc)}};
  }catch(e){blocks.push(e.message)}
 }
 if(blocks.length)return {status:'blocked',blockers:blocks,notices,package:null,sourceDigest:digest(archive)};
 const draft={schemaVersion:1,characterId:meta.characterId,revision:meta.revision,displayName:plain(c.name),element:elemental.element,role:c.role,profile:{race:plain(c.race),description:meta.publicDescription},battleConfig:{engine:DYNAMIC_ENGINE,advanced,dynamic:{talents,weapon},base:Object.fromEntries(keys.map(k=>[k,Number(snap.base[k])])),regen:compiled.regen,skills:compiled.skills.map(({slot,name,cost,cooldown,minAction,effects})=>({slot,name,cost,cooldown,minAction,effects:structuredClone(effects)}))},assets:structuredClone(meta.assets)};
 try{if(meta.reviewGrowth===true){draft.battleConfig.growth=projectGrowth(c,bare,draft.battleConfig,engine,Skills.compile);draft.battleConfig.engine=GROWTH_ENGINE}validatePackage(draft)}catch(e){return {status:'blocked',blockers:[e.message],notices,package:null,sourceDigest:digest(archive)}}
 notices.push('候选包已映射实际结算后的暴击、治疗、回魔及十元素属性；仍须完成正式发行服务。');
 notices.push(meta.reviewGrowth===true?'已生成90级实际成长与突破等级门槛；技能等级仅支持1级，契约物、魔装及正式装备持有校验仍需开发。':'已确认动态天赋与独立武器装配候选已映射；成长需显式 reviewGrowth:true 及原始基值。');
 return {status:'review_only',blockers:[...(meta.reviewGrowth===true?[]:['官方成长规范尚未映射']),'技能等级成长、完整装备规范及持有校验尚未接入','签名资源激活及可信发行服务尚未接入'],notices,sourceDigest:digest(archive),packageDigest:digest(draft),package:draft,review:{settledBase:draft.battleConfig.base,advanced:structuredClone(snap.advanced),elemental,skillSources:compiled.skills.map(k=>({slot:k.slot,source:k.source}))}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{if(process.argv.length!==5)throw Error('Usage: node archive-review.mjs archive.json metadata.json repository-root');const [archive,meta]=await Promise.all(process.argv.slice(2,4).map(async p=>JSON.parse(await readFile(p,'utf8'))));const report=await reviewArchive(archive,meta);if(report.package){await verifyAssets(report.package,process.argv[4]);report.assetsVerified=true}console.log(JSON.stringify(report,null,2));if(report.status==='blocked')process.exitCode=2}
 catch(e){console.error(e.message);process.exitCode=1}
}
