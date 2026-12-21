import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';

const read = name => readFileSync(new URL('../'+name,import.meta.url));
const skin = read('android-astral-24.css').toString();
test('landscape, catalog and recruitment share the same raster package',()=>{
  for(const page of ['android-landscape','astral-official-catalog','astral-recruit']){
    const html = read(page+'.html').toString();
    assert.equal(html.split('href="android-astral-24.css"').length,2);
  }
  assert.doesNotMatch(skin,/gradient\(|\.svg|polygon\(|data:image|<canvas|<svg/);
  assert.doesNotMatch(read('android-lobby-cycle.js').toString(),/canvas|paintBackground|drawImage/);
  const files = new Set(Array.from(skin.matchAll(/assets\/astral-24\/([\w-]+\.png)/g), m=>m[1]));
  for(const f of ['u-hunt','u-story','u-bounty','u-world','u-commission','story-main','story-region','story-personal','story-faction']) files.add(f+'.png');
  assert.deepEqual([...files].sort(),readdirSync(new URL('../assets/astral-24/',import.meta.url)).sort());
  for(const f of files){
    const bytes=read('assets/astral-24/'+f);
    assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a',f);
    assert.ok(bytes.readUInt32BE(16)>0 && bytes.readUInt32BE(20)>0,f);
  }
});
