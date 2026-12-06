/* V5.8.3 continuous PNG transition. No spritesheet playback or baked screenshots. */
(function(){
'use strict';
const DURATION=2000,SWAP=1100,RASTER_SCALE=1.20;
const clamp=v=>Math.max(0,Math.min(1,v));
const ease=v=>{v=clamp(v);return v*v*(3-2*v)};
const ramp=(t,a,b)=>ease((t-a)/(b-a));
const HEX=Object.freeze([
 ['hex-ice-blue.png',.12,.18,.41,0],['hex-cyan.png',.42,-.04,.36,45],['hex-cyan.png',.85,.12,.42,85],
 ['hex-ice-blue.png',.67,.43,.28,105],['hex-white.png',.10,.91,.40,60],['hex-lavender.png',.46,.91,.42,120],['hex-pink.png',.88,.92,.40,155]
]);
const STARS=Object.freeze([['star-large.png',.25,.21,.10,0],['star-medium.png',.47,.48,.07,75],['star-small.png',.81,.36,.065,140],['star-medium.png',.29,.78,.07,115]]);
function frameAt(t){
 t=Math.max(0,Math.min(DURATION,t));
 const enter=ramp(t,0,200),cover=ramp(t,630,1050),out=ramp(t,1450,1820);
 const dim=.24*enter*(1-cover)*(1-out);
 const background=cover*(1-out);
 const hex=HEX.map(([,x,y,size,delay])=>{
  const grow=ramp(t,170+delay,650+delay),fade=ramp(t,720+delay/3,1080);
  const exit=ramp(t,1450+delay/4,2000),pulse=ramp(t,1440+delay/4,1610+delay/4);
  if(t<1450)return {x:x+(x-.5)*(.24*(1-grow)),y:y+(y-.5)*(.24*(1-grow)),size,scale:.50+grow*.62,opacity:ramp(t,170+delay,290+delay)*(1-fade)*.86};
  return {x:x+(x-.5)*exit*.8,y:y+(y-.5)*exit*.8,size,scale:.86+exit*.26,opacity:pulse*(1-exit)*.55}
 });
 const stars=STARS.map(([,x,y,size,delay])=>({x,y,size,scale:.7+.45*ramp(t,230+delay,520+delay),opacity:ramp(t,230+delay,400+delay)*(1-ramp(t,680+delay,990+delay))*.85}));
 return {dim,background,hex,stars,swap:t>=SWAP,done:t>=DURATION}
}
function summarize(intervals,elapsed,reason){
 const a=intervals.filter(n=>Number.isFinite(n)&&n>0).sort((x,y)=>x-y),mean=a.length?a.reduce((s,v)=>s+v,0)/a.length:0;
 return {samples:a.length,elapsedMs:Math.max(0,elapsed),reason,rafHz:mean?1000/mean:0,meanMs:mean,p95Ms:a.length?a[Math.ceil(a.length*.95)-1]:0,maxMs:a.length?a[a.length-1]:0,over16_7:a.filter(n=>n>16.7).length,over33_3:a.filter(n=>n>33.3).length}
}
if(typeof module!=='undefined'&&module.exports){module.exports={DURATION,SWAP,RASTER_SCALE,frameAt,HEX,STARS,summarize};return}
let busy=false,activeFinish=null,lastReport=null;
const diagnostic=new URLSearchParams(location.search).get('perf')==='1';
function play(change){
 if(busy||!window.AstralHexaArt?.isReady()||document.hidden)return null;
 let scene;try{scene=window.AstralHexaArt.createStage();if(!scene)return null}catch{return null}
 const {stage,background}=scene;
 const dim=document.createElement('div');dim.className='astral-hexa-dim';stage.prepend(dim);
 const sprites=[...HEX,...STARS].map(([name])=>scene.sprite(name));if(sprites.some(x=>!x))return null;
 sprites.forEach((el,i)=>{const size=[...HEX,...STARS][i][3];el.style.left='0';el.style.top='0';el.style.width=(size*RASTER_SCALE*100)+'vmax';el.style.height=(size*RASTER_SCALE*100)+'vmax'});
 busy=true;
 return new Promise((resolve,reject)=>{
  let raf=0,watchdog=0,finished=false,changed=false,start=null,lastFrame=null,covered=false;const intervals=[];const began=performance.now();
  function swap(){if(changed)return;changed=true;change()}
  function finish(error,reason='complete'){if(finished)return;finished=true;cancelAnimationFrame(raf);clearTimeout(watchdog);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',pagehide);try{swap()}catch(e){error=e}finally{stage.remove();busy=false;activeFinish=null}if(diagnostic)lastReport=Object.freeze(summarize(intervals,performance.now()-began,error?'error':reason));if(error)reject(error);else resolve(true)}
  activeFinish=()=>finish(null,'back');
  function visibility(){if(document.hidden)finish(null,'hidden')}
  function pagehide(){finish(null,'pagehide')}
  function place(el,f){el.style.transform='translate3d('+(f.x*100)+'vw,'+(f.y*100)+'dvh,0) translate(-50%,-50%) scale('+(f.scale/RASTER_SCALE)+')';el.style.opacity=String(f.opacity)}
  function paint(now){if(finished)return;try{
   if(start===null)start=now;
   if(diagnostic&&lastFrame!==null&&intervals.length<600)intervals.push(now-lastFrame);lastFrame=now;
   let elapsed=now-start,f=frameAt(elapsed);
   // Restore an opaque cover frame when a stalled callback skips the swap interval.
   if(!changed&&f.swap&&(!covered||f.background<1)){start=now-SWAP;elapsed=SWAP;f=frameAt(elapsed)}
   dim.style.opacity=String(f.dim);background.style.opacity=String(f.background);
   for(let i=0;i<f.hex.length;i++)place(sprites[i],f.hex[i]);for(let i=0;i<f.stars.length;i++)place(sprites[f.hex.length+i],f.stars[i]);
   if(f.swap&&covered)swap();
   covered=f.background===1;
   if(f.done&&changed)finish();else raf=requestAnimationFrame(paint)
  }catch(e){finish(e)}}
  try{document.body.append(stage);stage.hidden=false;document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',pagehide,{once:true});watchdog=setTimeout(()=>finish(null,'watchdog'),2800);raf=requestAnimationFrame(paint)}catch(e){finish(e)}
 })
}
window.AstralHexaMotion=Object.freeze({play,lastStats:()=>lastReport,finish(){if(!activeFinish)return false;activeFinish();return true}});
})();
