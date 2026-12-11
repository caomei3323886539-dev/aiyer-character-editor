// Build an unsigned isolated catalog from explicit test packages, never publish or sign with production keys.
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {probePng} from './equipment-png-profile.mjs';
const require=createRequire(import.meta.url),P=require('../../astral-equipment-package.js'),U=require('../../astral-equipment-update.js');
const hash=b=>createHash('sha256').update(b).digest('hex');
export async function prepareIsolatedCatalog({mode,sequence,issuedAt,expiresAt,packages}){
 if(mode!=='isolated'||!Number.isSafeInteger(sequence)||sequence<1||sequence>2147483647||!Number.isSafeInteger(issuedAt)||issuedAt<1||!Number.isSafeInteger(expiresAt)||expiresAt<=issuedAt||expiresAt-issuedAt>7*86400000||!Array.isArray(packages)||packages.length>U.MAX_ENTRIES)throw Error('Invalid isolated catalog input');
 const entries=[],files=new Map(),ids=new Set();for(const input of packages){if(!Buffer.isBuffer(input)||input.length<1||input.length>P.MAX_BYTES)throw Error('Package size');const b=Buffer.from(input),pkg=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b)),r=await P.verify(pkg,{probe:probePng});if(ids.has(r.id))throw Error('Duplicate equipment ID');ids.add(r.id);const sha256=hash(b);entries.push({id:r.id,type:r.type,slot:r.slot,name:r.name,revision:r.revision,minAndroidBuild:pkg.manifest.minAndroidBuild,bytes:b.length,sha256,designSha256:pkg.manifest.designSha256});files.set('packages/'+sha256+'.ael.json',b)}
 entries.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);const catalog={policy:U.POLICY,schema:1,sequence,issuedAt,expiresAt,entries},signingBytes=Buffer.from(U.canonical(catalog));if(signingBytes.length>U.MAX_INDEX)throw Error('Catalog size');return {catalog,signingBytes,files,productionMutation:false};
}
