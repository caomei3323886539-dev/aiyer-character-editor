(()=>{
'use strict';
const title=document.getElementById('launchTitle'),enter=document.getElementById('launchEnter');
const status=document.getElementById('launchStatus'),lobby=document.getElementById('lobby');
lobby.inert=true;
title.dataset.phase='brand';
enter.disabled=true;
// pack_png.py rewrites this mapping to the bundled WebP files during staging.
const scenes=['title-god-valley','title-kroste','title-ithea','title-sadel','title-alankidum','title-troll','title-grut'].map(n=>'assets/landscape/'+n+'.png');
const labels=['神之谷','克罗斯特','伊忒亚','萨德尔','阿兰基德姆','特罗尔','格鲁特'];
const region=document.getElementById('launchRegion');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let front=document.getElementById('launchA'),back=document.getElementById('launchB');
let index=0,next=1,entering=false,prepareTimer,rotateTimer,generation=0;
region.textContent=labels[0];
front.classList.add('scene-visible');
const atmosphere=document.createElement('div');atmosphere.className='astral-atmosphere';atmosphere.setAttribute('aria-hidden','true');title.append(atmosphere);const palettes=[['#d9f8ff','star',14],['#cde8ff','star',9],['#f4f8bb','leaf',14],['#ffe1a2','dust',16],['#d8d6ff','star',12],['#ffe2bc','dust',12],['#ffd8e8','petal',14]];
function environment(i){atmosphere.replaceChildren();const [color,kind,count]=palettes[i];atmosphere.style.setProperty('--fx-color',color);for(let j=0;j<count;j++){const p=document.createElement('i');p.className='astral-fx '+kind;p.style.setProperty('--x',((j*37+i*13)%97)+'%');p.style.setProperty('--y',((j*53+i*7)%91)+'%');p.style.setProperty('--size',(2+j%4*2)+'px');p.style.setProperty('--duration',(8+j%7)+'s');p.style.setProperty('--delay',(-j*.83)+'s');p.style.setProperty('--drift',((j%2?1:-1)*(25+j*3))+'px');atmosphere.append(p)}}
const shots=[[1.02,1.12,-1,0,1,-1],[1.12,1.04,1,0,-1,0],[1.04,1.13,0,1,0,-1],[1.10,1.10,2,0,-2,0],[1.12,1.04,0,-1,0,0],[1.06,1.15,-1,1,1,-1],[1.10,1.06,-2,0,1,0]];const hold=4500,transition=0;
title.style.setProperty('--astral-scene-transition',transition+'ms');
function motion(img,i){img.getAnimations().filter(a=>a.id==='astral-camera').forEach(a=>a.cancel());if(reduced.matches)return;const [a,b,x,y,u,v]=shots[i];const camera=img.animate([{transform:'translate('+x+'%, '+y+'%) scale('+a+')'},{transform:'translate('+u+'%, '+v+'%) scale('+b+')'}],{duration:hold,easing:'cubic-bezier(.35,.1,.65,.9)',fill:'both'});camera.id='astral-camera'}
const loading=document.createElement('div');loading.id='astralLoading';loading.hidden=true;loading.innerHTML='<strong>正在初始化星界档案…</strong><small id="astralLoadDetail">加载标题资源</small><div class="astral-load-row"><div class="astral-load-track" role="progressbar" aria-label="资源加载进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="astral-load-fill"></div></div><span id="astralLoadPercent">0%</span></div>';title.append(loading);
const detail=loading.querySelector('small'),track=loading.querySelector('[role=progressbar]'),fill=loading.querySelector('.astral-load-fill'),percent=loading.querySelector('#astralLoadPercent');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function bounded(promise,ms){
 let timer;
 const timeout=new Promise((_,reject)=>{
  timer=setTimeout(()=>reject(Error('Image decode timeout')),ms);
 });
 return Promise.race([promise,timeout]).finally(()=>clearTimeout(timer));
}
function cancelMotion(img){
 img.getAnimations().filter(a=>a.id==='astral-camera').forEach(a=>a.cancel());
}
function onMotionPreference(){
 cancelMotion(front);
 if(!reduced.matches)motion(front,index);
}
function cancelRotation(){
 generation++;
 clearTimeout(prepareTimer);
 clearTimeout(rotateTimer);
}
function schedule(){
 cancelRotation();
 if(entering||document.hidden||title.dataset.phase!=='ready')return;
 const token=generation;
 // Decode straight into the back layer shortly before it becomes visible.
 prepareTimer=setTimeout(()=>{
  if(token!==generation)return;
  back.src=scenes[next];
  const decoded=bounded(back.decode(),4000).then(()=>true,()=>false);
  rotateTimer=setTimeout(async()=>{
   const ok=await decoded;
   if(token!==generation||document.hidden)return;
   if(ok){
    cancelMotion(front);
    front.classList.remove('scene-visible');
    back.classList.add('scene-visible');
    [front,back]=[back,front];
    index=next;
    region.textContent=labels[index];
    motion(front,index);
    environment(index);
   }
   back.removeAttribute('src');
   next=(next+1)%scenes.length;
   if(next===index)next=(next+1)%scenes.length;
   schedule();
  },1200);
 },hold-1200);
}
function visibility(){
 if(document.hidden)back.removeAttribute('src');
 atmosphere.classList.toggle('paused',document.hidden);
 schedule();
}
async function waitForLobby(){
 const cycle=window.AstralLobbyCycle;
 if(!cycle)return;
 const deadline=performance.now()+2500;
 while(!cycle.isReady()&&performance.now()<deadline&&!document.hidden)await wait(40);
}
enter.onclick=async()=>{
 if(entering||enter.disabled||title.dataset.phase!=='ready')return;
 entering=true;
 enter.hidden=true;
 enter.disabled=true;
 const tools=document.getElementById('astralTitleTools');
 if(tools)tools.hidden=true;
 title.dataset.phase='entering';
 atmosphere.classList.add('paused');
 cancelRotation();
 document.removeEventListener('visibilitychange',visibility);
 reduced.removeEventListener('change',onMotionPreference);
 back.removeAttribute('src');
 status.textContent='正在准备大厅…';
 window.AstralTitleMusic?.stop();
 await waitForLobby();
 status.textContent='';
 title.classList.add('leaving');
 if(!reduced.matches)await wait(850);
 cancelMotion(front);
 title.remove();
 front.removeAttribute('src');
 lobby.inert=false;
};

const brand=document.createElement('div');
brand.id='astralBrand';
const logo=new Image();
logo.alt='星界档案';
logo.src='assets/landscape/astral-title-logo.png';
brand.append(logo);
title.append(brand);
const parsed=document.readyState==='loading'
 ?new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true}))
 :Promise.resolve();
