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

import vm from 'node:vm';
import {setImmediate as flush} from 'node:timers/promises';

test('lobby displays one decoded image per time of day and drops stale frames on return',async()=>{
  const requests=[],listeners={},timers=new Set();
  let hour=12,layer;
  class Art {
    constructor(){this.style={};this.complete=false;this.naturalWidth=0}
    decode(){return new Promise(resolve=>{
      requests.push(this);
      this.finish=()=>{this.complete=true;this.naturalWidth=1280;resolve()};
    })}
  }
  const lobby={hidden:false,prepend:x=>layer=x};
  const document={
    hidden:false,getElementById:()=>lobby,addEventListener:(name,fn)=>listeners[name]=fn,
    createElement(tag){
      assert.equal(tag,'div');
      return {children:[],style:{},setAttribute(){},replaceChildren(...images){this.children=images}};
    }
  };
  const window={addEventListener:(name,fn)=>listeners[name]=fn};
  class Clock extends Date {getHours(){return hour}getMinutes(){return 0}getSeconds(){return 0}}
  vm.runInNewContext(read('android-lobby-cycle.js').toString(),{
    window,document,Date:Clock,Image:Art,
    setTimeout(fn){timers.add(fn);return fn},clearTimeout(fn){timers.delete(fn)},
    MutationObserver:class{observe(){}}
  });
  assert.equal(window.AstralLobbyCycle.isReady(),false);
  assert.equal(requests.length,1);
  listeners.pagehide();
  requests[0].finish();await flush();
  assert.equal(layer.children.length,0,'late decode must not remount the outgoing scene');
  hour=17;
  listeners.pageshow();
  requests.slice(1).forEach(x=>x.finish());await flush();
  assert.equal(window.AstralLobbyCycle.isReady(),true);
  assert.deepEqual(layer.children.map(img=>img.src),['assets/lobby-orbit/terrace-day.webp','assets/lobby-orbit/terrace-sunset.webp']);
  assert.deepEqual(layer.children.map(img=>img.style.opacity),['1','0.5']);
  hour=18;
  assert.equal(timers.size,1);
  [...timers][0]();await flush();
  assert.deepEqual(layer.children.map(img=>img.src),['assets/lobby-orbit/terrace-sunset.webp']);
  assert.equal(layer.children[0].style.opacity,'1');
  listeners.pagehide();
  assert.equal(timers.size,0);
  assert.equal(layer.children.length,0);
  assert.equal(window.AstralLobbyCycle.isReady(),false);
});
