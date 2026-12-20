/* U phone entrance. The geometry is drawn into a canvas; destination cards stay real buttons. */
(()=> {
'use strict';
const HOLD_START=850,HOLD_MS=1000,HOLD_END=HOLD_START+HOLD_MS;
const REVEAL_START=1910,REVEAL_END=2070,CARD_START=1980,CARD_STAGGER=58,CARD_DURATION=330,CARD_COUNT=7;
const END=CARD_START+(CARD_COUNT-1)*CARD_STAGGER+CARD_DURATION;
const WATCHDOG=3600;
const HEXES=[
 [.11,.25,.105,-.20,[122,209,253]],[.25,.085,.12,.32,[173,221,255]],
 [.45,.093,.15,-.15,[159,221,255]],[.66,.12,.132,.22,[217,246,255]],
 [.86,.24,.16,.24,[145,204,248]],[.39,.46,.146,-.22,[153,214,250]],
 [.55,.58,.077,.09,[196,240,255]],[.16,.84,.14,-.16,[247,254,255]],
 [.43,.88,.128,.22,[237,250,255]],[.79,.83,.16,-.15,[245,253,255]],
];
const CORNERS=[[.15,.23,.19,.37,'#93c9f1'],[.91,.13,.16,.32,'#90c2ef'],[.20,.94,.14,.20,'#d5effe'],[.85,.89,.21,.05,'#c6e5fa']];
const SPARKS=[[.23,.43],[.47,.53],[.68,.20],[.68,.74],[.27,.78]];
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x)};
const ramp=(t,a,b)=>ease((t-a)/(b-a));
function frameAt(t){
 const held=t>=HOLD_START&&t<=HOLD_END;
 return {
  dim:.42*ramp(t,25,260),
  plate:ramp(t,610,810),
  crest:ramp(t,670,HOLD_START)*(1-ramp(t,HOLD_END+70,2000)),
  crestX:.93+.07*ramp(t,700,HOLD_START),
  crestY:1-.86*ramp(t,HOLD_END,2000),
  stageAlpha:1-ramp(t,REVEAL_START,REVEAL_END),
  held,swap:t>=REVEAL_START,done:t>=END
 };
}
function cardAt(t,index,height){
 const p=clamp((t-CARD_START-index*CARD_STAGGER)/CARD_DURATION);
 return {y:-height*(index===0?.1255:.111)*(1-p)**3.15,opacity:ease(p/.33)};
}
if(typeof module!=='undefined'&&module.exports){
 module.exports={HOLD_START,HOLD_MS,HOLD_END,REVEAL_START,REVEAL_END,CARD_START,CARD_STAGGER,CARD_DURATION,CARD_COUNT,END,WATCHDOG,frameAt,cardAt};
 return;
}

function hex(ctx,x,y,r,angle,rounding=0){
 const p=Array.from({length:6},(_,i)=>[x+Math.cos(angle+i*Math.PI/3)*r,y+Math.sin(angle+i*Math.PI/3)*r]);
 ctx.beginPath();
 if(!rounding){ctx.moveTo(...p[0]);for(let i=1;i<6;i++)ctx.lineTo(...p[i]);ctx.closePath();return}
 const k=Math.min(.15,rounding/r);
 for(let i=0;i<6;i++){
  const [bx,by]=p[i],[ax,ay]=p[(i+5)%6],[cx,cy]=p[(i+1)%6];
  const u=bx+(ax-bx)*k,v=by+(ay-by)*k;
  if(i===0)ctx.moveTo(u,v);else ctx.lineTo(u,v);
  ctx.quadraticCurveTo(bx,by,bx+(cx-bx)*k,by+(cy-by)*k);
 }
 ctx.closePath();
}
function draw(ctx,w,h,t,f){
 const s=Math.min(h/486,w/600);
 ctx.clearRect(0,0,w,h);
 if(f.plate<1){
  ctx.globalAlpha=f.dim;ctx.fillStyle='#122238';ctx.fillRect(0,0,w,h);
  const shift=ramp(t,430,800);
  for(let i=0;i<HEXES.length;i++){
   const [x,y,r,a,color]=HEXES[i],lag=14*(i%4),k=ramp(t,35+lag,380+lag);
   if(!k)continue;
   const px=w*(x+(1-k)*(.5-x)*.39+(x-.5)*.10*shift);
   const py=h*(y+(1-k)*(.5-y)*.39+(y-.5)*.10*shift);
   hex(ctx,px,py,r*h*(.55+.45*k+.16*shift),a+(k-1)*.12,6*s);
   ctx.fillStyle='rgb('+color.join(',')+')';ctx.globalAlpha=.79*k;ctx.fill();
  }
  ctx.strokeStyle='#f9feff';ctx.lineWidth=2*s;
  for(let i=0;i<SPARKS.length;i++){
   const [x,y]=SPARKS[i],px=x*w,py=y*h,l=8*s;
   ctx.globalAlpha=.75*ramp(t,150+i*18,370+i*16);
   ctx.beginPath();ctx.moveTo(px-l,py);ctx.lineTo(px+l,py);ctx.moveTo(px,py-l);ctx.lineTo(px,py+l);ctx.stroke();
  }
 }
 if(f.plate>0){
  ctx.globalAlpha=f.plate;
  const grad=ctx.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#7eb4e7');grad.addColorStop(1,'#d2ecff');
  ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
  for(const [x,y,r,a,color] of CORNERS){hex(ctx,x*w,y*h,r*h,a);ctx.fillStyle=color;ctx.fill()}
 }
 if(f.crest>0){
  ctx.save();ctx.translate(w/2,h*.49);ctx.scale(s*f.crestX,s*f.crestX*f.crestY);
  ctx.strokeStyle='#f8feff';ctx.lineWidth=2;ctx.lineCap='round';ctx.lineJoin='round';
  ctx.globalAlpha=.40*f.crest;ctx.beginPath();ctx.arc(0,0,49,0,2*Math.PI);ctx.stroke();
  ctx.globalAlpha=.84*f.crest;hex(ctx,0,0,43,-Math.PI/2);ctx.stroke();
  ctx.globalAlpha=f.crest;ctx.lineWidth=7;ctx.beginPath();
  ctx.moveTo(-16,-19);ctx.lineTo(-16,7);ctx.quadraticCurveTo(-16,19,0,19);
  ctx.quadraticCurveTo(16,19,16,7);ctx.lineTo(16,-19);ctx.stroke();
  ctx.globalAlpha=.90*f.crest;ctx.fillStyle='#fff';ctx.beginPath();
  ctx.moveTo(0,-29);ctx.lineTo(3,-26);ctx.lineTo(0,-23);ctx.lineTo(-3,-26);ctx.closePath();ctx.fill();
  ctx.restore();
 }
 ctx.globalAlpha=1;
}

