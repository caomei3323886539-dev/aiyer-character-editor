import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

test('Android runtime skill confirms and memorial alerts use AstralMessage', () => {
  const player = read('character-player.js');
  assert.match(player, /AstralMessage/);
  assert.match(player, /ui\.confirm\(label\)/);
  assert.doesNotMatch(player, /window\.confirm\(/);
  assert.match(player, /确认升级「/);
  assert.match(player, /确认激活「/);
  assert.match(player, /重构沙漏/);

  const settings = read('android-settings.js');
  assert.match(settings, /AstralMessage\.notice\('下载服务不可用，请重新打开应用或导入 AML。'\)/);
  assert.match(settings, /AstralMessage\.notice\('请先下载或导入《夜航灯下》纯插画包 V3。'\)/);
  assert.doesNotMatch(settings, /\balert\(/);

  const catalog = read('astral-official-catalog.js');
  assert.match(catalog, /请检查持有状态，并确认已下载《夜航灯下》纯插画包。/);
  assert.match(catalog, /AstralMessage/);
  assert.doesNotMatch(catalog, /\.alert\(/);
  assert.match(read('astral-official-catalog.html'), /android-message\.js/);
});
