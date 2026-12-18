#!/usr/bin/env node
// Public, read-only live acceptance. Never takes release keys, account tokens or DB passwords.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {canonicalBytes,readApprovedResourcePackage} from './official-resource-authority.mjs';
import {pathToFileURL} from 'node:url';
const require=createRequire(import.meta.url);
const account=require('../../astral-account-client.js');
const {readRows,assetLocation,verifiedPortrait}=require('../../astral-official-catalog.js');
const clients=['https://appassets.androidplatform.net','https://caomei3323886539-dev.github.io'];
const route='/functions/v1/astral-account/v1/world-catalog';
const check=(ok,reason)=>{if(!ok)throw Error(reason)};
async function verifyPublicFelicia(row){
 const raw=await readFile(new URL('../../official-characters/CHR-900002/r1/package.json',import.meta.url));
 const approved=readApprovedResourcePackage(raw), b=approved.battleConfig;
 const projected={engine:b.engine,candidateSha256:b.candidateSha256,engineSha256:b.engineSha256,
  skills:b.skills,talentDisplay:b.talentDisplay,progression:b.progression};
 const same=(a,b)=>canonicalBytes(a).equals(canonicalBytes(b));
 const sorted=a=>Array.isArray(a)?[...a].sort((x,y)=>x.kind.localeCompare(y.kind)):null;
 check(row.schema_version===approved.schemaVersion&&row.display_name===approved.displayName&&row.element===approved.element&&row.role===approved.role,'Unexpected Felicia public identity');
 check(same(row.profile,approved.profile),'Unexpected Felicia public profile fields');
 check(same(row.battle_config,projected),'Unapproved Felicia public battle fields');
 check(same(sorted(row.asset_manifest),sorted(approved.assets)),'Unapproved Felicia public assets');
}
export async function acceptCatalog({fetcher=fetch,expected=null}={}){
 if(expected)check(/^CHR-[0-9]{6}$/.test(expected.id)&&Number.isSafeInteger(expected.revision)&&expected.revision>0,'Expected role must be a canonical ID and positive revision');
 const fetchChecked=async(origin,url,init,allow=true)=>{
  check(new URL(url).origin===account.projectUrl,'Unexpected account origin');
  check(init.method==='GET'&&!init.headers.Authorization,'Must use guest read only');
  const r=await fetcher(url,{...init,headers:{...init.headers,Origin:origin}});
  if(allow)check(r.headers.get('access-control-allow-origin')===origin,'Client origin not enabled');
  return r;
 };
 const snapshots=await Promise.all(clients.map(async origin=>{
  let result;
  const a=account.create({fetcher:async(u,i)=>{
   check(new URL(u).pathname===route,'Wrong catalog route');
   result=await fetchChecked(origin,u,i);return result;
  }});
  const data=await a.worldCatalog();
  check(result.status===200&&/no-store/i.test(result.headers.get('cache-control')||''),'Catalog must return 200 without persistent caching');
  for(const row of data){
   check(Object.keys(row).every(k=>['character_id','revision','schema_version','display_name','element','role','profile','battle_config','asset_manifest'].includes(k)),'Unexpected public row keys');
   if(row.character_id==='CHR-900002'&&row.revision===1){await verifyPublicFelicia(row);continue}
   check(Object.keys(row.profile??{}).every(k=>['race','description'].includes(k)),'Unexpected public profile fields');
   check(Object.keys(row.battle_config??{}).every(k=>k==='skills'),'Private battle fields present');
   check((row.battle_config?.skills??[]).every(s=>Object.keys(s??{}).every(k=>k==='name')),'Private skill fields present');
  }
  return readRows(data);
 }));
 check(JSON.stringify(snapshots[0])===JSON.stringify(snapshots[1]),'Web and Android public catalogs disagree');
 let legacy,collection,denied;
 let client=account.create({fetcher:async(u,i)=>{legacy=await fetchChecked(clients[0],u,i);return legacy}});
 await client.catalog();check(legacy.status===200,'Legacy catalog route no longer works');
 // Build these two reads from the configured guest client; no user token is sent.
 for(const [kind,origin] of [['collection',clients[0]],['denied','https://catalog-acceptance.invalid']]){
  client=account.create({fetcher:async(u,i)=>{
   const endpoint=kind==='collection'?u.replace(/world-catalog$/,'collection'):u;
   const response=await fetchChecked(origin,endpoint,i,false);
   if(kind==='collection')collection=response.status;else denied=response.status;
   return response;
  }});
  try{await client.worldCatalog()}catch{}
 }
 check(collection===401,'Anonymous private collection read was not rejected');
 check(denied===403,'Unexpected origin accepted');
 const out={publicConnectivity:'pass',privateCollection:'denied',unexpectedOrigin:'denied',legacyCatalog:'pass',publishedCount:snapshots[0].length,roleAcceptance:'not-requested'};
 if(expected){
  const role=snapshots[0].find(r=>r.id===expected.id&&r.revision===expected.revision);
  check(role,'Approved role/revision not present in the live catalog');
  for(const kind of ['avatar','portrait','battle-portrait']){
   check(role.assets[kind],'Missing published '+kind);
   await verifiedPortrait(role.assets[kind],{fetcher:(p,o)=>fetcher(assetLocation(p,{hostname:'appassets.androidplatform.net'}),o)});
  }
  out.roleAcceptance='catalog-and-assets-pass';out.characterId=role.id;out.revision=role.revision;
 }
 return out;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const args=process.argv.slice(2);
 if(args.length!==0&&args.length!==2){console.error('Use: world-catalog-acceptance.mjs [CHR-xxxxxx revision]');process.exitCode=2}
 else try{console.log(JSON.stringify(await acceptCatalog({expected:args.length?{id:args[0],revision:Number(args[1])}:null}),null,2))}
 catch(e){console.error('Public catalog acceptance failed:',e.code||e.message);process.exitCode=1}
}
