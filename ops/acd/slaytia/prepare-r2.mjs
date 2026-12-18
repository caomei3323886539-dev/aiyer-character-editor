// Offline packaging only; no credentials, network, production writes or signatures.
import { readFile, mkdir, writeFile, copyFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import catalog from '../../../astral-official-catalog.js';
import { validatePackage, verifyAssets } from '../../../backend/astral-online/publisher.mjs';

const id = 'CHR-900001';
const pkgPath = rev => 'official-characters/' + id + '/r' + rev + '/package.json';

export async function prepareSlaytiaR2(originalRoot, newRoot) {
  originalRoot=resolve(originalRoot);
  newRoot=resolve(newRoot);
  const source=JSON.parse(await readFile(resolve(originalRoot,pkgPath(1)),'utf8'));
  const verified=await verifyAssets(source,originalRoot);
  const view=catalog.readRows([verified])[0];
  if(source.characterId!==id || source.revision!==1 || !catalog.validateSlaytiaRelease(view) ||
      !Object.entries(catalog.slaytiaR2Art).every(([kind,digest])=>view.assets[kind]?.sha256===digest))
    throw Error('R1 must match all three currently published Slaytia artwork digests');
  const out=structuredClone(source);
  out.revision=2;
  const bc=out.battleConfig;
  const revise=source=>source.skills.map((skill,i)=>{
    const k=catalog.slaytiaR2Skills[i];
    // The package carries the basic static projection. Conditional effects are
    // supplied by the revision-pinned APB runtime, not executable payload text.
    const effects=[{type:'damage',stat:'attack',percent:k.percent,element:'空数'}];
    if(i===0)effects.push({type:'manaGain',stat:'mp',percent:5*100/bc.advanced.energyEfficiency,target:'self'});
    return {...skill,cost:Math.round(source.base.mp*k.costPct/100),cooldown:Math.max(0,k.cooldown-1),effects};
  });
  const loadouts=[bc,bc.dynamic?.weapon?.loadout,...bc.growth.levels.flatMap(r=>[r.bare,r.weapon])];
  for (const loadout of loadouts.filter(Boolean))loadout.skills=revise(loadout);
  out.assets=out.assets.map(a=>({...a,path:a.path.replace('/r1/','/r2/')}));
  validatePackage(out);
  await mkdir(newRoot,{recursive:false});
  for (let i=0;i<out.assets.length;i++){
    const src=resolve(originalRoot,source.assets[i].path),dst=resolve(newRoot,out.assets[i].path);
    await mkdir(dirname(dst),{recursive:true});
    await copyFile(src,dst,constants.COPYFILE_EXCL);
  }
  await verifyAssets(out,newRoot);
  const path=resolve(newRoot,pkgPath(2));
  await mkdir(dirname(path),{recursive:true});
  await writeFile(path,JSON.stringify(out,null,2)+'\n',{flag:'wx'});
  return out;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    if(process.argv.length!==4)throw Error('Usage: node ops/acd/slaytia/prepare-r2.mjs <R1 verified root> <new output directory>');
    const pkg=await prepareSlaytiaR2(process.argv[2],process.argv[3]);
    console.log(JSON.stringify({characterId:pkg.characterId,revision:pkg.revision,signed:false,assets:pkg.assets}));
  }catch(e){console.error(e.message);process.exitCode=1;}
}
