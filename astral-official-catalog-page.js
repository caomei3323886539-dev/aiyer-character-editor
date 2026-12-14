(function(){
 'use strict';
 const client=window.AstralAccountClient.create();
 const catalog=window.AstralOfficialCatalog;
 const backButton=document.getElementById('catalog-back');
 function parentHost(){
  try{if(window.parent!==window&&window.parent.location.origin===location.origin)return window.parent.AstralCatalogHost}catch{}
  return null;
 }
 function parentWallet(){try{if(parentHost()&&window.parent.AstralWallet)return window.parent.AstralWallet}catch{}return null}
 const api=parentWallet();
 const hudWallet=api&&{subscribe:api.subscribe,open(){if(parentHost()?.close())api.open()}};
 window.AstralFourChrome?.enhance(backButton.parentElement,()=>{if(!parentHost()?.toLobby?.())location.replace('index.html')},hudWallet);
 window.AstralSystemUI.title(document.getElementById('catalog-title'),'character');
 const local=document.getElementById('catalog-local');local.hidden=!parentHost();local.onclick=()=>parentHost()?.openLocal();

 const view=catalog.mount(document.getElementById('catalog'),{
  topControls:document.getElementById('catalog-top-controls'),
  load:()=>client.worldCatalog(),
  loadOwned:()=>parentHost()?.readOwnership()??{state:'guest'},
  loadArt:async asset=>{
   const android=location.hostname==='appassets.androidplatform.net';
   const pinned=/^assets\/character\/official\/CHR-900001\/r1\/(avatar|portrait)\.png$/.test(asset?.path);
   if(android&&pinned){
    try{return await catalog.verifiedPortrait(asset)}catch{/* always verify before using the public fallback */}
   }
   try{return await catalog.verifiedPortrait(asset,{fetcher:(path,init)=>fetch(catalog.assetLocation(path,location),init)})}
   catch(error){
    if(!pinned)throw error;
    const base='https://raw.githubusercontent.com/caomei3323886539-dev/aiyer-character-editor/fa3a1e98f0d8bf091ed6ba37c021c75e612c65f0/resource-updates/231/2/';
    return catalog.verifiedPortrait(asset,{fetcher:(path,init)=>fetch(new URL(path,base),init)});
   }
  },
  onScreen:screen=>{document.body.dataset.screen=screen;document.getElementById('catalog-title').lastChild.textContent=screen==='detail'?'角色详情':'角色';local.hidden=screen==='detail'||!parentHost();backButton.setAttribute('aria-label',screen==='detail'?'返回图鉴':'返回角色列表')}
 });
 backButton.onclick=()=>{
  if(view.back()||parentHost()?.close())return;
  let from;
  try{from=new URL(document.referrer)}catch{}
  if(from?.origin===location.origin&&history.length>1)history.back();
  else location.replace('index.html');
 };
 window.AstralCatalogPage=Object.freeze({back:view.back});
 window.addEventListener('pagehide',event=>{if(!event.persisted)view.destroy()});
})();

