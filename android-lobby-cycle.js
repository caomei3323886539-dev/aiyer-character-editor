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
function preloadPaths(hour=localHour()){return files.filter((_,i)=>weights(hour)[i]>0)}
if(typeof module!=='undefined'&&module.exports){module.exports={weights,files,preloadPaths};return}
const lobby=document.getElementById('lobby');if(!lobby)return;
const layer=document.createElement('div');layer.setAttribute('aria-hidden','true');layer.style.cssText='position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:0';
lobby.prepend(layer);
let art=[],generation=0,timer=null,pageActive=true;
function visible(){return pageActive&&!document.hidden&&!lobby.hidden}
function release(){
 generation++;
 clearTimeout(timer);
 layer.replaceChildren();
 art=[];
}
async function sync(){
 clearTimeout(timer);
 if(!visible())return;
 const epoch=++generation;
 const w=weights(localHour());
 const next=await Promise.all(files.map(async (src,i)=>{
  if(!w[i])return null;
  if(art[i])return art[i];
  const image=new Image();
  image.src=src;
  image.alt='';
  image.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:cover';
  try{await image.decode();return image}catch{return null}
 }));
 if(epoch!==generation||!visible())return;
 // Only swap after the incoming terrace has decoded. Preserve the clock crossfade.
 if(next.some(Boolean)){
  let sum=0;
  next.forEach((img,i)=>{if(img){sum+=w[i];img.style.opacity=String(w[i]/sum)}});
  if(next.some((img,i)=>img!==art[i]))layer.replaceChildren(...next.filter(Boolean));
  art=next;
 }
 timer=setTimeout(sync,1000-Date.now()%1000);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)release();else sync()});
window.addEventListener('pageshow',()=>{pageActive=true;sync()});
window.addEventListener('pagehide',()=>{pageActive=false;release()});
new MutationObserver(()=>{if(lobby.hidden)release();else sync()}).observe(lobby,{attributes:true,attributeFilter:['hidden']});
window.AstralLobbyCycle=Object.freeze({preloadPaths,isReady:()=>visible()&&art.some(img=>img&&img.complete&&img.naturalWidth>0)});
sync();
})();
