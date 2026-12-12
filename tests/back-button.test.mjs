import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const get=path=>readFileSync(new URL('../'+path,import.meta.url));
const source=path=>get(path).toString();

test('Android return controls share the white tile and common blue raster arrow',()=>{
  const css=source('android-back-button.css');
  const original=get('assets/suntrack-systems/back.png');
  assert.deepEqual([...original.subarray(0,8)],[137,80,78,71,13,10,26,10]);
  assert.ok(original.readUInt32BE(16)>0 && original.readUInt32BE(20)>0);
  assert.match(css,/button\.astral-back-button[\s\S]*url\('assets\/suntrack-systems\/back\.png'\) center\/100% 78%/);
  assert.match(source('android-landscape.html'),/href="android-back-button.css"/);
  assert.match(source('android-landscape.html'),/id="back"[^>]+class="astral-back-button"[^>]+aria-label=/);
  for(const [file, control] of Object.entries({
    'android-workspace.js':'class="astral-back-button"',
    'android-data-management.js':'adm-back astral-back-button',
    'android-character-roster.js':'acr-back astral-back-button',
    'android-weapon-roster.js':'awr-back astral-back-button'
  })) assert.ok(source(file).includes(control),file);
  for(const file of ['android-terminal.js','android-backpack.js','android-contract-box.js']) assert.match(source(file),/AstralFourChrome/);
  assert.match(source('android-four-chrome.js'),/button\(head,'返回',back/);
  assert.match(source('android-four-chrome.js'),/assets\/suntrack-profile\/home.png/);
  assert.match(source('android-character-roster.js'),/acr-sub-back astral-back-button/);
  assert.doesNotMatch(source('android-world.js'),/aw-art-back|readyArt\(\['button-back'/);
  assert.doesNotMatch(source('android-terminal.js'),/back\.append\(image/);
  assert.match(source('android-touch.js'),/contains\('astral-back-button'\)/);
});
test('modal dismiss buttons and carousel previous buttons are not page return controls',()=>{
  assert.doesNotMatch(source('android-mailbox.js'),/astral-back-button/);
  assert.doesNotMatch(source('android-character-selector.js'),/astral-back-button/);
  assert.match(source('android-character-roster.js'),/button\(visual,'acr-other acr-tile acr-prev','上一名角色'/);
  assert.match(source('android-landscape.html'),/id="close" aria-label="关闭"/);
  assert.doesNotMatch(source('index.html'),/android-back-button/);
});
