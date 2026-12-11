// Alpha 3A: strict, offline official package gate. No writes or network.
import { createHash } from 'node:crypto';
import { readFile, realpath, stat } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import {checkPng} from './png-profile.mjs';
import {ENGINE,validateAdvanced,battleInputs} from './advanced-profile.mjs';
import {DYNAMIC_ENGINE,validateDynamic} from './dynamic-profile.mjs';
import {GROWTH_ENGINE,validateGrowth,minimumBreakthrough} from './growth-profile.mjs';
const require=createRequire(import.meta.url), APB=require('../../astral-portrait-combat.js');
const elements=['火','水','风','雷','冰','草','地','光','暗','空数'], roles=['输出','坦克','辅助','治疗','召唤'], slots=['普通攻击','主力技能','衍生技能','绝招'];
const core=['hp','mp','attack','defense','speed'], effects=['damage','heal','shield','manaGain','hpCost','buff'];
const fail=(p)=>{throw Error('Invalid official package: '+p)};
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
function exact(x,keys,path){if(!obj(x)||Object.keys(x).some(k=>!keys.includes(k))||keys.some(k=>!Object.hasOwn(x,k)))fail(path)}
const num=(x,lo,hi,int=false)=>typeof x==='number'&&Number.isFinite(x)&&x>=lo&&x<=hi&&(!int||Number.isSafeInteger(x));
const txt=(x,max)=>typeof x==='string'&&x.trim().length>0&&[...x].length<=max&&!/[\u0000-\u001f\u007f<>]/.test(x);
function effect(e,p){
 if(!obj(e)||!effects.includes(e.type))fail(p+'.type');
 const k=e.type, target=Object.hasOwn(e,'target'), el=Object.hasOwn(e,'element');
 if(target&&(!['heal','shield','manaGain','buff'].includes(k)||!['self','allAllies','lowestAlly'].includes(e.target)))fail(p+'.target');
 if(el&&(k!=='damage'||!['innate',...elements].includes(e.element)))fail(p+'.element');
 const optional=[...(target?['target']:[]),...(el?['element']:[])];
 if(k==='buff'){exact(e,['type','stat','percent','duration',...optional],p);if(!['attack','defense'].includes(e.stat)||!num(e.percent,0.01,1000)||!num(e.duration,1,120,true))fail(p+'.buff');return}
 if(Object.hasOwn(e,'value')){exact(e,['type','value',...optional],p);if(!num(e.value,0.01,1e12))fail(p+'.value')}
 else{exact(e,['type','stat','percent',...optional],p);if(!core.includes(e.stat)||!num(e.percent,0.01,100000))fail(p+'.formula')}
}
function validateCombat(b,fractional=false){
 exact(b.base,core,'base');for(const k of core)if(!num(b.base[k],['hp','attack','speed'].includes(k)?1:0,1e9,k==='speed'||!fractional))fail('base.'+k);
 if(!num(b.regen,0,b.base.mp)||!Array.isArray(b.skills)||b.skills.length!==4)fail('skills/regen');
 for(const [i,k] of b.skills.entries()){
  const p='skills['+i+']';exact(k,['slot','name','cost','cooldown','minAction','effects'],p);
  if(k.slot!==slots[i]||!txt(k.name,100)||!num(k.cost,0,b.base.mp,!fractional)||!num(k.cooldown,0,120,true)||!num(k.minAction,1,120,true)||!Array.isArray(k.effects)||!k.effects.length||k.effects.length>5)fail(p);
  const seen=new Set();for(const e of k.effects){effect(e,p);const key=e.type==='buff'?'buff:'+e.stat:e.type;if(seen.has(key))fail(p+'.duplicate');seen.add(key)}
 }
 const normal=b.skills[0];if(normal.cost!==0||normal.cooldown!==0||normal.minAction!==1||!normal.effects.some(e=>e.type==='damage')||normal.effects.some(e=>e.type==='hpCost'))fail('normal attack must remain executable');
}
export function validatePackage(x){
 exact(x,['schemaVersion','characterId','revision','displayName','element','role','profile','battleConfig','assets'],'root');
 if(x.schemaVersion!==1||typeof x.characterId!=='string'||!/^CHR-[0-9]{6}$/.test(x.characterId)||!num(x.revision,1,2147483647,true)||!txt(x.displayName,100)||!elements.includes(x.element)||!roles.includes(x.role))fail('identity');
 exact(x.profile,['race','description'],'profile');if(!txt(x.profile.race,60)||!txt(x.profile.description,4000))fail('profile text');
 const b=x.battleConfig,v4=b?.engine===GROWTH_ENGINE,v3=b?.engine===DYNAMIC_ENGINE||v4,v2=b?.engine===ENGINE;exact(b,['engine','base','regen','skills',...(v2||v3?['advanced']:[]),...(v3?['dynamic']:[]),...(v4?['growth']:[])],'battleConfig');if(!v2&&!v3&&b.engine!=='APB-1.0-RC1-static-v1')fail('engine compatibility');if(v2||v3)validateAdvanced(b.advanced);if(v3)validateDynamic(b.dynamic,elements,l=>{exact(l,['base','advanced','regen','skills'],'weapon loadout');validateAdvanced(l.advanced);validateCombat(l,v4)});
 validateCombat(b,v4);if(v4)validateGrowth(b,row=>validateCombat(row,true));
 const required=['portrait','battle-portrait','avatar'];
 if(!Array.isArray(x.assets)||x.assets.length<3||x.assets.length>3)fail('assets');
 const kinds=new Set();for(const a of x.assets){
  exact(a,['kind','path','sha256','bytes'],'asset');if(!required.includes(a.kind)||kinds.has(a.kind)||a.path!=='assets/character/official/'+x.characterId+'/r'+x.revision+'/'+a.kind+'.png'||typeof a.sha256!=='string'||!(/^[a-f0-9]{64}$/).test(a.sha256)||!num(a.bytes,57,20*1024*1024,true))fail('asset path/digest');kinds.add(a.kind)
 }
 return {character_id:x.characterId,revision:x.revision,schema_version:1,display_name:x.displayName,element:x.element,role:x.role,profile:structuredClone(x.profile),battle_config:structuredClone(b),asset_manifest:structuredClone(x.assets)};
}
export async function verifyAssets(x,repoRoot){
 const out=validatePackage(x),root=await realpath(repoRoot);
 for(const a of out.asset_manifest){
  const full=await realpath(resolve(root,a.path));if(!full.startsWith(root+sep))fail('asset outside repository');
  const info=await stat(full);if(!info.isFile()||info.size!==a.bytes)fail('asset bytes '+a.kind);
  const bytes=await readFile(full);if(createHash('sha256').update(bytes).digest('hex')!==a.sha256)fail('asset digest '+a.kind);
  checkPng(bytes,a.kind);
 }
 // Probe actual APB API with static skill descriptors, not executable text.
 const b=out.battle_config,input=[ENGINE,DYNAMIC_ENGINE,GROWTH_ENGINE].includes(b.engine)?battleInputs(b,out.element):{base:b.base,config:{regen:b.regen,skills:b.skills.map(k=>({...k,enabled:true,issues:[]}))},elemental:{element:out.element}};
 const enemy={hp:1000000,mp:100,attack:1,defense:100,speed:1};
 const inputs=[input];if([DYNAMIC_ENGINE,GROWTH_ENGINE].includes(b.engine)&&b.dynamic.weapon)inputs.push(battleInputs(b,out.element,{equipWeapon:true}));
 if(b.engine===GROWTH_ENGINE)for(let level=2;level<=90;level++){const breakthrough=minimumBreakthrough(level);inputs.push(battleInputs(b,out.element,{level,breakthrough}));if(b.dynamic.weapon)inputs.push(battleInputs(b,out.element,{level,breakthrough,equipWeapon:true}))}
 for(const input of inputs)for(let i=0;i<4;i++){const st=APB.create(input.base,enemy,input.config,{ally:input.elemental,seed:1});st.ally.actions=input.config.skills[i].minAction-1;st.ally.next=0;if(!APB.available(st,i))fail('APB skill '+i);const next=APB.step(st,i);if(!Number.isFinite(next.ally.hp)||!Number.isFinite(next.ally.mp)||!Number.isFinite(next.enemy.hp))fail('APB settlement '+i)}
 return out;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{if(process.argv.length!==4)throw Error('Usage: node publisher.mjs package.json repository-root');const x=JSON.parse(await readFile(process.argv[2],'utf8'));const out=await verifyAssets(x,process.argv[3]);console.log(JSON.stringify(out,null,2))}
 catch(e){console.error(e.message);process.exitCode=1}
}
