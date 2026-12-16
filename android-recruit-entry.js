/* Independent recruit page in a full-screen modal, so Back preserves the live lobby.
   The Web entry continues to use the standalone page directly. */
(()=>{
 'use strict';
 const launcher=document.getElementById('recruitOpen');
 if(!launcher)return;
 const overlay=document.createElement('dialog');
 overlay.id='androidRecruitPage';
 overlay.setAttribute('aria-label','招募');
 overlay.style.cssText='position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;border:0;margin:0;padding:0;overflow:hidden;background:#e9f2ff';
 document.body.append(overlay);
 let frame=null;
 function close(){
  if(!overlay.open)return false;
  frame?.contentWindow?.AstralRecruit?.dispose?.();
  overlay.close();frame?.remove();frame=null;launcher.focus({preventScroll:true});return true;
 }
 function back(){
  if(!overlay.open)return false;
  if(frame?.contentWindow?.AstralRecruit?.back())return true;
  return close();
 }
 function mount(onReady,pool){
  frame=document.createElement('iframe');frame.title='星界档案 · 招募';
  frame.style.cssText='display:block;border:0;width:100%;height:100%;background:#e9f2ff';
  const page=frame;
  page.dataset.astralReady='false';
  page.addEventListener('load',()=>{page.dataset.astralReady='true'},{once:true});
  if(onReady)frame.addEventListener('load',onReady,{once:true});
  frame.src='astral-recruit.html';
  if(['limitedTab','letterTab','regularTab'].includes(pool))frame.src+='#'+pool;
  overlay.append(frame);overlay.showModal();return frame;
 }
 function open(){if(window.AstralAccountLevel?.allows('招募')===false)return false;return overlay.open||window.AstralTransition?.isBusy()?false:!!mount()}
 function openFromNav(pool){
  if(window.AstralAccountLevel?.allows('招募')===false)return false;
  if(pool){
   const show=done=>mount(done,pool);
   return window.AstralTransition?.openModal('招募',overlay,show)??(!overlay.open&&!!show());
  }
  return window.AstralTransition?.openModal('招募',overlay,mount)??open()}
 overlay.addEventListener('cancel',e=>{e.preventDefault();back()});
 window.AstralRecruit=Object.freeze({open,openFromNav,close,back});
})();
