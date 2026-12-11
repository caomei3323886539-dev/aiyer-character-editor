import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const get=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('approved limited banner art is separate from live currency and controllers',()=>{
 const page=get('astral-recruit.html'),runtime=get('astral-recruit.js');
 assert.match(page,/class="recruit-art recruit-approved-art" src="assets\/system-ui-v2\/star-court-approved.png"/);
 assert.match(page,/recruit-currency.*<strong>—<\/strong>/);
 assert.equal((page.match(/class="recruit-pull[^"]*" disabled/g)||[]).length,2);
 assert.match(runtime,/querySelectorAll\('\.recruit-detail'\)/);
 const b=readFileSync(new URL('../assets/system-ui-v2/star-court-approved.png',import.meta.url));
 assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.ok(b.readUInt32BE(16)/b.readUInt32BE(20)>2.3);
});
test('backpack does not turn capacity into a synthetic item',async()=>{
 const {runInNewContext}=await import('node:vm'),ctx={window:{}};
 runInNewContext(get('android-backpack.js'),ctx);
 assert.equal(ctx.window.AstralBackpack.inventory({backpack:{capacity:120}}).items.length,0);
 assert.match(get('astral-system-ui.css'),/\.abp-slot-empty\{border:1px dashed/);
});
