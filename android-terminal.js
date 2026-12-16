(()=>{
'use strict';
const t=$('terminal'),base='assets/terminal-atlas/';
let active=false,fromTerminal=false,busy=false;
t.className='terminal-v3';t.hidden=true;t.replaceChildren();
function image(src,fallback,cls){
 const im=new Image();im.alt='';im.className=cls||'';im.decoding='async';
 if(fallback) im.addEventListener('error',()=>{im.src=fallback},{once:true});
 im.src=src;return im;
}
t.append(image('assets/terminal-v3/u-workspace.png','assets/landscape/hall_bg_day.png','u-background'));
const portraitViewport=document.createElement('div');portraitViewport.className='u-portrait-viewport';portraitViewport.append(image('assets/terminal-v2/u-portrait.png',null,'u-person'));t.append(portraitViewport);
const bubble=document.createElement('p');bubble.className='u-readiness';bubble.textContent='舰载系统 U 已就位。';t.append(bubble);
const menu=document.createElement('div');menu.className='u-menu';menu.id='terminalCards';
const cards=document.createElement('div');cards.className='u-card-grid';menu.append(cards);
t.append(menu);document.body.append(t);
function enter(section){if(!active)return;return openWorkspace(section,true)}
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
function releaseCard(b){if(!b.classList.contains('u-pressed'))return;b.classList.remove('u-pressed');b.classList.add('u-rebound')}
function bindCardFeedback(b){
 b.addEventListener('pointerdown',e=>{if(busy||!e.isPrimary||e.button!==0)return;b.classList.remove('u-rebound');b.classList.add('u-pressed')});
 b.addEventListener('pointerup',()=>releaseCard(b));
 for(const ev of ['pointercancel','pointerleave','lostpointercapture','blur'])b.addEventListener(ev,()=>{b.classList.remove('u-pressed','u-rebound')});
 b.addEventListener('animationend',e=>{if(e.animationName==='uCardRebound')b.classList.remove('u-rebound')});
}
const prologue=document.createElement('dialog');
prologue.className='at-aal';
prologue.setAttribute('aria-labelledby','astralPrologueTitle');
const storyTitle=document.createElement('h2');
storyTitle.id='astralPrologueTitle';
const storyBody=document.createElement('p');
storyBody.setAttribute('role','status');
const storyClose=document.createElement('button');
storyClose.type='button';storyClose.className='at-aal-close';storyClose.textContent='关闭';
storyClose.onclick=()=>prologue.close();
const storyNext=document.createElement('button');
storyNext.type='button';storyNext.className='at-aal-action';storyNext.textContent='完成本节 · 150 EXP';
prologue.append(storyTitle,storyClose,storyBody,storyNext);
document.body.append(prologue);
const story=[
 ['抵达星辉大厅','星桥尽头，大厅的灯一盏盏亮起。U 在接待台唤醒了你的档案，登记完成后，你便可以开始阅读航行记录。'],
 ['星桥导航','U 展开星图，指出大厅与演练场之间的航路。先确认星桥的通行标记，再把导航数据写入你的个人档案。'],
 ['启航准备','星图校验完毕。U 将演练记录与招募指南同步到终端。完成启航准备后，你可以从大厅进入招募。']
];
let storyOwner=null,storyStep=0,storyRevision=0;
async function showStory(complete=false){
 const api=window.AstralAccountUI;
 const owner=api?.state()?.account?.user_id;
 if(complete&&owner!==storyOwner)return;
 const revision=++storyRevision;
 if(!prologue.open){storyTitle.textContent='序章 · 启航';prologue.showModal()}
 storyNext.hidden=true;
 storyBody.textContent=owner?'正在同步序章…':'登录后可完成序章并获得权限经验。';
 if(!owner)return;
 try{
  const result=complete?await api.accountLevel('story',storyStep+1):await api.accountLevel();
  if(revision!==storyRevision||api.state()?.account?.user_id!==owner||!prologue.open)return;
  storyOwner=owner;storyStep=result.storyStep;
  if(complete)void window.AstralAccountLevel?.refresh();
  if(storyStep===story.length){
   storyTitle.textContent='序章 · 已完成';
   storyBody.textContent='三节启航记录已完成。可在大厅账号栏领取已解锁的升级货币。';
   return;
  }
  const [label,body]=story[storyStep];
  storyTitle.textContent='序章 '+(storyStep+1)+' / '+story.length+' · '+label;
  storyBody.textContent=body;
  storyNext.hidden=false;
 }catch{
  if(revision!==storyRevision)return;
  storyBody.textContent='序章同步失败，请关闭后重新打开。';
 }
}
storyNext.onclick=()=>void showStory(true);
prologue.addEventListener('close',()=>{storyRevision++;storyOwner=null});
window.addEventListener('astral-account-change',()=>{if(prologue.open)prologue.close()});
const modules=[
 ['讨伐','hunt','讨伐'],['主线','story',null],
 ['世界记录','world','世界记录']
];
for(const [index,[title,art,section]] of modules.entries()){
 const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',title);
 if(index<2)b.classList.add('u-featured');else b.style.gridColumn='1 / -1';
 if(title==='讨伐')b.classList.add('u-primary');
 if(title==='主线')b.classList.add('u-story');
 const face=document.createElement('span');face.className='u-face';
 if(art){
  const im=image(base+art+'.png');
  im.addEventListener('error',()=>im.remove(),{once:true});
  face.append(im);
 }
 const label=document.createElement('span');label.className='u-label';label.textContent=title;label.setAttribute('aria-hidden','true');face.append(label);b.append(face);
 bindCardFeedback(b);
 b.onclick=()=>{if(busy||!active||window.AstralTransition?.isBusy())return;
  b.classList.remove('u-pressed');b.classList.add('u-rebound');
  if(title==='主线'){void showStory();return}
  if(reducedMotion.matches){enter(section);return}
  busy=true;
  setTimeout(()=>{busy=false;if(active&&!document.hidden)enter(section)},180);
 };
 cards.append(b);
}
function show(){for(const b of menu.querySelectorAll('button'))b.classList.remove('u-pressed','u-rebound');active=true;t.hidden=false;document.body.classList.add('terminal-active')}
function hide(){window.AstralSelect?.close();for(const b of menu.querySelectorAll('button'))b.classList.remove('u-pressed','u-rebound');active=false;t.hidden=true;document.body.classList.remove('terminal-active')}
async function toggle(open){if(busy||window.AstralTransition?.isBusy()||open===active)return;busy=true;try{const change=open?show:hide;if(window.AstralTransition)await window.AstralTransition.run(open?'U终端':null,change);else change()}finally{busy=false}}
const closeTerminal=()=>toggle(false);
function mountChrome(){
 if(window.AstralFourChrome?.mount){
  window.AstralFourChrome.mount(t,{title:'U 终端',back:closeTerminal,home:closeTerminal});
  return;
 }
 const header=document.createElement('div');header.className='u-header-fallback';
 const back=document.createElement('button');back.id='terminalBack';back.type='button';back.className='astral-back-button';back.setAttribute('aria-label','返回');back.onclick=closeTerminal;
 const heading=document.createElement('strong');heading.textContent='U 终端';header.append(back,heading);t.append(header);
}
mountChrome();
$('terminalOpen').onclick=()=>toggle(true);
window.AstralTerminal={returnsToTerminal:()=>fromTerminal,clearReturn(){fromTerminal=false},beforeLobby(){if(fromTerminal){fromTerminal=false;show();return true}return false},beforeWorkspace(){if(active){fromTerminal=true;hide()}},back(){if(window.AstralTransition?.isBusy())return true;if(!active)return false;toggle(false);return true}};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!prologue.open&&window.AstralTerminal.back())e.preventDefault()});
})();
