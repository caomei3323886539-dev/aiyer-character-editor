import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const get=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('approved limited banner art is separate from live currency and controllers',()=>{
 const page=get('astral-recruit.html'),runtime=get('astral-recruit.js');
 assert.match(page,/class="recruit-art" src="assets\/recruitment\/star-orbit\/promise.png"/);
 assert.match(page,/recruit-currency.*<strong>—<\/strong>/);
 assert.equal((page.match(/class="recruit-pull[^"]*" disabled/g)||[]).length,2);
 assert.match(runtime,/querySelectorAll\('\.recruit-detail'\)/);
 const b=readFileSync(new URL('../assets/recruitment/star-orbit/promise.png',import.meta.url));
 assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.ok(b.readUInt32BE(16)/b.readUInt32BE(20)>1.7);
});
test('backpack does not turn capacity into a synthetic item',async()=>{
 const {runInNewContext}=await import('node:vm'),ctx={window:{}};
 runInNewContext(get('android-backpack.js'),ctx);
 assert.equal(ctx.window.AstralBackpack.inventory({backpack:{capacity:120}}).items.length,0);
 assert.match(get('astral-system-ui.css'),/\.abp-slot-empty\{border:1px dashed/);
});
test('remaining four surfaces retain their data sources and have reference-specific controls',()=>{
 const catalog=get('astral-official-catalog.js'),weapons=get('android-weapon-roster.js'),contracts=get('android-contract-box.js'),css=get('astral-system-ui.css');
 assert.match(catalog,/loadOwned/);
 assert.match(catalog,/打开搜索.*icon-search/);
 assert.match(catalog,/打开元素筛选.*icon-filter/);
 assert.match(catalog,/该角色暂未公开战斗数值/);
 assert.match(catalog,/catalog-skill-emblem/);
 assert.match(weapons,/openLibrary\(change,w.ownerId\)/);
 assert.match(weapons,/const line=node\('summary'/);
 assert.match(contracts,/const SIZE=30/);
 assert.match(contracts,/契约档案/);
 assert.match(contracts,/相遇记录/);
 assert.match(css,/\b53\.2fr\b.*46\.8fr/);
 assert.match(css,/\b58\.5fr\b.*41\.5fr/);
});
test('clearblue detail navigation and ownership labels are live and scoped',()=>{
 const catalog=get('astral-official-catalog.js'),css=get('astral-system-ui.css'),back=get('android-back-button.css'), recruit=get('astral-recruit.html');
 assert.match(catalog,/\['详情','detail'\],\['技能','skill'\],\['天赋','talent'\],\['魔装','gear'\]/);
 assert.match(catalog,/unowned\?flag\(c\.id\):'Lv\.'/);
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
 assert.match(css,/\.abp-grid:has\(>:nth-child\(19\)\)/);
 assert.match(weapons,/if\(shown\)paintDetails/);
 assert.match(weapons,/没有符合筛选的武器/);
 assert.match(contracts,/acb-empty-center/);
 assert.match(contracts,/const SIZE=30/);
 assert.match(catalog,/listState\('暂无已发布角色。'/);
});
