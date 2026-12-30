import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
const get=path=>readFileSync(new URL('../'+path,import.meta.url));
const source=path=>get(path).toString();
const skin='assets/shared-ui/universal-back.png';

test('return controls share one lossless 800×440 RGBA asset and unscaled aspect ratio',()=>{
  const css=source('android-back-button.css'),png=get(skin);
  assert.deepEqual([...png.subarray(0,8)],[137,80,78,71,13,10,26,10]);
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20),png[25]],[800,440,6]);
  assert.match(css,/url\('assets\/shared-ui\/universal-back\.png'\) center\/contain/);
  assert.match(css,/min-width:44px!important;min-height:44px!important/);
  assert.match(css,/focus-visible/);
  assert.match(css,/::before,button\.astral-back-button::after\{content:none!important/);
  assert.ok(source('service-worker.js').includes(skin));
  for (const page of ['android-landscape.html','landscape.html','astral-recruit.html','astral-official-catalog.html']){
    assert.match(source(page),/href="android-back-button.css"/);
    assert.match(source(page),/class="astral-back-button"[^>]+aria-label="返回[^"]*"[^>]*><\/button>/);
  }
  const old=['assets/suntrack-systems/back.png','assets/world-v1/button-back.png','assets/resource-center-v1/icon-back.png','assets/character-roster-v1/icon-back.png'];
  for (const path of old){
    assert.equal(existsSync(new URL('../'+path,import.meta.url)),false,path);
    for(const file of ['android-back-button.css','service-worker.js','android-four-chrome.js','android-world.js','android-update.js','android-character-roster.js'])assert.ok(!source(file).includes(path),file);
  }
});
test('all in-game return buttons use shared art without replacing their route handlers',()=>{
  for(const [file, control] of Object.entries({
    'android-workspace.js':'class="astral-back-button"',
    'android-data-management.js':'adm-back astral-back-button',
    'android-character-roster.js':'acr-back astral-back-button',
    'android-weapon-roster.js':'awr-back astral-back-button',
    'android-backpack.js':'abp-back astral-back-button',
    'android-hunt-loading.js':'ahl-back astral-back-button',
    'android-hunt-stages.js':"button(actions,'astral-back-button',null,()=>back()).setAttribute('aria-label','返回选关')",
    'android-portrait-battle.js':"const resultLeave=btn('返回编队',resultActions,()=>leave());",
    'android-four-chrome.js':"button(head,'返回',back,'four-back astral-back-button')",
    'android-terminal.js':"back.className='astral-back-button'",
    'android-title-menu.js':'atm-back astral-back-button',
    'android-settings.js':"back.className='astral-back-button'",
    'android-update.js':"b.className='astral-back-button'"
  })) assert.ok(source(file).includes(control),file);
  for(const file of ['android-terminal.js','android-backpack.js','android-contract-box.js']) assert.match(source(file),/AstralFourChrome/);
  assert.match(source('android-four-chrome.css'),/assets\/suntrack-profile\/home\.png/);
  assert.match(source('android-character-roster.js'),/acr-sub-back astral-back-button/);
  assert.doesNotMatch(source('android-four-chrome.js')+source('android-four-chrome.css'),/four-back-glyph/);
  assert.doesNotMatch(source('android-world.js'),/aw-art-back|readyArt\(\['button-back'/);
  assert.match(source('android-touch.js'),/contains\('astral-back-button'\)/);
});
test('modal dismiss and previous-character buttons remain separate',()=>{
  assert.doesNotMatch(source('android-mailbox.js'),/astral-back-button/);
  assert.doesNotMatch(source('android-character-selector.js'),/astral-back-button/);
  assert.match(source('android-character-roster.js'),/button\(visual,'acr-other acr-tile acr-prev','上一名角色'/);
  assert.match(source('android-landscape.html'),/id="close" aria-label="关闭"/);
  assert.doesNotMatch(source('index.html'),/android-back-button/);
});

test('shared system bar uses the approved white style and keeps real controls',()=>{
  const css=source('android-four-chrome.css'), chrome=source('android-four-chrome.js');
  for(const [path,w,h] of [['assets/suntrack-profile/home.png',800,440],['assets/shared-ui/hud-settings.png',128,128]]){
    const png=get(path);assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20),png[25]],[w,h,6]);
    assert.ok(source('service-worker.js').includes(path),path);
  }
  assert.doesNotMatch(css,/system-top-rail\.png/);
  assert.match(css,/--astral-hud-plate:var\(--aum-currency-holder\)/);
  assert.match(css,/padding-inline:max\(var\(--astral-hud-left-inset\),env\(safe-area-inset-left\)\)/);
  assert.match(chrome,/wallet\(resources,walletAPI\)/);
  assert.match(chrome,/button\(resources,'返回大厅',home,'four-home astral-home-button'\)/);
  assert.match(source('astral-recruit.html'),/recruit-head astral-system-bar/);
  assert.match(source('astral-official-catalog-page.js'),/parentHost\(\)\?\.toLobby\?\.\(\)/);
  assert.match(source('android-workspace.js'),/if\(toHome\)window\.AstralTerminal\?\.clearReturn\?\.\(\);showLobby\(\)/);
  assert.equal(existsSync(new URL('../assets/system-ui-v2/home.png',import.meta.url)),false);
});

test('world record keeps a measurable title after hiding its old header art',()=>{
 const css=source('android-four-chrome.css');
 assert.match(css,/\.astral-system-bar #heading \.aw-banner-layout\{\s*position:static;display:block;transform:none;height:auto/);
 assert.match(css,/\.astral-system-bar #heading \.aw-title-copy\{\s*position:static;width:auto/);
});

test('currency plates fit inside the rail without shrinking touch targets, and recruit uses the live lobby gear',()=>{
 const css=source('android-four-chrome.css'), recruit=source('astral-recruit.html');
 assert.ok(css.includes("--aa-width:min(16vw,34dvh"));
 assert.match(css,/--astral-hud-left-inset:clamp\(9px,1\.25vw,16px\)/);
 assert.ok(css.includes("height:var(--astral-hud-control)!important;min-height:var(--astral-hud-hit)!important"));
 assert.match(css,/--astral-hud-face:clamp\(28px,7\.2dvh,46px\)/);
 assert.match(recruit,/id="recruitSettings"[^>]*><img src="assets\/ui-master\/icons\/icon-settings\.png"/);
 assert.doesNotMatch(recruit,/assets\/lobby-topbar\/settings\.png/);
 assert.match(source('astral-recruit.js'),/host\.AstralRecruit\.close\(\)\) settings\.click\(\)/);
 assert.doesNotMatch(source('android-character-roster.js'),/[, ]'back'\)/);
});
