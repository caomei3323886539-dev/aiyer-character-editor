(function(){
 'use strict';
 const client=window.AstralAccountClient.create();
 const catalog=window.AstralOfficialCatalog;
 const backButton=document.getElementById('catalog-back');
 function parentHost(){
  try{if(window.parent!==window&&window.parent.location.origin===location.origin)return window.parent.AstralCatalogHost}catch{}
  return null;
 }
 const view=catalog.mount(document.getElementById('catalog'),{
  load:()=>client.worldCatalog(),
  loadOwned:()=>parentHost()?.readOwnership()??{state:'guest'},
  loadArt:asset=>catalog.verifiedPortrait(asset,{fetcher:(path,init)=>fetch(catalog.assetLocation(path,location),init)}),
  onScreen:screen=>{document.body.dataset.screen=screen;backButton.setAttribute('aria-label',screen==='detail'?'返回图鉴':'返回角色列表')}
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
