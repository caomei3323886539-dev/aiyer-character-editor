/* Local-clock lobby lighting. No network or location permission required. */
(function(){
'use strict';
const keys=[[0,0,0,1],[4.5,0,0,1],[5.5,0,.65,.35],[6.5,1,0,0],[15.5,1,0,0],[17, .5,.5,0],[18,0,1,0],[20,0,0,1],[24,0,0,1]];
function weights(hour){
 hour=((hour%24)+24)%24;
 const i=keys.findIndex((k,i)=>i<keys.length-1&&hour>=k[0]&&hour<keys[i+1][0]);
 const a=keys[i],b=keys[i+1],t=(hour-a[0])/(b[0]-a[0]),s=t*t*(3-2*t);
 return a.slice(1).map((v,j)=>v+(b[j+1]-v)*s);
}
const files=Object.freeze(['day','sunset','night'].map(phase=>'assets/lobby-orbit/terrace-'+phase+'.webp'));
function localHour(d=new Date()){return d.getHours()+d.getMinutes()/60+d.getSeconds()/3600}
function preloadPaths(hour=localHour()){const w=weights(hour);return files.filter((_,i)=>w[i]>0)}
if(typeof module!=='undefined'&&module.exports){module.exports={weights,files,preloadPaths};return}
const lobby=document.getElementById('lobby');if(!lobby)return;
const layer=document.createElement('div');layer.setAttribute('aria-hidden','true');layer.style.cssText='position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:0';
const canvas=document.createElement('canvas');canvas.setAttribute('aria-hidden','true');canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:none';let ctx;try{ctx=canvas.getContext('2d',{alpha:false})}catch{}
const old=document.getElementById('bg');lobby.insertBefore(layer,old?old.nextSibling:lobby.firstChild);layer.append(canvas);
const cache=window.AstralTexture?.createCache(window.AstralTexture.decode);
let fallback=null,fallbackLoading=null,fallbackGeneration=0,lastKey='',timer=null,request=0,requestedKey='',failedQuality='',pageActive=true;
const defaults={resolution:100,aa:'high',lighting:'high',texture:'high'};
function settings(){return window.AstralGraphics?.get()||defaults}
function visible(){return pageActive&&!document.hidden&&!lobby.hidden&&lobby.clientWidth>0&&lobby.clientHeight>0}
function ready(img){return img.decode?img.decode():new Promise((resolve,reject)=>{if(img.complete)return img.naturalWidth?resolve():reject();img.onload=resolve;img.onerror=reject})}
function removeFallback(){for(const img of fallback||[]){img?.remove();img?.removeAttribute('src')}fallback=null}
function originalFallback(){
 if(fallback||fallbackLoading)return fallbackLoading||Promise.resolve(fallback);
 const generation=fallbackGeneration;
 const images=files.map(src=>{const img=new Image();img.alt='';img.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;pointer-events:none;visibility:hidden';img.src=src;return img});
 const pending=Promise.allSettled(images.map(ready)).then(results=>{
  const next=images.map((img,i)=>{if(results[i].status==='fulfilled')return img;img.removeAttribute('src');return null});
  if(generation!==fallbackGeneration||!visible()||cache?.current()||!next.some(Boolean)){
   for(const img of next)img?.removeAttribute('src');return null
  }
  fallback=next;for(const img of next)if(img)layer.insertBefore(img,canvas);return next
 }).finally(()=>{if(fallbackLoading===pending)fallbackLoading=null});fallbackLoading=pending;return pending
}
function draw(force=false){
 if(!visible())return;
 const config=settings(),w=weights(localHour()),width=lobby.clientWidth,height=lobby.clientHeight,dpr=window.devicePixelRatio||1;
 lobby.style.setProperty('--astral-night-weight',w[2].toFixed(3));
 lobby.style.setProperty('--astral-portrait-light',window.AstralLighting?.portraitShadow(w,config.lighting)||'none');
 const decoded=cache?.current();
 // The painter takes day, sunset, night in fixed slots, even with only one bitmap.
 const images=decoded?files.map(path=>decoded.items[decoded.files.indexOf(path)]):fallback;
 // Leave the previous frame intact while a newly active time slot is decoding.
 if(decoded&&w.some((weight,i)=>weight>0&&!images[i]))return;
 const key=[width,height,dpr,config.resolution,config.aa,config.lighting,decoded?.key||'fallback',...w.map(v=>v.toFixed(5))].join('|');
 if(!images||(!force&&key===lastKey))return;
 let usingCanvas=false;
 try{usingCanvas=!!window.AstralRaster?.paintBackground(canvas,ctx,images,w,config,width,height,dpr);
  if(usingCanvas)window.AstralLighting?.paint(ctx,canvas.width,canvas.height,w,config.lighting)
 }catch(e){usingCanvas=false;console.warn('Astral background render fallback',e)}
 if(!usingCanvas&&decoded){cache?.clear();failedQuality=config.texture;requestedKey='';canvas.style.display='none';canvas.width=canvas.height=1;lastKey='';originalFallback().then(()=>draw(true));return}
 if(fallback){
  const valid=fallback.map((img,i)=>img?w[i]:0);
  if(!valid.some(n=>n>0))valid[fallback.findIndex(Boolean)]=1;
  let sum=0;fallback.forEach((img,i)=>{if(!img)return;sum+=valid[i];img.style.opacity=sum>0?String(valid[i]/sum):'0';img.style.visibility=usingCanvas?'hidden':'visible'})
 }
 canvas.style.display=usingCanvas?'block':'none';if(!usingCanvas)canvas.width=canvas.height=1;
 lastKey=key
}
function ensureTextures(){
 if(!visible())return;
 const quality=settings().texture;
 if(!cache||!ctx||failedQuality===quality){
  if(!cache?.current()&&!fallback&&!fallbackLoading)originalFallback().then(()=>draw(true));
  return;
 }
 const files=preloadPaths(),key=JSON.stringify([files,quality]);
 if(requestedKey===key)return;
 requestedKey=key;
 const token=++request;
 cache.select(files,quality).then(entry=>{
  if(token!==request||!entry)return;
  failedQuality='';
  removeFallback();
  lastKey='';
  draw(true);
 }).catch(e=>{
  if(token!==request)return;
  failedQuality=quality;
  requestedKey='';
  console.warn('Astral texture fallback',e);
  cache.clear();
  originalFallback().then(()=>draw(true));
 });
}
function sync(){
 if(timer!==null){clearTimeout(timer);timer=null}
 if(!visible())return;
 ensureTextures();
 draw();
 // Only a blend needs per-second updates. All phase boundaries are on full minutes.
 const now=localHour();
 const period=preloadPaths(now).length>1||preloadPaths(now+1/3600).length>1?1000:60000;
 timer=setTimeout(sync,period-Date.now()%period);
}
function release(){fallbackGeneration++;fallbackLoading=null;if(timer!==null)clearTimeout(timer);timer=null;request++;requestedKey='';failedQuality='';cache?.clear();removeFallback();lastKey='';canvas.style.display='none';canvas.width=canvas.height=1}
window.AstralGraphics?.subscribe(()=>{if(settings().texture!==failedQuality)failedQuality='';ensureTextures();draw(true)});
if(typeof ResizeObserver==='function')new ResizeObserver(sync).observe(lobby);else window.addEventListener('resize',sync);
document.addEventListener('visibilitychange',()=>{if(document.hidden)release();else sync()});
window.addEventListener('pageshow',()=>{pageActive=true;sync()});
window.addEventListener('pagehide',()=>{pageActive=false;release()});
new MutationObserver(()=>{if(lobby.hidden)release();else sync()}).observe(lobby,{attributes:true,attributeFilter:['hidden']});
window.AstralLobbyCycle=Object.freeze({preloadPaths,isReady:()=>visible()&&(canvas.style.display==='block'||!!fallback?.some(img=>img&&img.style.visibility==='visible'&&Number(img.style.opacity)>0&&img.complete&&img.naturalWidth>0))});
sync();
})();
