import { createHash } from 'node:crypto';
import { readFile, realpath, stat } from 'node:fs/promises';
import vm from 'node:vm';
import {join,resolve,sep} from 'node:path';
import {checkPng} from '../png-profile.mjs';
const hash=x=>createHash('sha256').update(x).digest('hex');
export const rootPins=Object.freeze({
 candidate:'6fa086aec2556c9bd5ed15394bc10e7a72f4586fba2d83f811da54d281aed775',
 engine:'024678bf0a54f5dcf4b9e630276e34a62fab6c249c504f82a5bc17c77b898b09',
 avatar:'a264af852a5507a1570db3abf1fb809768a4457fc0e47a92c9ab55a2b5d62455',
 portrait:'9180c972208e7878bfeeb55697ae14680fd0948ad21a088872eb66452b19e591',
 'battle-portrait':'6871203b44acd6bd06d599d1c2d19b87f8bb29e3a4ae807e021cc8de5fa93cfa'
});
const insist=(v,m)=>{if(!v)throw Error(m)};
export async function sealedFelicia(root){
 const dir=await realpath(root),raw=await readFile(join(dir,'candidate.json'));
 insist(hash(raw)===rootPins.candidate,'Candidate is not the handset-tested revision');
 const pkg=JSON.parse(raw),p=pkg.profile;
 insist(pkg.format==='ACD-extension-candidate/1'&&pkg.status==='unsigned'&&pkg.productionReady===false&&pkg.engineSha256===rootPins.engine,'Unexpected candidate format');
 insist(p.id==='CHR-900002'&&p.rev===1&&p.name==='菲莉娅'&&p.element==='暗'&&p.role==='辅助'&&pkg.rarity===5,'Invalid role identity');
 const runtime=await readFile(new URL('./runtime.source.js',import.meta.url));
 insist(hash(runtime)===rootPins.engine,'Soul engine does not match signed pilot');
 const ctx=vm.createContext(Object.create(null));
 new vm.Script(runtime.toString('utf8')).runInContext(ctx,{timeout:2000});
 const M=ctx.AstralMechanisms,R=ctx.AstralReplay,profile=M.compile(p),core=M.get(profile.mechanism);
 const seen=new Set(),assets=[];
 for(const a of pkg.assets){
  insist(Object.hasOwn(rootPins,a.kind)&&['portrait','battle-portrait','avatar'].includes(a.kind)&&!seen.has(a.kind)&&a.path==='assets/'+a.kind+'.png'&&rootPins[a.kind]===a.sha256,'Invalid asset manifest');
  seen.add(a.kind);
  const full=await realpath(resolve(dir,a.path));insist(full.startsWith(dir+sep),'Asset outside candidate');
  const st=await stat(full);insist(st.isFile()&&st.size>0&&st.size<=4*1024*1024,'Invalid asset bytes');
  const b=await readFile(full);insist(hash(b)===a.sha256,'Asset digest mismatch');
  const info=checkPng(b,a.kind);insist(info.width===a.width&&info.height===a.height,'Asset dimensions mismatch');
  assets.push({kind:a.kind,path:'assets/character/official/CHR-900002/r1/'+a.kind+'.png',sha256:a.sha256,bytes:b.length});
 }
 insist(seen.size===3,'Three assets required');
 function runtimeProfile({level,breakthrough,talents}) {
  insist(Number.isSafeInteger(level)&&level>=1&&level<=90&&Number.isSafeInteger(breakthrough)&&breakthrough>=0&&breakthrough<=8
   &&level<=10*(breakthrough+1)&&level>=Math.max(1,10*breakthrough),'Invalid growth state');
  insist(Array.isArray(talents)&&talents.length<=4&&new Set(talents).size===talents.length&&talents.every(k=>Number.isInteger(k)&&k>=1&&k<=4),'Invalid talent ownership');
  return {level,talents:talents.map(k=>k-1)};
 }
 const sheet=Array.from({length:90},(_,i)=>({
  level:i+1,base:Object.fromEntries(Object.keys(p.base).map(k=>[k,p.base[k]+i*p.inc[k]]))
 }));
 // This is release review material only. Do not submit it to the legacy APB-v4 publisher.
 const payload={
  character_id:p.id,revision:1,schema_version:1,display_name:p.name,element:p.element,role:p.role,
  profile:{race:p.race,description:p.desc,region:pkg.region,rarity:pkg.rarity},
  battle_config:{engine:'APB-extension/1',candidateSha256:rootPins.candidate,engineSha256:rootPins.engine,extension:p,
   skills:p.skills.map(({name,effect})=>({name,effect})),
   talentDisplay:p.talents.map(({name,effect})=>({name,effect})),
   progression:{levelCap:90,breakthroughEvery:10,base:p.base,increments:p.inc}},
  asset_manifest:assets
 };
 return {payload,profile,core,R,runtimeProfile,sheet};
}
