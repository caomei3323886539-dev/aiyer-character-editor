import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const bytes=p=>readFileSync(new URL('../'+p,import.meta.url));
const manifest=JSON.parse(bytes('assets/ui-master-v1/manifest.json'));
const tokens=bytes('android-design-tokens.css').toString();
test('approved master assets: all declared PNGs have exact size, real alpha format and SHA-256',()=>{
 assert.equal(manifest.version,'1.0.0');
 assert.equal(Object.values(manifest.assets).filter(a=>!a.retained).length,16);
 for(const [name,a] of Object.entries(manifest.assets)){
  const p=bytes(a.path);
  assert.equal(p.readUInt32BE(16),a.width,name);assert.equal(p.readUInt32BE(20),a.height,name);
  assert.equal(p[25],6,name);assert.equal(createHash('sha256').update(p).digest('hex'),a.sha256,name);
  assert.ok(tokens.includes(`--aum-${name}:url('${a.path}')`),name);
 }
});
test('shared navigation consumes one artwork source, not CSS-drawn gradients',()=>{
 const chrome=bytes('android-four-chrome.css').toString();
 const lobby=bytes('android-lobby-orbit.css').toString();
 assert.match(chrome,/background:var\(--aum-system-header\)/);
 assert.match(chrome,/--astral-hud-plate:var\(--aum-currency-holder\)/);
 assert.match(chrome,/assets\/suntrack-profile\/home.png/);
 assert.match(lobby,/background-image:var\(--aum-nav-rail\)/);
 assert.match(bytes('android-back-button.css').toString(),/assets\/shared-ui\/universal-back.png/);
});
test('new master skins are in offline web cache list',()=>{
 const s=bytes('service-worker.js').toString();
 for(const a of Object.values(manifest.assets).filter(x=>!x.retained))assert.ok(s.includes('./'+a.path),a.path);
});
