(()=>{const reduced=matchMedia('(prefers-reduced-motion: reduce)');let enabled=true;try{enabled=localStorage.getItem('astral_transition')!=='0'}catch{}const toggle=document.getElementById('transitionEnabled');toggle.checked=enabled;toggle.onchange=()=>{enabled=toggle.checked;try{localStorage.setItem('astral_transition',enabled?'1':'0')}catch{}};
const layer=document.createElement('div');layer.className='astral-transition';layer.hidden=true;layer.setAttribute('aria-hidden','true');const curtain=document.createElement('div');curtain.className='astral-curtain';const badge=document.createElement('img');badge.className='astral-transition-badge';badge.alt='';const label=document.createElement('span');label.className='astral-transition-label';curtain.append(badge,label);layer.append(curtain);const stream=document.createElement('div');stream.className='astral-data-stream';stream.hidden=true;const strips=Array.from({length:12},(_,i)=>{const strip=document.createElement('div');strip.className='astral-data-strip';strip.style.top=(i*100/12)+'%';const art=document.createElement('div');art.className='astral-data-art';art.style.top=(-i*100)+'%';strip.append(art);stream.append(strip);return strip});layer.prepend(stream);document.body.append(layer);
const names={'角色档案':'archive','角色编辑':'edit','战斗能力':'combat','技能天赋':'skills','武器系统':'weapon','契约物':'contract','魔装系统':'gear','魔装总览':'gear','角色养成':'growth','世界记录':'world','数据管理':'data'};
const fallback='assets/landscape/astral-title-logo.png';const cache=new Map();
function preload(src){const i=new Image();i.src=src;const ready=i.decode().then(()=>true,()=>false);return {i,ready}}
for(const n of new Set(Object.values(names)))cache.set(n,preload('assets/interaction/'+n+'.png'));
const logo=preload(fallback),art=preload('assets/interaction/curtain.png');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const paint=()=>Promise.race([new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))),wait(100)]);
window.AstralTransition={async run(section,change){
if(!enabled||reduced.matches||document.hidden||!layer.animate){change();return}
const entry=cache.get(names[section])||logo;
await Promise.race([Promise.all([entry.ready,art.ready]),wait(150)]);
badge.src=entry.i.complete&&entry.i.naturalWidth?entry.i.src:fallback;label.textContent=section||'星辉大厅';layer.classList.toggle('astral-transition-lobby',!section);
const tracks=[];let changed=false;
const swap=()=>{if(!changed){changed=true;change()}};
function track(el,frames,opts){const a=el.animate(frames,{fill:'both',...opts});tracks.push(a);return a}
const done=a=>a.finished.catch(()=>{});
const interrupt=()=>{if(document.hidden)tracks.forEach(a=>{try{a.finish()}catch{}})};
try{
badge.style.opacity='0';label.style.opacity='0';layer.hidden=false;
document.addEventListener('visibilitychange',interrupt);
const enter=track(curtain,[{transform:'translate3d(108%,0,0)'},{transform:'translate3d(0,0,0)'}],{duration:500,easing:'cubic-bezier(.45,0,.2,1)'});
const bi=track(badge,[{opacity:0,transform:'translate3d(0,10px,0) scale(.84)'},{opacity:1,transform:'translate3d(0,0,0) scale(1)'}],{delay:330,duration:420,easing:'cubic-bezier(.16,1,.3,1)'});
const li=track(label,[{opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],{delay:400,duration:350,easing:'ease-out'});
await done(enter);swap();await paint();await Promise.all([done(bi),done(li)]);await wait(550);
const bo=track(badge,[{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(1.08)'}],{duration:420,easing:'ease-in-out'});
const lo=track(label,[{opacity:1},{opacity:0}],{duration:340,easing:'ease-in-out'});
stream.hidden=false;curtain.style.background='none';const reveal=track(stream,[{opacity:1},{opacity:1}],{duration:900});const flows=strips.map((strip,i)=>track(strip,[{opacity:1,transform:'translate3d(0,0,0)'},{opacity:.85,transform:'translate3d('+(i%2?'-2':'2')+'%,0,0)',offset:.28},{opacity:0,transform:'translate3d('+(i%2?'-22':'22')+'%,0,0)'}],{delay:i*22,duration:658,easing:'cubic-bezier(.35,0,.25,1)'}));
await Promise.all([done(bo),done(lo),done(reveal),...flows.map(done)]);await paint();
}finally{layer.hidden=true;stream.hidden=true;curtain.style.background='';document.removeEventListener('visibilitychange',interrupt);tracks.forEach(a=>a.cancel());badge.style.opacity='';label.style.opacity='';swap()}
}};})();