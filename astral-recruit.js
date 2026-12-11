(()=>{
 'use strict';
 const $=id=>document.getElementById(id),tabs=[$('limitedTab'),$('regularTab')],panes=[$('limitedPane'),$('regularPane')];
 const messages=[
  '「星庭来信」以斯蕾缇娅为主视觉。该卡池尚未开放，当前无法招募或兑换。',
  '常驻卡池正在筹备，当前没有可招募角色。'
 ];
 const dialog=$('recruitDetails');
 const art=document.querySelector('.recruit-approved-art');
 if(art){
  const ready=()=>{if(art.naturalWidth&&art.classList.contains('recruit-approved-art'))$('limitedPane').classList.add('recruit-reference-ready')};
  const fallback=()=>{art.classList.remove('recruit-approved-art');$('limitedPane').classList.remove('recruit-reference-ready');art.src=art.dataset.fallback};
  art.addEventListener('load',ready);art.addEventListener('error',fallback,{once:true});
  if(art.complete){if(art.naturalWidth)ready();else fallback()}
 }
 let active=0,opener;
 function show(i,focus=false){
  active=i;
  for(const [j,tab] of tabs.entries()){
   const selected=j===active;tab.setAttribute('aria-selected',String(selected));tab.tabIndex=selected?0:-1;
   panes[j].hidden=!selected;
  }
  if(focus)tabs[i].focus();
 }
 for(const [i,tab] of tabs.entries()){
  tab.onclick=()=>show(i);
  tab.onkeydown=e=>{
   const next={ArrowLeft:1-i,ArrowRight:1-i,ArrowUp:1-i,ArrowDown:1-i,Home:0,End:1}[e.key];
   if(!Number.isInteger(next))return;
   e.preventDefault();show(next,true);
  };
 }
 function close(){if(!dialog.open)return false;dialog.close();return true}
 document.querySelectorAll('.recruit-detail').forEach(b=>b.onclick=()=>{
  opener=b;$('recruitDetailsCopy').textContent=messages[active];dialog.showModal();
 });
 dialog.onclose=()=>opener?.focus();
 $('recruitBack').onclick=e=>{
  if(window.parent!==window){
   try{if(window.parent.location.origin===location.origin&&window.parent.AstralRecruit?.close()){e.preventDefault();return}}catch{}
  }
  if(close()){e.preventDefault();return}
  try{if(new URL(document.referrer).origin===location.origin&&history.length>1){e.preventDefault();history.back();return}}catch{}
  location.replace('index.html');
 };
 window.AstralSystemUI?.title(document.querySelector('.recruit-title'),'recruit');
 window.AstralSystemUI?.home(document.querySelector('.recruit-head'),()=>$('recruitBack').click());
 try{
  if(window.parent!==window&&window.parent.location.origin===location.origin){
   const balance=window.parent.AstralWallet?.readStarstone?.();
   if(typeof balance==='string'&&/^(0|[1-9][0-9]{0,14})$/.test(balance)){
    const currency=document.querySelector('.recruit-currency');
    const text=balance.replace(/\B(?=(\d{3})+(?!\d))/g,',');
    currency.querySelector('strong').textContent=text;currency.setAttribute('aria-label','星石 '+text);
   }
  }
 }catch{}
 window.AstralRecruit=Object.freeze({back:close});
})();
