// Offline operator tool. Do not use a production key in CI or upload it to Git.
import {readFile,mkdir,rm,writeFile,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {signBattleCandidate} from './equipment-official-review.mjs';

async function readBounded(path,max){
 const info=await stat(path);
 if(!info.isFile()||info.size<1||info.size>max)throw Error('Invalid input file size');
 const bytes=await readFile(path);
 if(bytes.length<1||bytes.length>max)throw Error('Invalid input file size');
 return bytes;
}
async function main(){
 const [packagePath,sourceCommit,keyPath,output,tablePath,...extra]=process.argv.slice(2);
 if(!packagePath||!/^[a-f0-9]{40}$/.test(sourceCommit??'')||!keyPath||!output||extra.length)throw Error('Usage: node equipment-battle-review-cli.mjs PACKAGE SOURCE_COMMIT PRIVATE_PEM NEW_OUTPUT_DIR [REVIEWED_SKILL_TABLES_JSON]');
 const reviewedSkillMultipliers=tablePath?JSON.parse(await readBounded(tablePath,65536)):null;
 const now=Date.now();
 const result=await signBattleCandidate({packageBytes:await readBounded(packagePath,2097152),sourceCommit,issuedAt:now,expiresAt:now+3600000,reviewedSkillMultipliers,privateKey:await readBounded(keyPath,32768),now});
 await mkdir(output,{mode:0o700});
 try{
  for(const [name,bytes] of [['battle-review.json',result.bytes],['battle-review.sig',result.signature],['battle-probes.json',JSON.stringify(result.audit,null,2)+'\n']])await writeFile(join(output,name),bytes,{flag:'wx',mode:0o600});
 }catch(e){await rm(output,{recursive:true,force:true});throw e}
 console.log(JSON.stringify({status:'locked_candidate_evidence',probeCount:result.audit.probes.length,issuanceEnabled:false}));
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
