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
if(typeof module!=='undefined'&&module.exports){module.exports={weights};return}
const lobby=document.getElementById('lobby');if(!lobby)return;
const files=['hall_bg_day.png','hall_bg_sunset.png','hall_bg_night.png'].map(n=>'assets/landscape/'+n);
const layer=document.createElement('div');layer.setAttribute('aria-hidden','true');layer.style.cssText='position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:0';
const canvas=document.createElement('canvas');canvas.setAttribute('aria-hidden','true');canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:none';let ctx;try{ctx=canvas.getContext('2d',{alpha:false})}catch{}
const old=document.getElementById('bg');lobby.insertBefore(layer,old?old.nextSibling:lobby.firstChild);layer.append(canvas);
const cache=window.AstralTexture?.createCache(window.AstralTexture.decode);
let fallback=null,fallbackLoading=null,fallbackGeneration=0,lastKey='',timer=null,request=0,requestedQuality='',failedQuality='',pageActive=true;
const defaults={resolution:100,aa:'high',lighting:'high',texture:'high'};
function settings(){return window.AstralGraphics?.get()||defaults}
function visible(){return pageActive&&!document.hidden&&!lobby.hidden&&lobby.clientWidth>0&&lobby.clientHeight>0}
function ready(img){return img.decode?img.decode():new Promise((resolve,reject)=>{if(img.complete)return img.naturalWidth?resolve():reject();img.onload=resolve;img.onerror=reject})}
function removeFallback(){for(const img of fallback||[]){img.remove();img.removeAttribute('src')}fallback=null}
function originalFallback(){
 if(fallback||fallbackLoading)return fallbackLoading||Promise.resolve(fallback);
 const generation=fallbackGeneration;
 const images=files.map(src=>{const img=new Image();img.alt='';img.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;pointer-events:none;visibility:hidden';img.src=src;return img});
 const pending=Promise.all(images.map(ready)).then(()=>{if(generation!==fallbackGeneration||!pageActive||!visible()||cache?.current()){for(const img of images)img.removeAttribute('src');return null}fallback=images;for(const img of images)layer.insertBefore(img,canvas);return images}).catch(()=>{for(const img of images)img.removeAttribute('src');return null}).finally(()=>{if(fallbackLoading===pending)fallbackLoading=null});fallbackLoading=pending;return pending
}
function draw(force=false){
 if(!visible())return;
 const d=new Date(),config=settings(),w=weights(d.getHours()+d.getMinutes()/60+d.getSeconds()/3600),width=lobby.clientWidth,height=lobby.clientHeight,dpr=window.devicePixelRatio||1;
 lobby.style.setProperty('--astral-night-weight',w[2].toFixed(3));
 lobby.style.setProperty('--astral-sunset-weight',w[1].toFixed(3));
 if(lobby.classList.contains('orbit-default'))return;
 lobby.style.setProperty('--astral-portrait-light',window.AstralLighting?.portraitShadow(w,config.lighting)||'none');
 const decoded=cache?.current(),images=decoded?.items||fallback;
 const key=[width,height,dpr,config.resolution,config.aa,config.lighting,decoded?.key||'fallback',...w.map(v=>v.toFixed(5))].join('|');
 if(!images||(!force&&key===lastKey))return;
 let usingCanvas=false;
 try{usingCanvas=!!window.AstralRaster?.paintBackground(canvas,ctx,images,w,config,width,height,dpr);
  if(usingCanvas)window.AstralLighting?.paint(ctx,canvas.width,canvas.height,w,config.lighting)
 }catch(e){usingCanvas=false;console.warn('Astral background render fallback',e)}
 if(!usingCanvas&&decoded){cache?.clear();failedQuality=config.texture;requestedQuality='';canvas.style.display='none';canvas.width=canvas.height=1;lastKey='';originalFallback().then(()=>draw(true));return}
 if(fallback){let sum=0;fallback.forEach((img,i)=>{sum+=w[i];img.style.opacity=sum>0?String(w[i]/sum):'0';img.style.visibility=usingCanvas?'hidden':'visible'})}
 canvas.style.display=usingCanvas?'block':'none';if(!usingCanvas)canvas.width=canvas.height=1;
 lastKey=key
}
function ensureTextures(){
 if(!visible()||lobby.classList.contains('orbit-default'))return;
 const quality=settings().texture;
 if(!cache||!ctx||failedQuality===quality){if(!cache?.current()&&!fallback&&!fallbackLoading)originalFallback().then(()=>draw(true));return}
 if(cache.current()?.quality===quality&&requestedQuality===quality)return;
 if(requestedQuality===quality)return;
 requestedQuality=quality;const token=++request;
 cache.select(files,quality).then(entry=>{if(token!==request||!entry||!visible())return;failedQuality='';removeFallback();lastKey='';draw(true)}).catch(e=>{if(token!==request)return;failedQuality=quality;requestedQuality='';console.warn('Astral texture fallback',e);if(!cache.current())originalFallback().then(()=>draw(true));else draw(true)})
}
function sync(){if(timer!==null){clearTimeout(timer);timer=null}if(!visible())return;ensureTextures();draw();timer=setTimeout(sync,1000-Date.now()%1000)}
function release(){fallbackGeneration++;fallbackLoading=null;if(timer!==null)clearTimeout(timer);timer=null;request++;requestedQuality='';failedQuality='';cache?.clear();removeFallback();lastKey='';canvas.style.display='none';canvas.width=canvas.height=1}
window.AstralGraphics?.subscribe(()=>{if(settings().texture!==failedQuality)failedQuality='';ensureTextures();draw(true)});
if(typeof ResizeObserver==='function')new ResizeObserver(sync).observe(lobby);else window.addEventListener('resize',sync);
document.addEventListener('visibilitychange',()=>{if(document.hidden)release();else sync()});
window.addEventListener('pageshow',()=>{pageActive=true;sync()});
window.addEventListener('pagehide',()=>{pageActive=false;release()});
new MutationObserver(()=>{if(lobby.hidden)release();else sync()}).observe(lobby,{attributes:true,attributeFilter:['hidden']});
new MutationObserver(()=>{release();sync()}).observe(lobby,{attributes:true,attributeFilter:['class']});
function terraceReady(){
 const img=document.getElementById('portrait');
 return lobby.classList.contains('orbit-default')&&img.complete&&img.naturalWidth>0
}
window.AstralLobbyCycle=Object.freeze({isReady:()=>visible()&&(terraceReady()||canvas.style.display==='block'||!!fallback?.some(img=>img.style.visibility==='visible'&&Number(img.style.opacity)>0&&img.complete&&img.naturalWidth>0))});
sync();
})();
