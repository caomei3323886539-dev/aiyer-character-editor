// Alpha 3B.1 — read-only archive review, not a publisher.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {createContext,runInContext} from 'node:vm';
import {pathToFileURL} from 'node:url';
import {validatePackage,verifyAssets} from './publisher.mjs';
import {ENGINE,advancedFromSettlement} from './advanced-profile.mjs';
const require=createRequire(import.meta.url),Skills=require('../../astral-portrait-skills.js'),Elements=require('../../astral-portrait-elements.js');
const keys=['hp','mp','attack','defense','speed'];
const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
const finite=x=>['string','number'].includes(typeof x)&&String(x).trim()!==''&&Number.isFinite(Number(x));
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const plain=x=>String(x??'').trim();
async function settlement(){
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
 if(equipment.exclusive&&equipment.exclusive.equipped!==false&&Object.keys(equipment.exclusive).length)blocks.push('已装备武器必须由独立官方装备配置接入');
 if(Object.values(equipment.ownerContractBonus2128||{}).some(v=>Number(v)!==0))blocks.push('存在契约物加成');
 if(Object.values(equipment.magicGear?.items||{}).some(v=>v&&v.equipped!==false&&v.activeSlot330!==-1))blocks.push('存在已装备魔装');
 if((c.combat?.talents||[]).some(v=>v?.active===true))blocks.push('存在激活天赋；不得静默丢弃');
 if(c.role==='召唤')blocks.push('召唤机制尚未进入官方包规范');
 if(blocks.length)return {status:'blocked',blockers:blocks,notices,package:null,sourceDigest:digest(archive)};
 const engine=await settlement(),snap=engine.snapshot(c),compiled=Skills.compile(c,snap),elemental=Elements.archive(c,snap,engine);
 for(const k of keys)if(!finite(snap.base[k])||!Number.isSafeInteger(Number(snap.base[k])))blocks.push('结算值无法无损映射为整数 '+k);
 for(const k of compiled.skills)if(!k.enabled)blocks.push(k.slot+'：'+k.issues.join('；'));
 if(compiled.synergy.pending.length||compiled.synergy.talents.length||compiled.synergy.weapon.rules.length||compiled.synergy.weapon.inherentBonus)blocks.push('存在动态天赋、武器或未确认效果');
 let advanced;try{advanced=advancedFromSettlement(c,snap,engine,elemental.element)}catch(e){blocks.push(e.message)}
 // Detect any divergence from the runtime normalization, rather than publishing clamped values.
 if(advanced){for(const k of ['critRate','critDamage'])if(advanced[k]!==elemental[k])blocks.push('APB advanced mismatch '+k);for(const [e,v] of Object.entries(advanced.elements))for(const [k,n] of Object.entries(v))if(n!==elemental.elements[e][k])blocks.push('APB elemental mismatch '+e+'/'+k);for(const k of ['energyEfficiency','healingBonus'])if(advanced[k]!==compiled.synergy[k])blocks.push('APB synergy mismatch '+k)}
 if(blocks.length)return {status:'blocked',blockers:blocks,notices,package:null,sourceDigest:digest(archive)};
 const draft={schemaVersion:1,characterId:meta.characterId,revision:meta.revision,displayName:plain(c.name),element:elemental.element,role:c.role,profile:{race:plain(c.race),description:meta.publicDescription},battleConfig:{engine:ENGINE,advanced,base:Object.fromEntries(keys.map(k=>[k,Number(snap.base[k])])),regen:compiled.regen,skills:compiled.skills.map(({slot,name,cost,cooldown,minAction,effects})=>({slot,name,cost,cooldown,minAction,effects:structuredClone(effects)}))},assets:structuredClone(meta.assets)};
 try{validatePackage(draft)}catch(e){return {status:'blocked',blockers:[e.message],notices,package:null,sourceDigest:digest(archive)}}
 notices.push('候选包已映射实际结算后的暴击、治疗、回魔及十元素属性；仍须完成正式发行服务。');
 notices.push('成长、技能等级、四天赋、武器、契约物与魔装需后续独立官方配置；不将玩家私有字段或 Base64 图片复制到公开资料。');
 return {status:'review_only',blockers:['官方动态能力与成长规范尚未接入','签名资源激活及可信发行服务尚未接入'],notices,sourceDigest:digest(archive),packageDigest:digest(draft),package:draft,review:{settledBase:draft.battleConfig.base,advanced:structuredClone(snap.advanced),elemental,skillSources:compiled.skills.map(k=>({slot:k.slot,source:k.source}))}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{if(process.argv.length!==5)throw Error('Usage: node archive-review.mjs archive.json metadata.json repository-root');const [archive,meta]=await Promise.all(process.argv.slice(2,4).map(async p=>JSON.parse(await readFile(p,'utf8'))));const report=await reviewArchive(archive,meta);if(report.package){await verifyAssets(report.package,process.argv[4]);report.assetsVerified=true}console.log(JSON.stringify(report,null,2));if(report.status==='blocked')process.exitCode=2}
 catch(e){console.error(e.message);process.exitCode=1}
}
