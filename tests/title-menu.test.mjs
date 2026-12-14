import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
test('centered title menu uses existing update APIs and keeps details separate',()=>{
 const html=read('android-landscape.html'), js=read('android-update.js'), menu=read('android-title-menu.js');
 assert.ok(html.includes('href="android-title-menu.css"'));
 assert.ok(html.indexOf('src="android-title-menu.js"')<html.indexOf('src="android-update.js"'));
 assert.match(read('android-title-menu.css'),/position:fixed;inset:0;margin:auto/);
 new vm.Script(js);new vm.Script(menu);
 for(const [key,native] of Object.entries({all:'check',client:'check',resource:'resourceCheck',announcement:'refreshAnnouncements',local:'importApk',share:'shareApk',cache:'clearUpdatePreviewCache',badge:'badgeDiagnostics'})){
   assert.match(js,new RegExp(key+':\\(\\)=>[^\\n]*bridge\\.'+native));
   assert.equal(menu.includes("'"+key+"'"),['all','local'].includes(key),key);
 }
 assert.match(js,/if\(resourceRunning\|\|checking\|\|!Object\.hasOwn\(actions,key\)\)return/);
 assert.match(js,/if\(clientOnly\)\{clientOnly=false;return\}/);
 assert.match(js,/activeTitleMenu\?\.back\(\)/);
 assert.match(js,/bridge\.updateStorage\?\.\(\)/);
 assert.match(js,/bridge\.resourceCancel\?\.\(\)/);
});
test('seven small independent PNGs match the centered menu art inputs',()=>{
 for(const k of ['scan','phone','cube','package','bell','tool','info']){
  const b=readFileSync(new URL('../assets/title-menu-v1/'+k+'.png',import.meta.url));
  assert.equal(b.readUInt32BE(16),128);assert.equal(b.readUInt32BE(20),128);
  assert.ok(b.length<3072);
 }
});
