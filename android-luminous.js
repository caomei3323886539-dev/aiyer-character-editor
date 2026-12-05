(()=>{'use strict';
const key='astral_luminous_enabled';let enabled=true;try{enabled=localStorage.getItem(key)!=='0'}catch{}
const toggle=document.getElementById('luminousEnabled');if(toggle){toggle.checked=enabled;toggle.addEventListener('change',()=>{enabled=toggle.checked;try{localStorage.setItem(key,enabled?'1':'0')}catch{}if(!enabled)clear()})}
const reduced=matchMedia('(prefers-reduced-motion: reduce)');const N=192;
const defaultProfile={ring:true,particles:3,maxActive:12};const quality=()=>window.AstralGraphics?.effectProfile()||defaultProfile;
function texture(kind){const c=document.createElement('canvas');c.width=c.height=N;const x=c.getContext('2d'),im=x.createImageData(N,N);for(let j=0;j<N;j++)for(let i=0;i<N;i++){const u=(i+.5-N/2)/(N/2),v=(j+.5-N/2)/(N/2),r=Math.hypot(u,v),a=Math.atan2(v,u);let z=0,white=0;
if(kind===0){z=Math.min(1,1.15*Math.exp(-r*r*9)+.55*Math.exp(-r*r*38));white=.65*Math.exp(-r*r*85)}
else if(kind===1){const rr=.61+.017*Math.sin(a*3+.8)+.012*Math.sin(a*7);const d=r-rr;const arc=.48+.52*Math.pow(.5+.5*Math.cos(a*2+.7),2);z=Math.min(1,arc*(1.05*Math.exp(-d*d/.0022)+.55*Math.exp(-d*d/.018)));white=.95*Math.exp(-d*d/.0012)}
else {const q=u*.82+v*.57,p=-u*.57+v*.82;z=.85*Math.exp(-q*q*9-p*p*100)+.15*Math.exp(-r*r*8);white=Math.exp(-q*q*18-p*p*160)}
const k=(j*N+i)*4;im.data[k]=Math.round(36+219*white);im.data[k+1]=Math.round(130+125*white);im.data[k+2]=255;im.data[k+3]=Math.round(255*Math.min(1,z)*Math.max(0,Math.min(1,(1-r)*9)))}x.putImageData(im,0,0);return c}
const tex=[texture(0),texture(1),texture(2)];let layer,ctx,w=0,h=0,dpr=1,raf=0,items=[];const pending=new Map();
function mount(){const dialog=document.querySelector('dialog[open]');const parent=dialog||document.body;if(!layer){layer=document.createElement('canvas');layer.setAttribute('aria-hidden','true');layer.style.cssText='position:fixed;inset:0;width:100vw;height:100dvh;pointer-events:none;z-index:2147483647;background:transparent;';ctx=layer.getContext('2d')}if(layer.parentNode!==parent){parent.append(layer);items=[]}resize()}
function resize(){if(!layer)return;const nw=innerWidth,nh=innerHeight,nd=Math.min(devicePixelRatio||1,2);if(nw===w&&nh===h&&nd===dpr)return;w=nw;h=nh;dpr=nd;layer.width=Math.round(w*dpr);layer.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0)}
function clear(){items=[];pending.clear();if(raf)cancelAnimationFrame(raf);raf=0;if(ctx)ctx.clearRect(0,0,w,h)}
function sprite(t,x,y,size,alpha,rot=0){if(alpha<=0)return;ctx.save();ctx.globalAlpha=Math.min(1,alpha);ctx.translate(x,y);ctx.rotate(rot);ctx.drawImage(tex[t],-size/2,-size/2,size,size);ctx.restore()}
function frame(now){raf=0;resize();ctx.clearRect(0,0,w,h);const q=quality();items=items.filter(f=>now-f.t<360);for(const f of items){const ms=now-f.t,p=Math.max(0,ms/360),e=1-Math.pow(1-p,2);sprite(0,f.x,f.y,32+12*e,Math.max(0,1-ms/145));if(q.ring)sprite(1,f.x,f.y,65+48*e,Math.min(1,(ms+25)/25)*Math.pow(1-p,.7),f.angle+p*.5);for(let i=0;i<q.particles;i++){const a=f.angle+i*2*Math.PI/q.particles;const rr=17+34*e;sprite(2,f.x+Math.cos(a)*rr,f.y+Math.sin(a)*rr,14+8*(1-p),Math.min(1,(ms+12)/30)*(1-p),a)}}if(items.length)raf=requestAnimationFrame(frame)}
function emit(x,y){if(!enabled||reduced.matches||document.hidden)return;mount();if(!ctx)return;items.push({x,y,t:performance.now(),angle:Math.random()*Math.PI*2});while(items.length>quality().maxActive)items.shift();if(!raf)raf=requestAnimationFrame(frame)}
document.addEventListener('pointerdown',e=>{if(e.button!==0||!enabled)return;pending.set(e.pointerId,{x:e.clientX,y:e.clientY});emit(e.clientX,e.clientY)},true);
document.addEventListener('pointermove',e=>{const p=pending.get(e.pointerId);if(p&&Math.hypot(e.clientX-p.x,e.clientY-p.y)>9)pending.delete(e.pointerId)},true);
document.addEventListener('pointerup',e=>{if(pending.has(e.pointerId)){pending.delete(e.pointerId)}},true);
document.addEventListener('pointercancel',e=>pending.delete(e.pointerId),true);document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()});window.addEventListener('resize',resize);window.AstralGraphics?.subscribe(()=>clear());reduced.addEventListener('change',()=>{if(reduced.matches)clear()});
})();