/* Astral Loading V5.9: approved U raster art, bounded readiness-driven lobby return. */
(function(){
'use strict';
const MIN=480,MAX=2100,HOLD=130,WATCHDOG=2750;
const NAMES=Object.freeze(['u-avatar','loading-label','progress-track','progress-fill']);
function mode(section,destination){return section==='U终端'?'hexa':section==null&&destination!=='terminal'?'loading':'direct'}
function target(changed,background,portrait){return changed ? .32+(background ? .30 : 0)+(portrait ? .30 : 0) : .12}
if(typeof module!=='undefined'&&module.exports){module.exports={MIN,MAX,HOLD,WATCHDOG,NAMES,mode,target};return}
const layer=document.createElement('div');layer.className='astral-loading';layer.hidden=true;layer.setAttribute('aria-hidden','true');
const group=document.createElement('div');group.className='astral-loading-group';layer.append(group);
const images={};
for(const name of NAMES){const img=document.createElement('img');img.alt='';img.draggable=false;img.className='astral-loading-'+name;img.src='assets/loading-v1/'+name+'.png';images[name]=img;if(name!=='progress-fill')group.append(img)}
const clip=document.createElement('div');clip.className='astral-loading-clip';clip.append(images['progress-fill']);group.append(clip);document.body.append(layer);
let active=null;
function lobbyReady(){
 const portrait=document.getElementById('portrait');
 const background=window.AstralLobbyCycle?.isReady()??(()=>{const bg=document.getElementById('bg');return !bg||bg.complete&&bg.naturalWidth>0})();
 return {background:!!background,portrait:!portrait||portrait.hidden||!portrait.getAttribute('src')||portrait.complete&&portrait.naturalWidth>0}
}
function play(change){
 if(active||document.hidden)return null;
 return new Promise((resolve,reject)=>{
  let raf=0,watchdog=0,changed=false,ended=false,covered=false,fullAt=null,progress=0,last=performance.now(),start=last;
  const update=v=>{progress=v;clip.style.setProperty('--loading-progress',((1-v)*100)+'%')};
  function swap(){if(!changed){changed=true;change()}}
  function finish(error){if(ended)return;ended=true;cancelAnimationFrame(raf);clearTimeout(watchdog);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',pagehide);try{swap()}catch(e){error=e}finally{layer.hidden=true;update(0);active=null}if(error)reject(error);else resolve(true)}
  active=()=>finish();
  function visibility(){if(document.hidden)finish()}
  function pagehide(){finish()}
  function paint(now){
   if(ended)return;
   try{
    if(covered)swap();covered=true;
    const elapsed=now-start,dt=Math.max(0,Math.min(64,now-last));last=now;
    const ready=changed?lobbyReady():{background:false,portrait:false};
    if(fullAt===null&&changed&&(elapsed>=MAX||(elapsed>=MIN&&ready.background&&ready.portrait))){fullAt=now;update(1)}
    else if(fullAt===null){const goal=target(changed,ready.background,ready.portrait);update(Math.max(progress,progress+(goal-progress)*(1-Math.exp(-dt/90))))}
    if(fullAt!==null&&now-fullAt>=HOLD){finish();return}
    raf=requestAnimationFrame(paint)
   }catch(e){finish(e)}
  }
  try{update(0);layer.hidden=false;document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',pagehide);watchdog=setTimeout(()=>finish(),WATCHDOG);raf=requestAnimationFrame(paint)}catch(e){finish(e)}
 })
}
window.AstralLoading=Object.freeze({mode,play,finish(){if(!active)return false;active();return true}});
})();
