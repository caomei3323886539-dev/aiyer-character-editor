/* Astral Loading V5.9.1: approved U raster art, bounded readiness-driven navigation. */
(function(){
'use strict';
const MIN=480,MAX=2100,COMPLETE=140,HOLD=130,WATCHDOG=2750;
const NAMES=Object.freeze(['u-avatar','loading-label','progress-track','progress-fill']);
const SYSTEMS=Object.freeze(['角色','背包','武器系统','武器','契约物','招募']);
function mode(section,destination){return section==='U终端'?'hexa':section==null&&destination!=='terminal'?'loading':SYSTEMS.includes(section)?'loading':'direct'}
function target(changed,background,portrait){return changed ? .32+(background ? .30 : 0)+(portrait ? .30 : 0) : .12}
function easeOut(v){v=Math.max(0,Math.min(1,v));return 1-Math.pow(1-v,3)}
function completeProgress(from,elapsed){return from+(1-from)*easeOut(elapsed/COMPLETE)}
function layout(w,h,rightInset=0,bottomInset=0){const width=Math.min(.237*w,.5134*h);return {width,height:width*107/364,right:Math.max(.054*w,rightInset),bottom:Math.max(.0564*h,bottomInset)}}
function summarize(intervals,elapsed,reason){const sorted=intervals.filter(n=>Number.isFinite(n)&&n>0).sort((a,b)=>a-b),mean=sorted.length?sorted.reduce((a,b)=>a+b,0)/sorted.length:0;return {reason,elapsedMs:Math.max(0,elapsed),samples:sorted.length,rafHz:mean?1000/mean:0,p95Ms:sorted.length?sorted[Math.ceil(sorted.length*.95)-1]:0,over33_3:sorted.filter(n=>n>33.3).length}}
if(typeof module!=='undefined'&&module.exports){module.exports={MIN,MAX,COMPLETE,HOLD,WATCHDOG,NAMES,mode,target,completeProgress,layout,summarize};return}
const layer=document.createElement('div');layer.className='astral-loading';layer.hidden=true;layer.setAttribute('aria-hidden','true');
const group=document.createElement('div');group.className='astral-loading-group';layer.append(group);
const images={};
for(const name of NAMES){const img=document.createElement('img');img.alt='';img.draggable=false;img.decoding='async';img.className='astral-loading-'+name;img.src='assets/loading-v1/'+name+'.png';images[name]=img;if(name!=='progress-fill')group.append(img)}
const clip=document.createElement('div');clip.className='astral-loading-clip';clip.append(images['progress-fill']);group.append(clip);document.body.append(layer);
let active=null,lastReport=null;
const diagnostic=typeof location!=='undefined'&&new URLSearchParams(location.search).get('perf')==='1';
function lobbyReady(){
 const portrait=document.getElementById('portrait');
 const background=window.AstralLobbyCycle?.isReady()??(()=>{const bg=document.getElementById('bg');return !bg||bg.complete&&bg.naturalWidth>0})();
 return {background:!!background,portrait:!portrait||portrait.hidden||!portrait.getAttribute('src')||portrait.complete&&portrait.naturalWidth>0}
}
function play(change,readiness=lobbyReady){
 if(active||document.hidden)return null;
 return new Promise((resolve,reject)=>{
  let raf=0,watchdog=0,changed=false,ended=false,covered=false,fullAt=null,completeAt=null,completeFrom=0,reason='ready',progress=0,last=performance.now(),start=last;const intervals=[];
  const update=v=>{progress=v;clip.style.setProperty('--loading-progress',((1-v)*100)+'%')};
  function swap(){if(!changed){changed=true;change()}}
  function finish(error,why=reason){if(ended)return;ended=true;cancelAnimationFrame(raf);clearTimeout(watchdog);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',pagehide);try{swap()}catch(e){error=e}finally{layer.hidden=true;update(0);active=null}if(diagnostic)lastReport=Object.freeze(summarize(intervals,performance.now()-start,error?'error':why));if(error)reject(error);else resolve(true)}
  active=()=>finish(null,'back');
  function visibility(){if(document.hidden)finish(null,'hidden')}
  function pagehide(){finish(null,'pagehide')}
  function paint(now){
   if(ended)return;
   try{
    if(covered)swap();covered=true;
    const elapsed=now-start,delta=now-last,dt=Math.max(0,Math.min(64,delta));if(diagnostic&&delta>0&&intervals.length<600)intervals.push(delta);last=now;
    const ready=changed?readiness():{background:false,portrait:false};
    if(completeAt===null&&changed&&(elapsed>=MAX||(elapsed>=MIN&&ready.background&&ready.portrait))){completeAt=now;completeFrom=progress;reason=ready.background&&ready.portrait?'ready':'timeout'}
    if(completeAt!==null){if(fullAt===null){update(completeProgress(completeFrom,now-completeAt));if(now-completeAt>=COMPLETE){fullAt=now;update(1)}}}
    else{const goal=target(changed,ready.background,ready.portrait);update(Math.max(progress,progress+(goal-progress)*(1-Math.exp(-dt/90))))}
    if(fullAt!==null&&now-fullAt>=HOLD){finish();return}
    raf=requestAnimationFrame(paint)
   }catch(e){finish(e)}
  }
  try{update(0);layer.hidden=false;document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',pagehide);watchdog=setTimeout(()=>finish(null,'watchdog'),WATCHDOG);raf=requestAnimationFrame(paint)}catch(e){finish(e)}
 })
}
window.AstralLoading=Object.freeze({mode,play,lastStats:()=>lastReport,finish(){if(!active)return false;active();return true}});
})();
