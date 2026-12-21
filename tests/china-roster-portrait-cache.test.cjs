const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {createHash}=require('node:crypto');
const catalog=require('../astral-official-catalog.js');
const Account=require('../astral-account-client.js');

const uid='00000000-0000-4000-8000-000000000001';
const other='00000000-0000-4000-8000-000000000002';
const r2Prefix='resource-updates/295/2/assets/character/official/CHR-900001/r2/';
const r2Path='assets/character/official/CHR-900001/r2/portrait.png';
const feliciaPath='assets/character/official/CHR-900002/r1/portrait.png';
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});

function memoryStorage(){
 const data=new Map();
 return {
  getItem:key=>data.has(key)?data.get(key):null,
  setItem:(key,value)=>{data.set(String(key),String(value))},
  removeItem:key=>{data.delete(String(key))},
  clear:()=>data.clear()
 };
}
function pngAsset(path,file){
 const bytes=fs.readFileSync(file);
 return {bytes,asset:{path,sha256:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length}};
}
function r2Row(){
 const files={
  avatar:fs.readFileSync(r2Prefix+'avatar.png'),
  portrait:fs.readFileSync(r2Prefix+'portrait.png'),
  'battle-portrait':fs.readFileSync(r2Prefix+'battle-portrait.png')
 };
 return {
  schema_version:1,character_id:'CHR-900001',revision:2,display_name:'斯蕾缇娅',element:'空数',role:'输出',
  profile:{race:'天翼族',rarity:5},
  battle_config:{skills:catalog.slaytiaSkills.map(skill=>({name:skill.name}))},
  asset_manifest:Object.entries(catalog.slaytiaR2Art).map(([kind,sha256])=>({kind,sha256,bytes:files[kind].length,path:'assets/character/official/CHR-900001/r2/'+kind+'.png'}))
 };
}

test('assetLocations prefers the local APK, then China-friendly mirrors, and never raw.githubusercontent.com',()=>{
 const android=catalog.assetLocations(r2Path,{hostname:'appassets.androidplatform.net'});
 assert.deepEqual(android,[
  r2Path,
  'https://fastly.jsdelivr.net/gh/caomei3323886539-dev/aiyer-character-editor@main/resource-updates/295/2/'+r2Path,
  'https://cdn.jsdelivr.net/gh/caomei3323886539-dev/aiyer-character-editor@main/resource-updates/295/2/'+r2Path,
  'https://caomei3323886539-dev.github.io/aiyer-character-editor/resource-updates/295/2/'+r2Path
 ]);
 const web=catalog.assetLocations(feliciaPath,{hostname:'127.0.0.1'});
 assert.deepEqual(web,[
  'https://fastly.jsdelivr.net/gh/caomei3323886539-dev/aiyer-character-editor@main/'+feliciaPath,
  'https://cdn.jsdelivr.net/gh/caomei3323886539-dev/aiyer-character-editor@main/'+feliciaPath,
  'https://caomei3323886539-dev.github.io/aiyer-character-editor/'+feliciaPath
 ]);
 assert.equal(android.some(url=>url.includes('raw.githubusercontent.com')),false);
 assert.equal(web.some(url=>url.includes('raw.githubusercontent.com')),false);
 assert.equal(catalog.assetLocation(r2Path,{hostname:'appassets.androidplatform.net'}),'https://caomei3323886539-dev.github.io/aiyer-character-editor/resource-updates/295/2/'+r2Path);
 assert.throws(()=>catalog.assetLocations('https://example.org/a.png',{hostname:'appassets.androidplatform.net'}));
});

test('portrait loading fails over across mirrors and still requires the catalog SHA-256',async()=>{
 const {bytes,asset}=pngAsset(r2Path,r2Prefix+'portrait.png');
 const wrong=Buffer.from(bytes);wrong[32]^=1;
 const calls=[];
 const original=globalThis.fetch;
 globalThis.fetch=async url=>{
  const href=String(url);calls.push(href);
  if(href===r2Path)return new Response('missing',{status:404});
  if(href.includes('fastly.jsdelivr.net'))return new Response('unavailable',{status:503});
  if(href.includes('cdn.jsdelivr.net'))return new Response(wrong);
  if(href.includes('github.io'))return new Response(bytes);
  throw Error('unexpected '+href);
 };
 try{
  const blob=await catalog.verifiedPortrait(asset,{location:{hostname:'appassets.androidplatform.net'},caches:null});
  assert.equal(blob.size,bytes.length);
  assert.deepEqual(calls,catalog.assetLocations(r2Path,{hostname:'appassets.androidplatform.net'}));
  await assert.rejects(catalog.verifiedPortrait({...asset,sha256:'0'.repeat(64)},{location:{hostname:'example.com'},caches:null}),/校验失败|未同步|大小不一致/);
 }finally{globalThis.fetch=original}
});