async function boot(){
 // Only the first illustration, shared logo and page scripts gate the title.
 // Remaining art and audio must never hold login or the update checks.
 let completed=0;
 const tasks=[bounded(logo.decode(),4000),bounded(front.decode(),4000),parsed];
 const ready=Promise.allSettled(tasks.map(task=>task.finally(()=>{
  const value=Math.round(++completed/tasks.length*100);
  fill.style.width=percent.textContent=value+'%';
  track.setAttribute('aria-valuenow',String(value));
  if(completed===2)detail.textContent='正在准备标题界面…';
 })));
 await wait(reduced.matches?0:800);
 brand.remove();
 if(completed<tasks.length){
  title.dataset.phase='loading';
  loading.hidden=false;
 }
 const [logoResult,sceneResult]=await ready;
 if(logoResult.status==='fulfilled'){
  const copy=title.querySelector('.launch-copy');
  logo.className='launch-logo';
  logo.alt='星界档案 · ASTRAL ARCHIVE';
  copy.prepend(logo);
  copy.classList.add('has-logo');
 }
 if(sceneResult.status==='rejected')console.warn('Astral title artwork',sceneResult.reason);
 loading.remove();
 title.dataset.phase='ready';
 enter.disabled=false;
 window.AstralAccountUI?.titleReady();
 window.AstralUpdateUI?.start();
 window.AstralTitleMusic?.ready();
 reduced.addEventListener('change',onMotionPreference);
 document.addEventListener('visibilitychange',visibility);
 environment(index);
 motion(front,index);
 visibility();
}
boot();
})();
