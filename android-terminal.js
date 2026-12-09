(()=>{
'use strict';
const t=$('terminal'),base='assets/terminal-v3/',legacy='assets/terminal-v2/';
let active=false,fromTerminal=false,busy=false;
const style=document.createElement('style');
style.textContent=`
#terminal.terminal-v3{position:fixed!important;inset:0!important;width:100vw!important;height:100dvh!important;max-width:none!important;max-height:none!important;aspect-ratio:auto!important;transform:none!important;opacity:1!important;z-index:90!important;display:block;overflow:hidden;isolation:isolate;border:0!important;border-radius:0!important;background:#d7eaff!important;transition:none!important}
#terminal.terminal-v3::before,#terminal.terminal-v3::after{content:none!important;display:none!important}
#terminal.terminal-v3[hidden]{display:none!important}
body.terminal-active #nav{visibility:hidden!important;pointer-events:none!important}
#terminal.terminal-v3 .u-background{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center;z-index:0;pointer-events:none}
/* Close-up composition: preserve the original full-body artwork and crop at the viewport. */
#terminal.terminal-v3 .u-portrait-viewport{position:absolute;left:0;top:0;bottom:0;width:46%;overflow:hidden;pointer-events:none;z-index:1}
#terminal.terminal-v3 .u-person{position:absolute;left:46%;top:6.5dvh;bottom:auto;width:auto!important;height:220dvh!important;max-width:none!important;max-height:none!important;object-fit:contain;transform:translateX(-50%);pointer-events:none;display:block}
#terminal.terminal-v3 .u-header{position:absolute;left:max(1.7%,env(safe-area-inset-left));top:max(3.5%,env(safe-area-inset-top));min-height:var(--astral-back-size);display:flex;align-items:center;gap:.65em;z-index:3;color:#183e81;font-size:clamp(13px,3.4dvh,28px);font-weight:800;background:#f4f9ffeb;border-radius:999px;padding-right:1.2em;box-shadow:0 1px 3px #397bc331}
#terminal.terminal-v3 button{appearance:none;-webkit-appearance:none;box-sizing:border-box;border:0!important;background:transparent;box-shadow:none!important;cursor:pointer;touch-action:manipulation;margin:0!important;padding:0!important;min-width:0!important;min-height:0!important;-webkit-tap-highlight-color:transparent;transition:filter 140ms ease,transform 140ms ease}
#terminal.terminal-v3 button:active{transform:scale(.975);filter:brightness(1.1)}
#terminal.terminal-v3 button:focus-visible{outline:2px solid #386fdf;outline-offset:2px}
#terminal.terminal-v3 #terminalCards{position:absolute!important;right:max(3.6%,env(safe-area-inset-right));top:48.7%;left:auto!important;bottom:auto!important;width:min(56vw,105dvh);height:auto!important;transform:translateY(-50%);display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:auto auto auto auto;gap:1.8dvh 1vw;align-items:start;justify-items:stretch;min-height:0;overflow:visible!important;padding:0!important;z-index:2}
#terminal.terminal-v3 #terminalCards button{position:relative!important;display:block!important;flex:none!important;width:100%!important;height:auto!important;aspect-ratio:2.53/1!important;overflow:hidden!important;border-radius:0!important;animation:none!important;text-align:left;isolation:isolate}
/* Elastic touch response only on the five menu cards. */
#terminal.terminal-v3 #terminalCards button{transform-origin:center;transition:transform 85ms cubic-bezier(.2,.8,.2,1),filter 85ms ease}
#terminal.terminal-v3 #terminalCards button.u-pressed,#terminal.terminal-v3 #terminalCards button:active{transform:scale(.93);filter:brightness(1.09)}
#terminal.terminal-v3 #terminalCards button.u-rebound{animation:uCardRebound 210ms cubic-bezier(.2,.7,.25,1) both!important}
@keyframes uCardRebound{0%{transform:scale(.93);filter:brightness(1.09)}57%{transform:scale(1.025);filter:brightness(1.04)}100%{transform:scale(1);filter:brightness(1)}}
@media(prefers-reduced-motion:reduce){#terminal.terminal-v3 #terminalCards button.u-rebound{animation:none!important}#terminal.terminal-v3 #terminalCards button.u-pressed,#terminal.terminal-v3 #terminalCards button:active{transform:none;filter:brightness(1.08)}}
#terminal.terminal-v3 #terminalCards button:first-child{grid-column:1/-1;aspect-ratio:949/206!important}
#terminal.terminal-v3 #terminalCards button img{position:absolute!important;inset:0!important;display:block;width:100%!important;height:100%!important;object-fit:contain!important;pointer-events:none}
#terminal.terminal-v3 #terminalCards button.is-fallback img{object-fit:cover!important}
#terminal.terminal-v3 #terminalCards button.is-fallback{border-radius:10px!important;background:#e4f0ff!important}
#terminal.terminal-v3 #terminalCards button .u-label{position:absolute!important;left:5%!important;right:5%!important;bottom:7%!important;margin:0!important;white-space:nowrap;font-size:clamp(11px,3.2dvh,24px)!important;font-weight:800;color:#183e81;text-shadow:0 0 3px white,0 0 7px white;display:none!important}
#terminal.terminal-v3 #terminalCards button.is-fallback .u-label{display:block!important}
@media(orientation:portrait){#terminal.terminal-v3 .u-portrait-viewport{width:40%}#terminal.terminal-v3 .u-person{left:50%;top:12dvh;height:190dvh!important}#terminal.terminal-v3 #terminalCards{right:3%;width:60vw;top:55%;gap:1dvh 1vw}#terminal.terminal-v3 .u-header{font-size:clamp(12px,2.4dvh,22px)}}
@media(prefers-reduced-motion:reduce){#terminal.terminal-v3 button{transition:none!important}}
`;
document.head.append(style);
t.className='terminal-v3';t.hidden=true;t.replaceChildren();
function image(src,fallback,cls){
 const im=new Image();im.alt='';im.className=cls||'';im.decoding='async';
 if(fallback) im.addEventListener('error',()=>{im.src=fallback},{once:true});
 im.src=src;return im;
}
t.append(image(base+'u-workspace.png','assets/landscape/hall_bg_day.png','u-background'));
const portraitViewport=document.createElement('div');portraitViewport.className='u-portrait-viewport';portraitViewport.append(image(legacy+'u-portrait.png',null,'u-person'));t.append(portraitViewport);
const header=document.createElement('div');header.className='u-header';
const back=document.createElement('button');back.id='terminalBack';back.type='button';back.className='u-back astral-back-button';back.setAttribute('aria-label','返回');
const heading=document.createElement('strong');heading.textContent='U终端';header.append(back,heading);t.append(header);
const cards=document.createElement('div');cards.id='terminalCards';t.append(cards);document.body.append(t);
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
 download.onclick=()=>{const c=list[Number(select.value)];if(!c)return;const url=URL.createObjectURL(new Blob([JSON.stringify(c,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=names(c).replace(/[\\/:*?"<>|]/g,'_')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);exportDialog.close()};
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
const modules=[['角色编辑','character-edit','角色编辑'],['世界记录','world-record','世界记录'],['数据管理','data-management','数据管理'],['导入','archive-import','角色编辑'],['导出','archive-export','角色编辑']];
for(const [title,art,section] of modules){
 const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',title);
 const im=new Image();im.alt='';im.decoding='async';
 im.addEventListener('error',()=>{b.classList.add('is-fallback');im.src=legacy+art+'.png'},{once:true});
 im.src=base+art+'.png';
 const label=document.createElement('span');label.className='u-label';label.textContent=title;label.setAttribute('aria-hidden','true');b.append(im,label);
 bindCardFeedback(b);
 b.onclick=()=>{if(busy||!active||window.AstralTransition?.isBusy())return;
  b.classList.remove('u-pressed');b.classList.add('u-rebound');
  // Keep the file picker in the original user activation; never defer it.
  if(title==='导入'){picker.click();return}
  if(title==='导出'){exportArchive();return}
  if(reducedMotion.matches){enter(section);return}
  busy=true;
  setTimeout(()=>{busy=false;if(active&&!document.hidden)enter(section)},180);
 };
 cards.append(b);
}
const hunt=document.createElement('button');hunt.type='button';hunt.className='is-fallback';hunt.setAttribute('aria-label','讨伐');hunt.style.cssText='background:#e4f0ff!important;border:1px solid #88b5db!important;border-radius:9px!important;grid-column:1/-1;aspect-ratio:6/1!important;color:#183e81;font-weight:800;font-size:clamp(13px,3.2dvh,24px)';hunt.textContent='讨伐 · 模拟作战';bindCardFeedback(hunt);hunt.onclick=()=>{if(!busy&&active&&!window.AstralTransition?.isBusy())enter('讨伐')};cards.append(hunt);
function show(){for(const b of cards.querySelectorAll('button'))b.classList.remove('u-pressed','u-rebound');active=true;t.hidden=false;document.body.classList.add('terminal-active')}
function hide(){window.AstralSelect?.close();for(const b of cards.querySelectorAll('button'))b.classList.remove('u-pressed','u-rebound');active=false;t.hidden=true;document.body.classList.remove('terminal-active');if(exportDialog.open)exportDialog.close()}
async function toggle(open){if(busy||window.AstralTransition?.isBusy()||open===active)return;busy=true;try{const change=open?show:hide;if(window.AstralTransition)await window.AstralTransition.run(open?'U终端':null,change);else change()}finally{busy=false}}
$('terminalOpen').onclick=()=>toggle(true);back.onclick=()=>toggle(false);
window.AstralTerminal={returnsToTerminal:()=>fromTerminal,beforeLobby(){if(fromTerminal){fromTerminal=false;show();return true}return false},beforeWorkspace(){if(active){fromTerminal=true;hide()}},back(){if(exportDialog.open){exportDialog.close();return true}if(window.AstralTransition?.isBusy())return true;if(!active)return false;toggle(false);return true}};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!exportDialog.open&&window.AstralTerminal.back())e.preventDefault()});
})();