test('verified portraits persist in Cache API only after SHA-256 and length checks',async()=>{
 const {bytes,asset}=pngAsset(feliciaPath,'assets/character/official/CHR-900002/r1/portrait.png');
 const store=new Map();
 const caches={
  async open(){
   return {
    match:async key=>store.get(String(key.url||key))||null,
    put:async (key,response)=>{store.set(String(key.url||key),response)},
    delete:async key=>store.delete(String(key.url||key))
   };
  }
 };
 let fetches=0;
 const original=globalThis.fetch;
 globalThis.fetch=async()=>{fetches++;return new Response(bytes)};
 try{
  const first=await catalog.verifiedPortrait(asset,{location:{hostname:'example.com'},caches});
  assert.equal(first.size,bytes.length);assert.equal(fetches,1);assert.equal(store.size,1);
  const second=await catalog.verifiedPortrait(asset,{location:{hostname:'example.com'},caches});
  assert.equal(second.size,bytes.length);assert.equal(fetches,1);
  const poisoned=[...store.keys()][0];
  store.set(poisoned,new Response(Buffer.alloc(bytes.length,1)));
  const repaired=await catalog.verifiedPortrait(asset,{location:{hostname:'example.com'},caches});
  assert.equal(repaired.size,bytes.length);assert.equal(fetches,2);
 }finally{globalThis.fetch=original}
});

test('account client fails over across origins, sticks to the working host, and restores with a 12s timeout',async()=>{
 const origins=[],timeouts=[];
 const originalTimeout=AbortSignal.timeout.bind(AbortSignal);
 AbortSignal.timeout=ms=>{timeouts.push(ms);return originalTimeout(ms)};
 const proxy='https://china-proxy.example';
 const fetcher=async url=>{
  const parsed=new URL(url);origins.push(parsed.origin);
  if(parsed.origin===proxy)return json({error:'upstream'},503);
  if(parsed.pathname.endsWith('/token'))return json({access_token:'access',refresh_token:'refresh',expires_in:3600});
  if(parsed.pathname.endsWith('/account'))return json({account:{user_id:uid,uid:10000001,nickname:'QA',authority:'player',status:'active'}});
  if(parsed.pathname.endsWith('/world-catalog'))return json({schema:1,characters:[{id:'CHR-900001'}]});
  if(parsed.pathname.endsWith('/v1/catalog'))return json({characters:[]});
  if(parsed.pathname.endsWith('/logout'))return new Response(null,{status:204});
  throw Error(parsed.pathname);
 };
 const vault={saved:{uid,refresh:'fixture-refresh'},read:async function(){return this.saved},save:async function(v){this.saved=v},clear:async function(){this.saved=null}};
 try{
  const client=Account.create({fetcher,urlBases:[proxy],vault,buildCode:301,storage:memoryStorage()});
  assert.deepEqual(await client.worldCatalog(),[{id:'CHR-900001'}]);
  assert.deepEqual(origins,[proxy,'https://pzpqkcaqqkkglvbatosc.supabase.co']);
  origins.length=0;
  await client.catalog();
  assert.deepEqual(origins,['https://pzpqkcaqqkkglvbatosc.supabase.co']);
  timeouts.length=0;
  assert.equal((await client.restore()).outcome,'restored');
  assert.ok(timeouts.includes(12000));
  assert.equal(timeouts.includes(6000),false);
 }finally{AbortSignal.timeout=originalTimeout}
});

