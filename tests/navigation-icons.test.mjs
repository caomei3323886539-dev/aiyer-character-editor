import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const get=path=>readFileSync(new URL('../'+path,import.meta.url));

test('front-facing lobby navigation artwork ships as compact transparent PNGs in all five existing slots',()=>{
  const keys=['lobby','character','backpack','weapon','contract'];
  const html=get('android-landscape.html').toString();
  assert.match(html,/\['lobby','character','backpack','weapon','contract','recruit','edit'\]/);
  const pngSignature=[137,80,78,71,13,10,26,10];
  let bytes=0;
  for(const slot of keys){
    const asset=get('assets/navigation/'+slot+'.png');
    assert.deepEqual([...asset.subarray(0,8)],pngSignature,slot);
    assert.equal(asset.readUInt32BE(16),512,slot);
    assert.equal(asset.readUInt32BE(20),468,slot);
    assert.equal(asset[25],6,slot+' must include alpha');
    bytes+=asset.length;
  }
  assert.ok(bytes < 800_000,'keep the five combined assets below 800 kB');
});
