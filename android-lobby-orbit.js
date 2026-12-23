/* Reference 98331: each feature still uses real routing and independent art. */
(()=>{
 'use strict';
 const lobby=document.getElementById('lobby'),nav=document.getElementById('nav');
 const base='assets/lobby-suntrack/',navArt='assets/ui-master/icons/',legacyNavArt='assets/lobby-startrack-nav/';
 const navIcons={'角色':'icon-character','背包':'icon-backpack','武器系统':'icon-weapon','契约物':'icon-contract','招募':'icon-recruit'};
 const legacyNavIcons={'角色':'01-character','背包':'02-backpack','武器系统':'03-weapon','契约物':'04-contract','招募':'05-recruit','U 终端':'06-u-terminal'};
 lobby.classList.add('four-lobby');
 lobby.append(nav);
 function pic(parent,src){const im=new Image();im.alt='';im.draggable=false;im.src=src;parent.prepend(im);return im}
 function make(parent,label,fn,cls,art){
  const b=document.createElement('button');b.type='button';b.className=cls;b.setAttribute('aria-label',label);b.onclick=fn;
  if(art)pic(b,art);parent.append(b);return b
 }
 const hiddenHome=nav.querySelector('[data-section="星辉大厅"]');if(hiddenHome)hiddenHome.hidden=true;
 for(const b of nav.querySelectorAll('[data-section]')){const icon=navIcons[b.dataset.section];if(icon){if(b.dataset.section==='契约物')b.textContent='契约';b.classList.add('four-nav-item');pic(b,navArt+icon+'.png')}}
 const terminal=document.getElementById('terminalOpen');terminal.classList.add('four-nav-item');pic(terminal,navArt+'icon-u-terminal.png');
 void legacyNavArt;void legacyNavIcons;void 'assets/lobby-startrack-nav/06-u-terminal.png';
 nav.append(terminal); // Keep DOM, keyboard focus, art, and action in the same order.
 const restore=make(lobby,'显示大厅界面',()=>setClean(false),'four-button four-restore');pic(restore,base+'four-view.png').className='four-icon';restore.hidden=true;
 function setClean(on){lobby.classList.toggle('four-clean',on);restore.hidden=!on;(on?restore:document.getElementById('settings')).focus({preventScroll:true})}
 document.getElementById('hideLobbyUI').onclick=()=>{document.getElementById('dialog').close();setClean(true)};
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&lobby.classList.contains('four-clean'))setClean(false)});
 // Lobby browsing only: the recruit page still governs pool availability.
 const CAROUSEL_MS=5000;
 const pools=[
  {tab:'limitedTab',label:'限定招募：自天穹之上的神女之音',art:'limited-slaytia.png'},
  {tab:'letterTab',label:'限定招募：月下秘卷的灵魂回响',art:'limited-felicia.png'},
  {tab:'regularTab',label:'常驻招募：群星来信',art:'regular-stars.png'}
 ];
 let active=0,timer=null,suspended=false;
 const carousel=make(lobby,pools[0].label,()=>window.AstralRecruit?.openFromNav(pools[active].tab),'four-recruit-carousel');
 carousel.hidden=true;
 const viewport=document.createElement('span');
 viewport.className='four-recruit-viewport';
 carousel.append(viewport);
 const slides=pools.map(pool=>pic(viewport,'assets/lobby-recruit-carousel/'+pool.art));
 const ready=im=>im.complete&&im.naturalWidth>0;
 function selectPool(index,slideLeft=false){
  const previous=active;
  active=index;
  carousel.dataset.pool=pools[index].tab;
  carousel.setAttribute('aria-label',pools[index].label);
  const animate=slideLeft&&previous!==index;
  slides.forEach((im,i)=>{
   im.classList.toggle('is-current',i===index);
   im.classList.toggle('is-entering',animate&&i===index);
   im.classList.toggle('is-leaving',animate&&i===previous);
  });
 }
 function canRotate(){
  return !suspended&&!document.hidden&&!lobby.hidden&&!lobby.inert&&!lobby.classList.contains('four-clean')&&
   !document.body.classList.contains('terminal-active')&&!document.getElementById('androidRecruitPage')?.open&&
   slides.every(im=>im.complete)&&slides.filter(ready).length>1;
 }
 function resetTimer(){
  if(timer!==null){clearTimeout(timer);timer=null}
  if(canRotate())timer=setTimeout(()=>{
   timer=null;
   if(canRotate()){
    let next=(active+1)%pools.length;
    while(!ready(slides[next]))next=(next+1)%pools.length;
    selectPool(next,true);
   }
   resetTimer();
  },CAROUSEL_MS);
 }
 function refreshArt(){
  if(!ready(slides[active])&&!slides[active].complete){carousel.hidden=true;resetTimer();return;}
  carousel.hidden=!slides.some(ready);
  if(!ready(slides[active])){
   const fallback=slides.findIndex(ready);
   if(fallback!==-1)selectPool(fallback);
  }
  resetTimer();
 }
 selectPool(0);
 slides.forEach(im=>{im.addEventListener('load',refreshArt);im.addEventListener('error',refreshArt)});
 const observer=new MutationObserver(resetTimer);
 observer.observe(lobby,{attributes:true,attributeFilter:['hidden','inert','class']});
 observer.observe(document.body,{attributes:true,attributeFilter:['class']});
 const recruit=document.getElementById('androidRecruitPage');
 if(recruit)observer.observe(recruit,{attributes:true,attributeFilter:['open']});
 document.addEventListener('visibilitychange',resetTimer);
 window.addEventListener('pagehide',()=>{suspended=true;resetTimer()});
 window.addEventListener('pageshow',()=>{suspended=false;resetTimer()});
 refreshArt();
 const showcase=document.createElement('img');
 showcase.id='lobbyShowcase';showcase.alt='';showcase.draggable=false;
 showcase.src='resource-updates/295/2/assets/character/official/CHR-900001/r2/portrait.png';
 lobby.append(showcase);
 const portrait=document.getElementById('portrait');
 const syncShowcase=()=>{showcase.hidden=!portrait.hidden};
 new MutationObserver(syncShowcase).observe(portrait,{attributes:true,attributeFilter:['hidden','src']});
 syncShowcase();
 const actions=document.createElement('div');actions.className='aum-lobby-actions';
 const recruitCta=document.createElement('button');recruitCta.type='button';recruitCta.className='aum-lobby-recruit';
 recruitCta.setAttribute('aria-label','招募');
 recruitCta.innerHTML='<img src="assets/ui-master/icons/icon-recruit.png" alt=""><span><b>招募</b><small>RECRUIT</small></span><i>UP</i>';
 recruitCta.onclick=()=>document.getElementById('recruitOpen')?.click();
 const terminalCta=document.createElement('button');terminalCta.type='button';terminalCta.className='aum-lobby-terminal';
 terminalCta.setAttribute('aria-label','U 终端');
 terminalCta.innerHTML='<span><b>U 终端</b><small>出击 · 玩法入口</small></span>';
 terminalCta.onclick=()=>document.getElementById('terminalOpen')?.click();
 actions.append(recruitCta,terminalCta);lobby.append(actions);
})();
