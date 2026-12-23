(function(){
 'use strict';
 const catalog=window.AstralOfficialCatalog;
 const backButton=document.getElementById('catalog-back');
 function parentHost(){
  try{if(window.parent!==window&&window.parent.location.origin===location.origin)return window.parent.AstralCatalogHost}catch{}
  return null;
 }
 // The Android build metadata is loaded by the lobby, not by this iframe.
 // Only inherit it from the same-origin Android host. The web catalog keeps its existing route.
 let installedCode=window.AstralBuildCode;
 if(location.origin==='https://appassets.androidplatform.net'&&parentHost()){
  const hostCode=window.parent.AstralBuildCode;
  if(Number.isSafeInteger(hostCode)&&hostCode>0)installedCode=hostCode;
 }
 const client=window.AstralAccountClient.create({buildCode:installedCode});
 function parentWallet(){try{if(parentHost()&&window.parent.AstralWallet)return window.parent.AstralWallet}catch{}return null}
 const api=parentWallet();
 const hudWallet=api&&{subscribe:api.subscribe,open(){if(parentHost()?.close())api.open()}};
 const stamina=parentHost()&&window.parent.AstralStamina;
 let detachStamina;
 const mountStamina=stamina&&(target=>{detachStamina=stamina.mount(target,()=>{if(parentHost()?.close())stamina.open()})});
 window.AstralFourChrome?.enhance(backButton.parentElement,()=>{if(!parentHost()?.toLobby?.())location.replace(location.hostname==='appassets.androidplatform.net'?'android-landscape.html':'index.html')},hudWallet,mountStamina);
 const catalogTitle=document.getElementById('catalog-title');
 if(catalogTitle&&typeof catalogTitle.querySelector==='function'&&!catalogTitle.querySelector('small')&&typeof document.createElement==='function'){
  const en=document.createElement('small');en.className='aum-title-en';en.textContent='CHARACTER PROFILE';catalogTitle.append(en);
 }

 const view=catalog.mount(document.getElementById('catalog'),{
  topControls:document.getElementById('catalog-top-controls'),
  load:()=>client.worldCatalog(),
  loadOwned:()=>parentHost()?.readOwnership()??{state:'guest'},
  growth:(...args)=>{
   if(!parentHost()||!window.parent.AstralAccountUI?.characterGrowth)throw Error('GROWTH_UNAVAILABLE');
   return window.parent.AstralAccountUI.characterGrowth(...args);
  },
  dimensions:(...args)=>{
   if(!parentHost()||!window.parent.AstralAccountUI?.characterDimensions)throw Error('DIM_UNAVAILABLE');
   return window.parent.AstralAccountUI.characterDimensions(...args);
  },
  actor:()=>parentHost()?window.parent.AstralAccountUI?.state()?.account?.user_id:null,
  onGrowth:()=>void api?.refresh(),
  loadArt:async asset=>catalog.verifiedPortrait(asset,{location}),
  onScreen:screen=>{document.body.dataset.screen=screen;const title=document.getElementById('catalog-title');if(title){if(title.childNodes?.[0])title.childNodes[0].textContent='角色档案';else title.textContent='角色档案'}backButton.setAttribute('aria-label',screen==='detail'?'返回角色列表':'返回大厅')}
 });
 backButton.onclick=()=>{
  if(view.back()||parentHost()?.close())return;
  let from;
  try{from=new URL(document.referrer)}catch{}
  if(from?.origin===location.origin&&history.length>1)history.back();
  else location.replace(location.hostname==='appassets.androidplatform.net'?'android-landscape.html':'index.html');
 };
 let activeActor=parentHost()?window.parent.AstralAccountUI?.state()?.account?.user_id:null;
 function accountChanged(){
  const next=parentHost()?window.parent.AstralAccountUI?.state()?.account?.user_id:null;
  if(next!==activeActor){activeActor=next;void view.refresh();}
 }
 if(parentHost())window.parent.addEventListener('astral-account-change',accountChanged);
 window.AstralCatalogPage=Object.freeze({back:view.back});
 window.addEventListener('pagehide',event=>{if(!event.persisted){detachStamina?.();if(parentHost())window.parent.removeEventListener('astral-account-change',accountChanged);view.destroy()}});
})();