const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let active=null;
function play(change){
 if(active||document.hidden||reduced.matches)return null;
 const stage=document.createElement('canvas');
 let ctx;
 try{ctx=stage.getContext('2d',{alpha:true})}catch{return null}
 if(!ctx)return null;
 stage.className='astral-u-entrance';
 stage.setAttribute('aria-hidden','true');
 // Remain a pointer shield while the real cards finish, even after the plate has faded.
 stage.style.cssText='position:fixed;inset:0;width:100%;height:100%;display:block;z-index:var(--z-hexa);pointer-events:auto;touch-action:none;';
 let raf=null,timer=null,origin=null,rollout=null,lastFrame=null,swapped=false,done=false,held=false,menu=null,menuInert=false,buttons=[];
 let w=0,h=0,dpr=0,justResized=false;
 let resolve,reject;
 const result=new Promise((ok,no)=>{resolve=ok;reject=no});
 function setCards(ms){
  buttons.forEach(({b},i)=>{
   const state=cardAt(ms,i,h);
   // Individual translate avoids overwriting the existing touch-rebound transform.
   b.style.setProperty('translate','0 '+state.y.toFixed(3)+'px');
   b.style.setProperty('opacity',String(state.opacity));
  });
 }
 function swap(animate){
  if(swapped)return;
  swapped=true;change();
  if(!animate)return;
  menu=document.getElementById('terminalCards');
  if(!menu)return;
  menuInert=menu.hasAttribute('inert');menu.setAttribute('inert','');
  buttons=Array.from(menu.querySelectorAll('button')).slice(0,CARD_COUNT).map(b=>({
   b,styles:['translate','opacity'].map(key=>[key,b.style.getPropertyValue(key),b.style.getPropertyPriority(key)])
  }));
  setCards(0);
 }
 function size(){
  const nw=window.innerWidth,nh=window.innerHeight;
  // The plate contains large simple shapes; avoid a full-resolution double-DPR draw on 1440p phones.
  const ratio=Math.min(window.devicePixelRatio||1,1.5,1920/Math.max(nw,nh,1));
  justResized=nw!==w||nh!==h||ratio!==dpr;
  if(!justResized)return;
  w=nw;h=nh;dpr=ratio;stage.width=Math.max(1,Math.round(w*ratio));stage.height=Math.max(1,Math.round(h*ratio));
  ctx.setTransform(dpr,0,0,dpr,0,0);
 }
 function finish(error){
  if(done)return;
  done=true;active=null;
  if(timer!==null)clearTimeout(timer);
  if(raf!==null)cancelAnimationFrame(raf);
  document.removeEventListener('visibilitychange',visibility);
  reduced.removeEventListener?.('change',visibility);
  window.removeEventListener('pagehide',pagehide);
  stage.remove();
  if(menu&&!menuInert)menu.removeAttribute('inert');
  for(const {b,styles} of buttons)for(const [key,value,priority] of styles){
   if(value)b.style.setProperty(key,value,priority);else b.style.removeProperty(key);
  }
  try{swap(false)}catch(e){error=e}
  if(error)reject(error);else resolve();
 }
 function visibility(){if(document.hidden||reduced.matches)finish()}
 function pagehide(){finish()}
 function tick(now){
  if(done)return;
  if(document.hidden||reduced.matches){finish();return}
  if(origin===null)origin=now;
  let t=now-origin;
  // Keep each card's stagger visible after a slow background decode on entry.
  // This is strictly after the emblem timing; a dropped frame can't skip several card starts.
  if(t>=REVEAL_START){
   rollout=rollout===null?REVEAL_START:rollout+Math.min(CARD_STAGGER-1,Math.max(0,now-lastFrame));
   t=rollout;
  }
  lastFrame=now;
  const f=frameAt(t);
  try{
   size();
   if(f.swap){try{swap(true)}catch(e){finish(e);return}}
   if(!f.held||!held||justResized){
    if(f.stageAlpha>0)draw(ctx,w,h,t,f);
    stage.style.opacity=String(f.stageAlpha);
   }
   held=f.held;
   if(buttons.length)setCards(t);
   if(f.done){finish();return}
   raf=requestAnimationFrame(tick);
  }catch{finish()}
 }
 active={finish};document.body.append(stage);
 document.addEventListener('visibilitychange',visibility);
 reduced.addEventListener?.('change',visibility);
 window.addEventListener('pagehide',pagehide);
 timer=setTimeout(finish,WATCHDOG);raf=requestAnimationFrame(tick);
 return result;
}
window.AstralUEntrance=Object.freeze({play,finish(){if(!active)return false;active.finish();return true}});
})();
