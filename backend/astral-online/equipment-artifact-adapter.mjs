// Immutable source artifacts and explicitly approved evidence, not a production publisher.
import {execFile} from 'node:child_process';import {promisify} from 'node:util';import {createHash} from 'node:crypto';import {realpath,readFile,stat} from 'node:fs/promises';import {join,sep} from 'node:path';import {createRequire} from 'node:module';import {probePng} from './equipment-png-profile.mjs';
const exec=promisify(execFile),require=createRequire(import.meta.url),P=require('../../astral-equipment-package.js'),E=require('../../astral-equipment-studio.js'),hash=b=>createHash('sha256').update(b).digest('hex'),sha=/^[a-f0-9]{64}$/;
export function makeEquipmentArtifacts({gitDir,approvalRoot}){
 async function load(a,{official=false}={}){if(!/^[A-Za-z0-9_-]{1,80}$/.test(a.equipmentId)||!['weapon','contract','gear'].includes(a.type)||!Number.isSafeInteger(a.expectedRevision)||a.expectedRevision<0||a.expectedRevision>=2147483647||!/^[a-f0-9]{40}$/.test(a.sourceCommit)||!/^[A-Za-z0-9_-]{8,100}$/.test(a.approvalId))throw Error('Invalid artifact context');
 const gitRoot=await realpath(gitDir),root=await realpath(approvalRoot),git=async(args,max)=> (await exec('git',['--git-dir='+gitRoot,...args],{encoding:'buffer',maxBuffer:max,timeout:10000,env:{PATH:process.env.PATH,GIT_NO_REPLACE_OBJECTS:'1',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0'}})).stdout;
 const path='official-equipment/'+a.type+'/'+a.equipmentId+'/r'+(a.expectedRevision+1)+'/package.ael.json';
 if((await git(['cat-file','-t',a.sourceCommit],64)).toString().trim()!=='commit')throw Error('Source is not a commit');
 const tree=(await git(['ls-tree',a.sourceCommit,'--',path],4096)).toString().trim();if(!/^100644 blob [a-f0-9]{40}\t/.test(tree)||tree.split('\t')[1]!==path)throw Error('Invalid immutable package blob');
 const packageBytes=await git(['cat-file','blob',a.sourceCommit+':'+path],2097152);if(hash(packageBytes)!==a.packageSha256)throw Error('Source digest mismatch');
 const folder=await realpath(join(root,a.approvalId));if(!folder.startsWith(root+sep))throw Error('Approval path escape');
 const read=async(name,max)=>{const p=await realpath(join(folder,name));if(!p.startsWith(folder+sep))throw Error('Artifact path escape');const s=await stat(p);if(!s.isFile()||s.size<1||s.size>max)throw Error('Artifact size');const b=await readFile(p);if(b.length>max)throw Error('Artifact size');return b};
 return {packageBytes,envelopeBytes:await read('envelope.json',16384),authoritySignature:await read('envelope.sig',1024),resourceBytes:await read('resource-review.json',65536),battleBytes:await read('battle-review.json',65536),...(official?{resourceSignature:await read('resource-review.sig',1024),battleSignature:await read('battle-review.sig',1024)}:{})};
 }
 async function verifyReviews({approval:a,packageBytes}){const x=await load(a);if(!x.packageBytes.equals(packageBytes)||hash(x.resourceBytes)!==a.resourceReviewHash||hash(x.battleBytes)!==a.battleReviewHash)throw Error('Review digest mismatch');
 const pkg=JSON.parse(packageBytes.toString('utf8')),v=await P.verify(pkg,{probe:probePng});const resource=JSON.parse(x.resourceBytes),battle=JSON.parse(x.battleBytes);
 const common=r=>r.policy==='ael-isolated-review-v1'&&r.packageSha256===a.packageSha256&&r.sourceCommit===a.sourceCommit&&r.equipmentId===v.id&&r.revision===v.revision;
 if(!common(resource)||!common(battle)||resource.scope!=='isolated-png-and-package'||battle.scope!=='isolated-static-settlement'||resource.artPresent!==!!pkg.design.art||battle.previewSha256!==hash(Buffer.from(JSON.stringify(E.preview(pkg.design)))))throw Error('Review does not match verified design');
 return {resourceVerified:true,battleVerified:true,resourceHash:hash(x.resourceBytes),battleHash:hash(x.battleBytes),scope:'isolated-static-only'};
 }
 return Object.freeze({loadArtifact:load,verifyReviews});
}