test('world catalog and owned roster snapshots survive network failure without leaking across accounts',async()=>{
 const storage=memoryStorage();
 const rows=[r2Row()];
 let online=true;
 const fetcher=async url=>{
  if(!online)throw Error('offline');
  const path=new URL(url).pathname;
  if(path.endsWith('/token'))return json({access_token:'access',refresh_token:'refresh',expires_in:3600});
  if(path.endsWith('/account'))return json({account:{user_id:uid,uid:10000001,nickname:'QA',authority:'player',status:'active'}});
  if(path.endsWith('/world-catalog'))return json({schema:1,characters:rows});
  if(path.endsWith('/logout'))return new Response(null,{status:204});
  throw Error(path);
 };
 const client=Account.create({fetcher,storage,buildCode:301});
 assert.equal((await client.worldCatalog())[0].character_id,'CHR-900001');
 online=false;
 const cached=Account.create({fetcher,storage,buildCode:301});
 assert.equal((await cached.worldCatalog())[0].revision,2);

 Account.saveOwnedRosterSnapshot(uid,{worldCatalog:rows,collection:[{character_id:'CHR-900001',level:7}],bond:{'CHR-900001':{user_id:uid,character_id:'CHR-900001',level:1,hp:0,attack:0}},growth:{'CHR-900001':{user_id:uid,characterId:'CHR-900001',level:7,talents:[]}},updatedAt:1},storage);
 Account.saveOwnedRosterSnapshot(other,{worldCatalog:rows,collection:[{character_id:'CHR-900002',level:2}],bond:{},growth:{},updatedAt:2},storage);
 assert.equal(Account.loadOwnedRosterSnapshot(uid,storage).collection[0].character_id,'CHR-900001');
 assert.equal(Account.loadOwnedRosterSnapshot(other,storage).collection[0].character_id,'CHR-900002');

 const previousStorage=globalThis.localStorage;
 const previousFetch=globalThis.fetch;
 globalThis.localStorage=storage;
 globalThis.fetch=async()=>{throw Error('offline')};
 const listeners=new Map();
 const context={
  window:null,location:{hostname:'appassets.androidplatform.net'},
  addEventListener:(name,fn)=>listeners.set(name,fn),
  FileReader:class{readAsDataURL(){this.result='data:image/png;base64,QQ==';this.onload?.()}},
  AstralOfficialCatalog:catalog,
  AstralAccountClient:Account,
  AstralAccountUI:{
   state:()=>({account:{user_id:uid}}),
   readCatalogOwnership:async()=>({state:'unavailable'}),
   bond:async()=>{throw Object.assign(Error('offline'),{status:0})},
   characterGrowth:async()=>{throw Error('offline')}
  },
  AstralBuildCode:301
 };
 context.window=context;
 try{
  vm.runInNewContext(fs.readFileSync(require.resolve('../android-player-roster.js'),'utf8'),context);
  const loaded=await context.AstralPlayerRoster.load();
  assert.equal(loaded.state,'ready');
  assert.equal(loaded.roster.length,1);
  assert.equal(loaded.roster[0].id,'CHR-900001');
  assert.equal(loaded.roster[0].level,7);
  context.AstralAccountUI.state=()=>({account:{user_id:other}});
  listeners.get('astral-account-change')?.();
  const leaked=await context.AstralPlayerRoster.load();
  assert.equal(leaked.roster.some(character=>character.id==='CHR-900001'),false);
 }finally{
  globalThis.localStorage=previousStorage;
  globalThis.fetch=previousFetch;
 }

 online=true;
 const signed=Account.create({fetcher,storage,buildCode:301});
 await signed.login('qa@example.invalid','password');
 Account.saveOwnedRosterSnapshot(uid,{worldCatalog:rows,collection:[{character_id:'CHR-900001',level:7}],bond:{},growth:{},updatedAt:3},storage);
 await signed.logout();
 assert.equal(Account.loadOwnedRosterSnapshot(uid,storage),null);
 assert.equal(Account.loadOwnedRosterSnapshot(other,storage).collection[0].character_id,'CHR-900002');
});

test('catalog page and player roster no longer pin APK art to CHR-900001/r1 or raw.githubusercontent.com',()=>{
 const page=fs.readFileSync(require.resolve('../astral-official-catalog-page.js'),'utf8');
 const roster=fs.readFileSync(require.resolve('../android-player-roster.js'),'utf8');
 const gradle=fs.readFileSync(require.resolve('../android/app/build.gradle.kts'),'utf8');
 assert.doesNotMatch(page,/raw\.githubusercontent\.com/);
 assert.doesNotMatch(page,/CHR-900001\/r1/);
 assert.doesNotMatch(roster,/CHR-900001'&&c\.revision===1/);
 const nativeDir=require('node:path').resolve(__dirname,'../android/app/src/main/java/com/aiyer/astralarchive');
 const alias=fs.readFileSync(nativeDir+'/OfficialArtAlias.kt','utf8');
 const activity=fs.readFileSync(nativeDir+'/MainActivity.kt','utf8');
 assert.match(alias,/const val R2 = "assets\/character\/official\/CHR-900001\/r2\/"/);
 assert.match(alias,/if \(name in names\) R1 \+ name else path/);
 assert.match(activity,/OfficialArtAlias\.packagedPath\(requested\)/);
 assert.match(gradle,/CHR-900001\/r1/);
 assert.match(fs.readFileSync(require.resolve('../astral-account-client.js'),'utf8'),/restoring\?12000:15000/);
});
