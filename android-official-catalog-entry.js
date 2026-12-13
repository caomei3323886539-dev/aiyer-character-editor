/* Keep the current Android account session and lobby in the parent WebView. */
(()=>{
 'use strict';
 const dialog=document.createElement('dialog');
 dialog.id='androidOfficialCatalog';
 dialog.setAttribute('aria-label','全服官方图鉴');
 dialog.style.cssText='position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;border:0;margin:0;padding:0;overflow:hidden;background:#e9f2ff';
 document.body.append(dialog);
 let frame,launcher,epoch=0;
 function close(){
  if(!dialog.open)return false;
  epoch++;dialog.close();frame?.remove();frame=null;launcher?.focus({preventScroll:true});launcher=null;return true;
 }
 function back(){
  if(!dialog.open)return false;
  if(frame?.contentWindow?.AstralCatalogPage?.back())return true;
  return close();
 }
 function mount(onReady){
  epoch++;launcher=document.activeElement;frame=document.createElement('iframe');
  frame.title='星界档案 · 官方图鉴';frame.style.cssText='display:block;border:0;width:100%;height:100%';
  const page=frame;
  page.dataset.astralReady='false';
  page.addEventListener('load',()=>{page.dataset.astralReady='true'},{once:true});
  if(onReady)frame.addEventListener('load',onReady,{once:true});
  frame.src='astral-official-catalog.html';dialog.append(frame);dialog.showModal();return frame;
 }
 async function readOwnership(){
  if(!dialog.open)return {state:'unavailable'};
  const revision=epoch;const value=await window.AstralAccountUI?.readCatalogOwnership?.();
  return dialog.open&&epoch===revision?value??{state:'guest'}:{state:'unavailable'};
 }
 async function openSlaytia(){
  const token=epoch,account=window.AstralAccountUI?.state()?.account?.user_id
  if(!account||!dialog.open||!window.openSlaytiaMemory)return false
  const verify=async()=>{
   const v=await readOwnership()
   return token===epoch&&dialog.open&&account===window.AstralAccountUI?.state()?.account?.user_id&&v.state==='ready'&&v.rows?.some(r=>r.character_id==='CHR-900001'&&Number.isInteger(r.level)&&r.level>=1&&r.level<=90)
  }
  try{return await window.openSlaytiaMemory(verify)}catch{return false}
 }
 window.addEventListener('astral-account-change',()=>{if(dialog.open){window.nightDialog?.close();close()}})
 function open(){return dialog.open||window.AstralTransition?.isBusy()?false:!!mount()}
 function openFromNav(){return window.AstralTransition?.openModal('角色',dialog,mount)??open()}
 dialog.addEventListener('cancel',e=>{e.preventDefault();back()});
 function openLocal(){if(!close())return;openWorkspace('角色')}
 window.AstralCatalogHost=Object.freeze({open,openFromNav,close,back,openSlaytia,readOwnership,openLocal,toLobby(){if(!close())return false;if(!document.getElementById('work').hidden)openWorkspace(null);return true}});
})();
