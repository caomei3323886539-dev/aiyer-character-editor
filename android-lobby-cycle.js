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
const files=['hall_bg_day.png','hall_bg_sunset.png','hall_bg_night.png'];
const layer=document.createElement('div');
layer.setAttribute('aria-hidden','true');
layer.style.cssText='position:absolute;inset:0;pointer-events:none;overflow:hidden;';
const canvas=document.createElement('canvas');canvas.setAttribute('aria-hidden','true');canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:none';const ctx=canvas.getContext('2d',{alpha:false});
const images=files.map(file=>{const img=new Image();img.alt='';img.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;pointer-events:none';img.src='assets/landscape/'+file;layer.append(img);return img});
function ready(img){return img.decode?img.decode():new Promise((resolve,reject)=>{if(img.complete)return img.naturalWidth?resolve():reject();img.onload=resolve;img.onerror=reject})}
Promise.all(images.map(ready)).then(()=>{
 const old=document.getElementById('bg');
 lobby.insertBefore(layer,old?old.nextSibling:lobby.firstChild);
 layer.style.zIndex='0';layer.append(canvas);
 let lastSecond=null,lastKey='',usingCanvas=false;
 function refresh(force=false){if(document.hidden||lobby.hidden)return;const d=new Date(),second=Math.floor(d.getTime()/1000);const config=window.AstralGraphics?.get()||{resolution:100,aa:'high'};const w=weights(d.getHours()+d.getMinutes()/60+d.getSeconds()/3600);const width=lobby.clientWidth,height=lobby.clientHeight,dpr=window.devicePixelRatio||1;const key=[width,height,dpr,config.resolution,config.aa,...w.map(v=>v.toFixed(5))].join('|');if(!force&&second===lastSecond&&key===lastKey)return;lastSecond=second;
 lobby.style.setProperty('--astral-night-weight',w[2].toFixed(3));
 // Source-over compositing: normalize each layer against the layers below it.
 let sum=0;images.forEach((img,i)=>{sum+=w[i];const opacity=sum>0?String(w[i]/sum):'0';if(img.style.opacity!==opacity)img.style.opacity=opacity});
 if(key===lastKey&&!force)return;lastKey=key;
 try{usingCanvas=!!window.AstralRaster?.paintBackground(canvas,ctx,images,w,config,width,height,dpr)}catch(e){usingCanvas=false;console.warn('Astral raster background fallback',e)}
 canvas.style.display=usingCanvas?'block':'none';for(const img of images)img.style.visibility=usingCanvas?'hidden':'visible';
 if(!usingCanvas){canvas.width=1;canvas.height=1}
 }
 refresh();
 let timer=null;
 function sync(){if(timer!==null){clearTimeout(timer);timer=null}if(document.hidden||lobby.hidden)return;refresh();timer=setTimeout(sync,1000-Date.now()%1000);}
 window.AstralGraphics?.subscribe(()=>refresh(true));
 if(typeof ResizeObserver==='function')new ResizeObserver(()=>refresh(true)).observe(lobby);else window.addEventListener('resize',()=>refresh(true));
 document.addEventListener('visibilitychange',sync);
 window.addEventListener('pageshow',sync);
 window.addEventListener('pagehide',()=>{if(timer!==null)clearTimeout(timer);timer=null;lastKey='';canvas.width=1;canvas.height=1;canvas.style.display='none';for(const img of images)img.style.visibility='visible'});
 new MutationObserver(sync).observe(lobby,{attributes:true,attributeFilter:['hidden']});
 sync();
}).catch(()=>{console.warn('Astral lobby cycle: original background retained; keyframes unavailable')});
})();
