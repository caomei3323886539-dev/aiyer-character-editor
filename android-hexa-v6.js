/* V6.0 staged raster-only transition. Inert until an explicitly enabled complete manifest. */
(function(){
'use strict';
const DURATION=2000, SWAP=1200, WATCHDOG=2850, BASE='assets/transition-v6/';
const FILES=Object.freeze([
 ['hex-panel.png',1280,1108,true],['hex-core.png',1024,886,true],
 ['ring-segments.png',2048,2048,true],['side-mark.png',768,144,true],
 ['light-band.png',1536,1536,true],['background.png',3072,1416,false]
].map(Object.freeze));
const clamp=x=>Math.max(0,Math.min(1,x)),ease=x=>{x=clamp(x);return x*x*(3-2*x)},ramp=(t,a,b)=>ease((t-a)/(b-a));
// Layout in viewport-height units. Flat-top hexagons, six neighbors of the center.
const OFFSETS=Object.freeze([[0,-.275],[.238,-.1375],[.238,.1375],[0,.275],[-.238,.1375],[-.238,-.1375]].map(Object.freeze));
// Cap the physical sampling size to the native source rather than the upsampled canvas.
const NATIVE_LIMITS=Object.freeze({panel:1232,core:1008,ring:1119,mark:768,band:1254});
function physicalLimit(native,dpr){return native/Math.max(1,dpr||1)}
function frameAt(ms){
 const t=Math.max(0,Math.min(DURATION,ms)),appear=ramp(t,0,400),spread=ramp(t,400,800),decorate=ramp(t,800,1200),scatter=ramp(t,1200,2000);
 const background=ramp(t,220,1150)*(1-ramp(t,1200,1840));
 const distance=.36+.64*spread+2.9*scatter;
 const panelOpacity=appear*(1-ramp(t,1450,2000));
 return {background,core:{x:0,y:0,scale:.42+.58*appear,opacity:appear*(1-scatter)},panels:OFFSETS.map(([x,y])=>({x:x*distance,y:y*distance,scale:.62+.38*spread,opacity:panelOpacity})),
 ring:{x:0,y:0,scale:.85+.15*decorate,opacity:decorate*(1-scatter),rotation:8*(1-decorate)},
 marks:[{x:-.69-.36*scatter,y:0,scale:1,opacity:decorate*(1-scatter)},{x:.69+.36*scatter,y:0,scale:1,opacity:decorate*(1-scatter)}],
 bands:[{x:-.64-.42*scatter,y:.18,scale:1,opacity:.48*decorate*(1-scatter)},{x:.64+.42*scatter,y:-.18,scale:1,opacity:.48*decorate*(1-scatter)}],
 swap:t>=SWAP,done:t>=DURATION};
}
function validManifest(m){
 return !!m&&m.schema===1&&m.enabled===true&&Array.isArray(m.files)&&m.files.length===FILES.length&&FILES.every(([name,width,height,alpha])=>m.files.filter(f=>f.name===name&&f.width===width&&f.height===height&&f.alpha===alpha&&/^[a-f0-9]{64}$/.test(f.sha256)).length===1);
}
function createLoader(readManifest,load){
 let cache=null,pending=null,checked=false;
 return Object.freeze({get:()=>cache,ready(){
  if(cache||checked)return Promise.resolve(cache);
  if(pending)return pending;
  pending=(async()=>{try{const m=await readManifest();if(!validManifest(m)){checked=true;return null}
   const entries=await Promise.all(FILES.map(async ([name,w,h])=>{const img=await load(BASE+name);if(!img||img.naturalWidth!==w||img.naturalHeight!==h)throw Error(name);return [name,img]}));
   cache=Object.freeze(Object.fromEntries(entries));checked=true;return cache;
  }catch{return null}finally{pending=null}})();return pending
 }});
}
if(typeof module!=='undefined'&&module.exports){module.exports={DURATION,SWAP,WATCHDOG,FILES,OFFSETS,NATIVE_LIMITS,physicalLimit,frameAt,validManifest,createLoader};return}
function load(src){return new Promise((resolve,reject)=>{const img=new Image();img.decoding='async';let done=false;const stop=(ok)=>{if(done)return;done=true;clearTimeout(timer);img.onload=img.onerror=null;ok?resolve(img):reject(Error(src))};const timer=setTimeout(()=>stop(false),4000);img.onerror=()=>stop(false);img.onload=()=>{if(img.decode)img.decode().then(()=>stop(true),()=>stop(false));else stop(true)};img.src=src})}
const loader=createLoader(async()=>{const r=await fetch(BASE+'manifest.json',{cache:'no-cache'});if(!r.ok)throw Error('V6 manifest unavailable');return r.json()},load);
let active=null;
function play(change){
 const art=loader.get();if(active||document.hidden||!art)return null;
 const stage=document.createElement('div');stage.className='astral-hexa-v6-stage';stage.setAttribute('aria-hidden','true');
 function sprite(name,cls){const el=art[name].cloneNode();el.className='astral-hexa-v6-sprite '+cls;el.alt='';el.draggable=false;stage.append(el);return el}
 const bg=sprite('background.png','v6-background');
 const bands=[sprite('light-band.png','v6-band'),sprite('light-band.png','v6-band')];
 const ring=sprite('ring-segments.png','v6-ring');
 const panels=OFFSETS.map(()=>sprite('hex-panel.png','v6-panel'));
 const core=sprite('hex-core.png','v6-core');
 const marks=[sprite('side-mark.png','v6-mark'),sprite('side-mark.png','v6-mark')];
 for(const [els,key] of [[panels,'panel'],[[core],'core'],[[ring],'ring'],[marks,'mark'],[bands,'band']])for(const el of els)el.style.maxWidth=physicalLimit(NATIVE_LIMITS[key],window.devicePixelRatio)+'px';
 function place(el,f,mirror=false){
  el.style.transform='translate3d('+f.x*100+'dvh,'+f.y*100+'dvh,0) translate(-50%,-50%) rotate('+(f.rotation||0)+'deg) scale('+(mirror?-f.scale:f.scale)+','+f.scale+')';
  el.style.opacity=String(f.opacity)
 }
 return new Promise((resolve,reject)=>{
  let raf=0,timer=0,start=null,ended=false,changed=false,covered=false;
  function swap(){if(!changed){changed=true;change()}}
  function finish(err){if(ended)return;ended=true;cancelAnimationFrame(raf);clearTimeout(timer);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',pagehide);try{swap()}catch(e){err=e}finally{stage.remove();active=null}err?reject(err):resolve(true)}
  function visibility(){if(document.hidden)finish()}
  function pagehide(){finish()}
  active=()=>finish();
  function paint(now){if(ended)return;try{if(start===null)start=now;let t=now-start,f=frameAt(t);
    // Keep the old page behind a fully opaque frame before the one-time navigation swap.
    if(!changed&&f.swap&&!covered){start=now-SWAP;t=SWAP;f=frameAt(t)}
    else if(!changed&&f.swap&&covered){start=now-SWAP;t=SWAP;f=frameAt(t)}
    bg.style.opacity=String(f.background);place(core,f.core);place(ring,f.ring);
    panels.forEach((el,i)=>place(el,f.panels[i]));marks.forEach((el,i)=>place(el,f.marks[i],i===1));bands.forEach((el,i)=>place(el,f.bands[i]));
    if(f.swap&&covered)swap();covered=f.background===1;
    if(f.done&&changed)finish();else raf=requestAnimationFrame(paint)
  }catch(e){finish(e)}}
  try{document.body.append(stage);document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',pagehide,{once:true});timer=setTimeout(()=>finish(),WATCHDOG);raf=requestAnimationFrame(paint)}catch(e){finish(e)}
 })
}
window.AstralHexaV6=Object.freeze({ready:loader.ready,isReady:()=>!!loader.get(),play,finish(){if(!active)return false;active();return true}});
function warm(){if(!document.hidden)loader.ready()}
if(document.readyState==='complete')setTimeout(warm,1500);else window.addEventListener('load',()=>setTimeout(warm,1500),{once:true});
document.addEventListener('visibilitychange',warm)
})();
