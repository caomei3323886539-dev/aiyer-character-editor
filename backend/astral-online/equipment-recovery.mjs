// AEL 0.8: recovery is a new revision, never a downgrade or direct issuance.
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {probePng} from './equipment-png-profile.mjs';
const require=createRequire(import.meta.url),P=require('../../astral-equipment-package.js');
const hash=b=>createHash('sha256').update(b).digest('hex');
export async function prepareRecovery({mode,historicalBytes,historicalHash,currentBytes,currentHash,revokedRevisions,reason}){
 if(mode!=='isolated'||typeof reason!=='string'||!reason.trim()||reason.length>500||!Array.isArray(revokedRevisions)||revokedRevisions.some(x=>!Number.isSafeInteger(x)||x<1))throw Error('Invalid recovery request');
 async function read(b,h){if(!Buffer.isBuffer(b)||b.length<1||b.length>P.MAX_BYTES||hash(b)!==h)throw Error('History hash mismatch');const q=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));return {q,r:await P.verify(q,{probe:probePng})}}
 const old=await read(historicalBytes,historicalHash),current=await read(currentBytes,currentHash);
 if(old.r.id!==current.r.id||old.r.type!==current.r.type||old.r.slot!==current.r.slot||old.r.revision>=current.r.revision||current.r.revision>=2147483647||revokedRevisions.includes(old.r.revision))throw Error('Recovery identity or history invalid');
 const design=structuredClone(old.q.design);design.revision=current.r.revision+1;
 const packageBytes=Buffer.from(JSON.stringify(await P.create(design,probePng)));
 return {status:'recovery_draft_only',productionMutation:false,equipmentId:design.id,restoredFromRevision:old.r.revision,expectedRevision:current.r.revision,revision:design.revision,historicalHash,currentHash,packageSha256:hash(packageBytes),reason:reason.trim(),packageBytes};
}
