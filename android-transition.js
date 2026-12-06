(()=>{const reduced=matchMedia('(prefers-reduced-motion: reduce)');let enabled=true;try{enabled=localStorage.getItem('astral_transition')!=='0'}catch{}const toggle=document.getElementById('transitionEnabled');toggle.checked=enabled;toggle.onchange=()=>{enabled=toggle.checked;try{localStorage.setItem('astral_transition',enabled?'1':'0')}catch{}};
const layer=document.createElement('div');layer.className='astral-transition';layer.hidden=true;layer.setAttribute('aria-hidden','true');const curtain=document.createElement('div');curtain.className='astral-curtain';const badge=document.createElement('img');badge.className='astral-transition-badge';badge.alt='';const label=document.createElement('span');label.className='astral-transition-label';label.hidden=true;label.style.display='none';curtain.append(badge,label);layer.append(curtain);document.body.append(layer);
const names={'角色档案':'archive','角色编辑':'edit','战斗能力':'combat','技能天赋':'skills','武器系统':'weapon','契约物':'contract','魔装系统':'gear','魔装总览':'gear','角色养成':'growth','世界记录':'world','数据管理':'data'};
const navigationBadges={'星辉大厅':'lobby','主页大厅':'lobby','角色':'character','背包':'backpack','武器系统':'weapon','武器':'weapon','契约物':'contract'};
const fallback='assets/landscape/astral-title-logo.png';const cache=new Map();
function preload(src){const i=new Image();i.src=src;const ready=i.decode().then(()=>true,()=>false);return {i,ready}}
for(const n of new Set(Object.values(names)))cache.set(n,preload('assets/interaction/'+n+'.png'));
const navCache=new Map();for(const n of new Set(Object.values(navigationBadges)))navCache.set(n,preload('assets/navigation/'+n+'.png'));
const logo=preload(fallback),art=preload('assets/interaction/curtain.png');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const paint=()=>Promise.race([new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))),wait(100)]);
async function render(section,change){
if(!enabled||reduced.matches||document.hidden){change();return}
if(!window.AstralHexaArt?.isReady())await Promise.race([window.AstralHexaArt?.ready()||Promise.resolve(null),wait(180)]);
if(!enabled||reduced.matches||document.hidden){change();return}
const hexa=window.AstralHexaMotion?.play(change);if(hexa){await hexa;return}if(!layer.animate){change();return}
const entry=navCache.get(navigationBadges[section||'星辉大厅'])||cache.get(names[section])||logo;
await Promise.race([Promise.all([entry.ready,art.ready]),wait(150)]);
badge.src=entry.i.complete&&entry.i.naturalWidth?entry.i.src:fallback;label.textContent=({'星辉大厅':'主页大厅','武器系统':'武器'})[section||'星辉大厅']||section;layer.classList.toggle('astral-transition-lobby',!section);
const tracks=[];let changed=false,interrupted=false;
const swap=()=>{if(!changed){changed=true;change()}};
function track(el,frames,opts){const a=el.animate(frames,{fill:'both',...opts});tracks.push(a);return a}
const done=a=>a.finished.catch(()=>{});
const interrupt=()=>{if(document.hidden){interrupted=true;tracks.forEach(a=>{try{a.finish()}catch{}})}};
try{
badge.style.opacity='0';label.style.opacity='0';layer.hidden=false;
document.addEventListener('visibilitychange',interrupt);
const enter=track(curtain,[{transform:'translate3d(108%,0,0)'},{transform:'translate3d(0,0,0)'}],{duration:500,easing:'cubic-bezier(.45,0,.2,1)'});
const bi=track(badge,[{opacity:0,transform:'translate3d(0,10px,0) scale(.84)'},{opacity:1,transform:'translate3d(0,0,0) scale(1)'}],{delay:330,duration:420,easing:'cubic-bezier(.16,1,.3,1)'});
const li=track(label,[{opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],{delay:400,duration:350,easing:'ease-out'});
await done(enter);swap();if(interrupted||document.hidden)return;await paint();await Promise.all([done(bi),done(li)]);if(interrupted||document.hidden)return;await wait(550);if(interrupted||document.hidden)return;
const bo=track(badge,[{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(1.08)'}],{duration:420,easing:'ease-in-out'});
const lo=track(label,[{opacity:1},{opacity:0}],{duration:340,easing:'ease-in-out'});
await Promise.all([done(bo),done(lo)]);if(interrupted||document.hidden)return;
const w=layer.clientWidth,h=layer.clientHeight;
const diamond=r=>{const x=w/2,y=h/2;return 'polygon(evenodd, 0px 0px, '+w+'px 0px, '+w+'px '+h+'px, 0px '+h+'px, 0px 0px, '+x+'px '+(y-r)+'px, '+(x+r)+'px '+y+'px, '+x+'px '+(y+r)+'px, '+(x-r)+'px '+y+'px, '+x+'px '+(y-r)+'px, 0px 0px)'};
const reveal=track(curtain,[{clipPath:diamond(0)},{clipPath:diamond((w+h)/2+4)}],{duration:1080,easing:'cubic-bezier(.35,0,.25,1)'});
await done(reveal);await paint();
}finally{layer.hidden=true;document.removeEventListener('visibilitychange',interrupt);tracks.forEach(a=>a.cancel());badge.style.opacity='';label.style.opacity='';swap()}
}
// Keep the same public run contract for all callers, with an independent global lock.
let running=false,queued=null;
async function run(section,change){
 if(typeof change!=='function')throw new TypeError('Missing page transition callback');
 if(running){return new Promise((resolve,reject)=>{if(queued)queued.resolve(false);queued={section,change,resolve,reject}})}
 running=true;
 try{await render(section,change);return true}
 finally{running=false;if(queued){const q=queued;queued=null;run(q.section,q.change).then(q.resolve,q.reject)}}
}
window.AstralTransition=Object.freeze({run,isBusy:()=>running,back:()=>{if(!running)return false;window.AstralHexaMotion?.finish();return true}});
})();