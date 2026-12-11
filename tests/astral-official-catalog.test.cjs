const test=require('node:test');
const assert=require('node:assert/strict');
const {readRows,verifiedPortrait}=require('../astral-official-catalog.js');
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
