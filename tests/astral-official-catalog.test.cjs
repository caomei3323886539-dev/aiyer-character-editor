const test=require('node:test');
const assert=require('node:assert/strict');
const {readRows,filterRows,assetLocation,verifiedPortrait}=require('../astral-official-catalog.js');
const {createHash}=require('node:crypto');
const fs=require('node:fs');
const make=()=>({character_id:'CHR-900001',revision:1,schema_version:1,display_name:'测试角色',element:'空数',role:'输出',profile:{race:'天翼族',description:'简介',private:'不要读取'},battle_config:{skills:['甲','乙','丙','丁'].map(name=>({name}))},asset_manifest:[]});
test('public catalog reads display fields without private, combat or inventory projection',()=>{
 const rows=readRows([make()]);assert.deepEqual(rows[0].skills.map(s=>s.name),['甲','乙','丙','丁']);
 for(const forbidden of ['private','profile','battle_config','ownership'])assert.ok(!Object.hasOwn(rows[0],forbidden));
 assert.deepEqual(readRows([]),[]);
 assert.throws(()=>readRows([make(),make()]));
 assert.throws(()=>readRows([{...make(),schema_version:2}]));
 assert.throws(()=>readRows([{...make(),element:'unknown'}]));
});
test('official image requires canonical path, size, digest and PNG',async()=>{
 const row=make(),bytes=fs.readFileSync(require.resolve('../assets/character/hunt/void-orbit.png'));
 const a={kind:'portrait',path:'assets/character/official/CHR-900001/r1/portrait.png',sha256:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length};
 const fetcher=async()=>new Response(bytes);
 const portrait=readRows([{...row,asset_manifest:[a]}])[0].assets.portrait;
 assert.equal((await verifiedPortrait(portrait,{fetcher})).size,bytes.length);
 await assert.rejects(verifiedPortrait({...portrait,sha256:'0'.repeat(64)},{fetcher}),/校验失败/);
 await assert.rejects(verifiedPortrait({...portrait,bytes:bytes.length+1},{fetcher}),/大小不一致/);
 for(const path of ['https://example.org/portrait.png','../portrait.png',a.path.replace('/r1/','/r2/')])assert.throws(()=>readRows([{...row,asset_manifest:[{...a,path}]}]),/清单无效/);
});

test('world catalog name search and filters do not use ownership or archive data',()=>{
 const rows=readRows([make(),{...make(),character_id:'CHR-900002',display_name:'另一个角色',element:'风',role:'治疗'}]);
 assert.deepEqual(filterRows(rows,{query:' ＣＨＲ－９００００１ '}).map(x=>x.id),['CHR-900001']);
 assert.deepEqual(filterRows(rows,{element:'风',role:'治疗',query:'另一个'}).map(x=>x.id),['CHR-900002']);
 assert.deepEqual(filterRows(rows,{element:'风',role:'输出'}),[]);
});
test('new version assets can load from the pinned Android release origin',()=>{
 const p='assets/character/official/CHR-900001/r2/portrait.png';
 assert.equal(assetLocation(p,{hostname:'appassets.androidplatform.net'}),'https://caomei3323886539-dev.github.io/aiyer-character-editor/'+p);
 assert.equal(assetLocation(p,{hostname:'127.0.0.1'}),p);
 assert.throws(()=>assetLocation('https://example.org/a.png',{hostname:'appassets.androidplatform.net'}));
});
test('world API never uses the authenticated account token or the legacy route',async()=>{
 const {create}=require('../astral-account-client.js');let called=0;
 const api=create({fetcher:async(url,req)=>{
  called++;assert.match(url,/\/functions\/v1\/astral-account\/v1\/world-catalog$/);
  assert.equal(req.headers.Authorization,undefined);assert.equal(req.method,'GET');
  return new Response(JSON.stringify({schema:1,characters:[make()]}));
 }});
 assert.deepEqual(await api.worldCatalog(),[make()]);assert.equal(called,1);
});
test('ownership distinguishes authenticated collection, guest and unknown, without inferring from profiles',()=>{
 const {ownership}=require('../astral-official-catalog.js');
 const row={character_id:'CHR-900001',level:35};
 assert.equal(ownership({state:'ready',rows:[row]}).levels.get(row.character_id),35);
 assert.equal(ownership({state:'ready',rows:[]}).state,'ready');
 assert.equal(ownership({state:'guest',rows:[row]}).levels.size,0);
 assert.equal(ownership({state:'unavailable'}).state,'unavailable');
 assert.equal(ownership({state:'ready',rows:[row,{...row}]}).state,'unavailable');
 assert.equal(ownership({state:'ready',rows:[{...row,level:91}]}).state,'unavailable');
});
