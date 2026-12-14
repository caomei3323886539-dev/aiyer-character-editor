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
const utility=document.createElement('div');utility.className='u-utilities';utility.setAttribute('aria-label','档案操作');menu.append(utility);t.append(menu);document.body.append(t);
const fileLabel=document.createElement('span');fileLabel.textContent='档案文件';utility.append(fileLabel);
const picker=document.createElement('input');picker.type='file';picker.accept='.json,application/json';picker.hidden=true;t.append(picker);
function enter(section){if(!active)return;return openWorkspace(section,true)}
picker.addEventListener('change',()=>{const f=picker.files[0];picker.value='';if(!f||!active||busy)return;if(f.size>20*1024*1024){window.AstralMessage.notice('档案文件不得超过 20 MB',{title:'导入失败'});return}window.AstralCharacterEditor.queueImport(f);enter('角色编辑')});
const exportDialog=document.createElement('dialog');exportDialog.setAttribute('aria-label','选择导出档案');exportDialog.style.cssText='width:min(520px,85vw);max-height:80dvh;padding:18px;border:1px solid #9abbe9;border-radius:16px;background:#f5faff;color:#183e81;box-shadow:0 10px 40px #244a8240';document.body.append(exportDialog);
function exportArchive(){
 const data=window.AstralArchiveStore.read(),list=data.list;
 exportDialog.replaceChildren();
 const heading=document.createElement('h2');heading.textContent='导出角色档案';exportDialog.append(heading);
 const select=document.createElement('select');select.setAttribute('aria-label','选择角色');select.style.cssText='display:block;width:100%;margin:10px 0;padding:8px';
 const names=c=>String((c.characterType==='companion'?c.companionProfile472?.name||c.name:c.name)||'未命名角色');
 list.forEach((c,i)=>select.add(new Option(names(c),String(i))));
 const selected=list.findIndex(c=>c.id===data.active);if(selected>=0)select.value=String(selected);
 const hint=document.createElement('p');hint.textContent=list.length?'导出已保存的单角色完整 JSON 档案。':'暂无已保存档案。';exportDialog.append(hint,select);window.AstralSelect.enhance(select,'导出角色');
 const download=document.createElement('button');download.type='button';download.textContent='导出 JSON';download.disabled=!list.length;
 download.onclick=async()=>{const c=list[Number(select.value)];if(!c)return;try{await window.AstralPortraitVault.restore(c)}catch(e){hint.textContent=e.message;return}const url=URL.createObjectURL(new Blob([JSON.stringify(c,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=names(c).replace(/[\\/:*?"<>|]/g,'_')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);exportDialog.close()};
 const cancel=document.createElement('button');cancel.type='button';cancel.className='astral-back-button';cancel.setAttribute('aria-label','返回');cancel.onclick=()=>exportDialog.close();exportDialog.append(download,cancel);exportDialog.showModal();
}
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
function releaseCard(b){if(!b.classList.contains('u-pressed'))return;b.classList.remove('u-pressed');b.classList.add('u-rebound')}
function bindCardFeedback(b){
 b.addEventListener('pointerdown',e=>{if(busy||!e.isPrimary||e.button!==0)return;b.classList.remove('u-rebound');b.classList.add('u-pressed')});
 b.addEventListener('pointerup',()=>releaseCard(b));
 for(const ev of ['pointercancel','pointerleave','lostpointercapture','blur'])b.addEventListener(ev,()=>{b.classList.remove('u-pressed','u-rebound')});
 b.addEventListener('animationend',e=>{if(e.animationName==='uCardRebound')b.classList.remove('u-rebound')});
}
const modules=[
 ['讨伐','hunt','讨伐'],['主线','story',null],['角色编辑','edit','角色编辑'],
 ['世界记录','world','世界记录'],['数据管理','data','数据管理'],
 ['导入',null,'角色编辑'],['导出',null,'角色编辑']
];
for(const [index,[title,art,section]] of modules.entries()){
 const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',title);
 if(index<3)b.classList.add('u-featured');
 if(title==='讨伐')b.classList.add('u-primary');
 if(title==='主线'){b.classList.add('u-story');b.setAttribute('aria-description','章节筹备中')}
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
  // Keep the file picker in the original user activation; never defer it.
  if(title==='导入'){picker.click();return}
  if(title==='导出'){exportArchive();return}
  if(title==='主线'){window.AstralMessage.notice('主线章节筹备中，暂未开放。',{title:'主线'});return}
  if(reducedMotion.matches){enter(section);return}
  busy=true;
  setTimeout(()=>{busy=false;if(active&&!document.hidden)enter(section)},180);
 };
 (art?cards:utility).append(b);
}
function show(){for(const b of menu.querySelectorAll('button'))b.classList.remove('u-pressed','u-rebound');active=true;t.hidden=false;document.body.classList.add('terminal-active')}
function hide(){window.AstralSelect?.close();for(const b of menu.querySelectorAll('button'))b.classList.remove('u-pressed','u-rebound');active=false;t.hidden=true;document.body.classList.remove('terminal-active');if(exportDialog.open)exportDialog.close()}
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
window.AstralTerminal={returnsToTerminal:()=>fromTerminal,clearReturn(){fromTerminal=false},beforeLobby(){if(fromTerminal){fromTerminal=false;show();return true}return false},beforeWorkspace(){if(active){fromTerminal=true;hide()}},back(){if(exportDialog.open){exportDialog.close();return true}if(window.AstralTransition?.isBusy())return true;if(!active)return false;toggle(false);return true}};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!exportDialog.open&&window.AstralTerminal.back())e.preventDefault()});
})();
