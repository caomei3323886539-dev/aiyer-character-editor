import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const get=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('approved limited banner art is separate from live currency and controllers',()=>{
 const page=get('astral-recruit.html'),runtime=get('astral-recruit.js');
 assert.match(page,/class="recruit-art" src="assets\/recruitment\/slaytia\.webp"/);
 assert.match(page,/recruit-currency.*<strong>—<\/strong>/);
 assert.equal((page.match(/class="recruit-pull[^"]*" disabled/g)||[]).length,2);
 assert.match(runtime,/querySelectorAll\('\.recruit-detail'\)/);
 const b=readFileSync(new URL('../assets/lobby-recruit-carousel/limited-slaytia.png',import.meta.url));
 assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.ok(b.readUInt32BE(16)/b.readUInt32BE(20)>1.7);
});
test('backpack does not turn capacity into a synthetic item',async()=>{
 const {runInNewContext}=await import('node:vm'),ctx={window:{}};
 runInNewContext(get('android-backpack.js'),ctx);
 assert.equal(ctx.window.AstralBackpack.inventory,undefined);
 assert.doesNotMatch(get('android-backpack.js'),/profile\?\.backpack|capacity|本地档案/);
 assert.match(get('android-backpack.css'),/\.abp-slot-empty::before\{[^}]*border:1px dashed/);
});
test('remaining four surfaces retain their data sources and have reference-specific controls',()=>{
 const catalog=get('astral-official-catalog.js'),weapons=get('android-weapon-roster.js'),contracts=get('android-contract-box.js'),css=get('astral-system-ui.css');
 assert.match(catalog,/loadOwned/);
 assert.match(catalog,/打开搜索.*search\.png/);
 assert.match(catalog,/打开元素筛选.*filter\.png/);
 assert.match(catalog,/该角色暂未公开战斗数值/);
 assert.match(catalog,/catalog-skill-emblem/);
 assert.doesNotMatch(weapons,/AstralEquipmentGallery|独立武器库/);
 assert.match(weapons,/固有能力','共鸣效果.*selectAbility/);
 assert.match(contracts,/const SIZE=30/);
 assert.match(contracts,/契约档案/);
 assert.match(contracts,/相遇记录/);
 assert.match(css,/\b53\.2fr\b.*46\.8fr/);
 assert.match(css,/\b58\.5fr\b.*41\.5fr/);
});
test('clearblue detail navigation and ownership labels are live and scoped',()=>{
 const catalog=get('astral-official-catalog.js'),css=get('astral-system-ui.css'),back=get('android-back-button.css'), recruit=get('astral-recruit.html');
 assert.match(catalog,/详情','detail'.*养成','rank'.*技能','skill'.*天赋','talent'.*魔装','gear'/);
 assert.match(catalog,/if\(!unowned\)e\('span','Lv\. '/);
 assert.match(catalog,/owned\.state==='unavailable'\?'持有状态待同步':'未持有'/);
 assert.match(css,/\.card-dim \.card-tag\{\s*inset:auto 4px 4px auto/);
 assert.match(css,/\.clearblue-detail-nav\{grid-area:2\/1\/3\/3/);
 assert.match(back,/back\.png/);
 assert.match(recruit,/招募尚未开放/);
 assert.doesNotMatch(recruit,/recruit-reference-ready|recruit-approved-art/);
});
test('Clearblue full-screen workspaces are independent of archive item count',()=>{
 const css=get('astral-system-ui.css'),weapons=get('android-weapon-roster.js'),contracts=get('android-contract-box.js'),catalog=get('astral-official-catalog.js');
 assert.match(css,/\.work :is\(\.abp-stage,\.awr-stage,\.acb-stage,\.acr-stage\)\{position:absolute;inset:0;width:100%;height:100%/);
 assert.ok(get('android-backpack.css').includes('grid-auto-rows:max(44px,calc((100% - 2.8dvh)/3))'));
 assert.match(weapons,/if\(shown\)paintDetails/);
 assert.match(weapons,/没有符合筛选的武器/);
 assert.match(contracts,/acb-empty-center/);
 assert.match(contracts,/const SIZE=30/);
 assert.match(catalog,/listState\('暂无已发布角色。'/);
});

test('all five systems use independent approved raster assets and no retired chrome',async()=>{
 const {existsSync}=await import('node:fs');
 const {createHash}=await import('node:crypto');
 const manifest=JSON.parse(get('assets/suntrack-systems/manifest.json'));
 assert.equal(manifest.files.length,15);
 assert.ok(manifest.retired.length>=30);
 for(const entry of manifest.files){
   const data=readFileSync(new URL('../assets/suntrack-systems/'+entry.name,import.meta.url));
   assert.equal(data.readUInt32BE(0),0x89504e47,entry.name);
   assert.equal(data.readUInt32BE(16),entry.width,entry.name);
   assert.equal(data.readUInt32BE(20),entry.height,entry.name);
   assert.equal(createHash('sha256').update(data).digest('hex'),entry.sha256,entry.name);
 }
 const sources=['android-landscape.html','android-backpack.css','android-character-roster.css','android-weapon-roster.css','android-contract-box.css','astral-system-ui.css','astral-recruit.css','astral-recruit.html','service-worker.js'];
 for(const f of manifest.retired){
   assert.equal(existsSync(new URL('../'+f,import.meta.url)),false,f);
   for(const path of sources)assert.ok(!get(path).includes(f),path+': '+f);
 }
 for(const page of ['android-landscape.html','astral-official-catalog.html']){
   assert.match(get(page),/astral-sun-systems\.css/);
   assert.match(get(page),/android-back-button\.css/);
 }
 assert.match(get('astral-official-catalog.js'),/持有状态筛选/);
 assert.match(get('android-backpack.css'),/grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
});

test('Sunny Startrack controls use their PNG silhouette and have compact-screen hit targets',()=>{
 const css=get('astral-sun-systems.css');
 assert.doesNotMatch(css,/var\(--ss-(?:pill|active|slot|footer)\)\s+center\/100% 100% no-repeat\s*,\s*#[\da-f]{3,8}/i);
 assert.match(css,/--ss-hit:44px/);
 assert.match(css,/min-block-size:var\(--ss-hit\)/);
 assert.match(css,/\.acb-stage \.acb-grid\{min-height:0;overflow:auto\}/);
 assert.match(css,/\.sun-recruit \.recruit-tabs\{overflow-y:auto/);
 assert.match(css,/max-width:860px/);
});
