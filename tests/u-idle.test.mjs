import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const {createBlink,parts,eyes}=createRequire(import.meta.url)('../android-u-idle.js');
const root=p=>new URL('../'+p,import.meta.url);
function png(name){
 const b=readFileSync(root('assets/terminal-idle/'+name));
 assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(b[25],6,'RGBA image for alpha compositing');
 return [b.readUInt32BE(16),b.readUInt32BE(20)];
}
test('U terminal ships raster body and all nine bounded deformable sprites',()=>{
 assert.deepEqual(png('u-body.png'),[1024,864]);
 const [w,h]=png('u-motion.png');
 assert.equal(parts.length,9);
 for(const [ax,ay,pw,ph,x,y,px,py] of parts){
  assert.ok(ax>=0&&ay>=0&&ax+pw<=w&&ay+ph<=h);
  assert.ok(x>=0&&y>=0&&x+pw<=1024&&y+ph<=864);
  assert.ok(px>=x&&py>=y&&px<x+pw&&py<y+ph);
 }
 assert.equal(eyes.length,2);
 for(const eye of eyes)assert.equal(eye.nodes.length,32);
});
test('U idle keeps smooth single blinks and lets a short double blink fully reopen in between',()=>{
 const blink=createBlink(()=>0);
 const pulses=[];let active=false,pulse;
 for(let i=0;i<=18000;i++){
  const t=i/1000,v=blink.at(t);
  assert.ok(v>=0&&v<=1);
  if(v>0&&!active){active=true;pulse={begin:t,peak:0}}
  if(active){pulse.peak=Math.max(pulse.peak,v)}
  if(!v&&active){pulse.end=t;pulses.push(pulse);active=false}
 }
 assert.ok(pulses.length>=6);
 assert.ok(pulses.every(p=>p.peak===1));
 assert.ok(Math.abs(pulses[0].begin-2.488)<.003);
 const short=pulses.slice(1).map((p,i)=>({p,prev:pulses[i],gap:p.begin-pulses[i].end})).filter(p=>p.gap<1);
 assert.ok(short.length>=1);
 for(const {p,prev,gap} of short){assert.ok(gap>=.084&&gap<=.131);assert.ok(p.end-p.begin<prev.end-prev.begin)}
});
test('U idle uses a static fallback and releases frame loop when suppressed',()=>{
 const js=readFileSync(root('android-u-idle.js'),'utf8');
 const html=readFileSync(root('android-landscape.html'),'utf8');
 assert.match(html,/src="android-terminal\.js"><\/script><script src="android-u-idle\.js"/);
 assert.match(js,/cancelAnimationFrame\(running\)/);
 assert.match(js,/!terminal\.hidden&&!document\.hidden&&!reduced\.matches/);
 assert.match(js,/webglcontextlost/);
});
