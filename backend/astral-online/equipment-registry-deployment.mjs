// Operator-only offline registry preparation and bounded deployed snapshot loader.
// Private signing keys are never accepted here. Sign canonical output offline.
import {open,realpath} from 'node:fs/promises';
import {join,sep} from 'node:path';
import {canonicalBytes} from './equipment-release-workbench.mjs';
import {inspectCandidate} from './equipment-official-review.mjs';
export async function prepareRegistry({sequence,issuedAt,expiresAt,packages,previousWithdrawals=[]}){
 if(!Number.isSafeInteger(sequence)||sequence<1||!Number.isSafeInteger(issuedAt)||!Number.isSafeInteger(expiresAt)||expiresAt<=issuedAt||expiresAt-issuedAt>86400000||!Array.isArray(packages)||!Array.isArray(previousWithdrawals)||packages.length+previousWithdrawals.length>1000)throw Error('Registry context invalid');
 const entries=[],seen=new Set();const add=e=>{const id=e.identity.equipmentId+':'+e.identity.revision;if(seen.has(id))throw Error('Duplicate or withdrawn equipment revision');seen.add(id);entries.push(e)};
 for(const e of previousWithdrawals){if(e?.status!=='withdrawn'||!e.identity||!/^[A-Za-z0-9_-]{1,80}$/.test(e.identity.equipmentId)||!Number.isSafeInteger(e.identity.revision)||e.identity.revision<1||!/^[a-f0-9]{40}$/.test(e.sourceCommit)||!Array.isArray(e.assets))throw Error('Invalid withdrawal history');add(e)}
 for(const p of packages){if(!/^[a-f0-9]{40}$/.test(p.sourceCommit)||!['active','withdrawn'].includes(p.status))throw Error('Registry package context');const v=await inspectCandidate(p.packageBytes);if(p.status==='active'&&v.blockers.length)throw Error('Candidate blocked: '+v.blockers.join(','));add({identity:v.identity,sourceCommit:p.sourceCommit,assets:v.assets,status:p.status})}
 entries.sort((a,b)=>a.identity.equipmentId<b.identity.equipmentId?-1:a.identity.equipmentId>b.identity.equipmentId?1:a.identity.revision-b.identity.revision);
 return canonicalBytes({policy:'astral-equipment-resource-registry-v1',sequence,issuedAt,expiresAt,entries});
}
export function makeLocalRegistrySource({directory}){
 if(typeof directory!=='string'||!directory.startsWith('/'))throw Error('Operator registry directory required');
 return async()=>{const root=await realpath(directory);const read=async(name,max)=>{const p=await realpath(join(root,name));if(!p.startsWith(root+sep))throw Error('Registry path escape');const fd=await open(p,'r');try{const s=await fd.stat();if(!s.isFile()||s.size<1||s.size>max)throw Error('Registry file size');const b=Buffer.alloc(s.size+1),r=await fd.read(b,0,b.length,0);if(r.bytesRead!==s.size)throw Error('Registry file changed');return b.subarray(0,s.size)}finally{await fd.close()}};return {bytes:await read('registry.json',2_000_000),signature:await read('registry.sig',1024)}};
}
