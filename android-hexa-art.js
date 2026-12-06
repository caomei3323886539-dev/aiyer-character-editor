/* V5.8.2: preload approved raster artwork; existing transitions are not replaced. */
(function(){
'use strict';
const BASE='assets/transition-v1/',NAMES=Object.freeze(["background.webp","hex-cyan.png","hex-ice-blue.png","hex-lavender.png","hex-pink.png","hex-white.png","ring-diffuse.png","ring-main.png","star-large.png","star-medium.png","star-small.png","u-glow.png","u-main.png","u-soft.png"]);
function coverSize(w,h,iw=1536,ih=708){if(![w,h,iw,ih].every(n=>Number.isFinite(n)&&n>0))return null;const scale=Math.max(w/iw,h/ih);return {width:iw*scale,height:ih*scale,left:(w-iw*scale)/2,top:(h-ih*scale)/2}}
const ACTIVE_NAMES=Object.freeze(NAMES.filter(n=>n==='background.webp'||n.startsWith('hex-')||n.startsWith('star-')));
function createLoader(load,names=NAMES){
 let cache=null,pending=null;
 function ready(){
  if(cache)return Promise.resolve(cache);
  if(pending)return pending;
  pending=Promise.all(names.map(async name=>[name,await load(BASE+name)])).then(entries=>{if(entries.some(([,img])=>!img))throw Error('Missing transition artwork');cache=Object.freeze(Object.fromEntries(entries));return cache}).catch(()=>null).finally(()=>{pending=null});
  return pending
 }
 return Object.freeze({ready,get:()=>cache})
}
if(typeof module!=='undefined'&&module.exports){module.exports={NAMES,ACTIVE_NAMES,coverSize,createLoader};return}
function load(src){return new Promise((resolve,reject)=>{const img=new Image();img.decoding='async';let settled=false;
 const finish=(ok)=>{if(settled)return;settled=true;clearTimeout(timer);img.onload=null;img.onerror=null;ok?resolve(img):reject(Error(src))};
 const timer=setTimeout(()=>finish(false),5000);
 img.onerror=()=>finish(false);img.onload=()=>{if(typeof img.decode==='function')img.decode().then(()=>finish(img.naturalWidth>0),()=>finish(false));else finish(img.naturalWidth>0)};img.src=src
})}
// Android release builds include derived high-resolution raster copies. Browser and older
// local builds use the immutable originals if the derived copy is not available.
const hdBase='assets/transition-hd/';
const preferHD=!!window.AstralDisplay;
const loadPreferred=src=>preferHD?load(hdBase+src.slice(BASE.length)).catch(()=>load(src)):load(src);
const loader=createLoader(loadPreferred,ACTIVE_NAMES);
function createStage(){
 const art=loader.get();if(!art)return null;
 const stage=document.createElement('div');stage.className='astral-hexa-stage';stage.hidden=true;stage.setAttribute('aria-hidden','true');
 const background=art['background.webp'].cloneNode();background.className='astral-hexa-background';background.alt='';background.draggable=false;stage.append(background);
 const overlay=document.createElement('div');overlay.className='astral-hexa-overlays';stage.append(overlay);
 return {stage,background,overlay,sprite(name){if(name==='background.webp'||!art[name])return null;const img=art[name].cloneNode();img.className='astral-hexa-sprite';img.alt='';img.draggable=false;overlay.append(img);return img}}
}
window.AstralHexaArt=Object.freeze({ready:loader.ready,isReady:()=>!!loader.get(),createStage,coverSize});
// Preload once during idle; retry on return from background or first navigation.
function warm(){if(document.hidden||loader.get())return;loader.ready()}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)warm()});
window.addEventListener('pageshow',warm);
if(document.readyState==='complete'){if(window.requestIdleCallback)requestIdleCallback(warm,{timeout:2500});else setTimeout(warm,1500)}
else window.addEventListener('load',()=>{if(window.requestIdleCallback)requestIdleCallback(warm,{timeout:2500});else setTimeout(warm,1500)},{once:true});
})();
