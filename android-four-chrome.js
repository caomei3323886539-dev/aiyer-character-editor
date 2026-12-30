/* Shared scene chrome for the four approved home and system surfaces. */
(function(){
'use strict';
const node=(tag,parent,cls,text)=>{const n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;parent.append(n);return n};
function button(parent,label,handler,cls=''){
 const b=node('button',parent,'four-button '+cls);b.type='button';b.setAttribute('aria-label',label);b.addEventListener('click',handler);return b;
}
function image(parent,src){const im=node('img',parent,'four-icon');im.src=src;im.alt='';im.draggable=false;return im}
function wallet(parent,api=window.AstralWallet){
 const buttons=[['inmana','因玛那'],['starstone','星石']].map(([id,label])=>{
  const b=button(parent,label,()=>api?.open(),'four-currency astral-hud-currency');b.disabled=!api?.open;
  b.dataset.wallet=id;return[id,node('span',b,'four-value','—')];
 });
 const stop=api?.subscribe?.(balances=>{for(const [id,n] of buttons){const raw=balances?.[id];const v=typeof raw==='string'?raw:Number.isSafeInteger(raw)?String(raw):'';n.textContent=/^[0-9]+$/.test(v)?v.replace(/\B(?=(\d{3})+(?!\d))/g,','):'未同步';n.parentElement.setAttribute('aria-label',(id==='inmana'?'因玛那':'星石')+'：'+(n.textContent==='未同步'?'余额未同步':n.textContent));}});
 if(stop){const observer=new MutationObserver(()=>{if(!parent.isConnected){stop();observer.disconnect()}});observer.observe(document.body,{childList:true,subtree:true});}
}
function enhance(head,home,walletAPI=window.AstralWallet,mountStamina=window.AstralStamina?.mount){
 if(!head||head.querySelector(':scope > .astral-hud-actions'))return head;
 head.classList.add('astral-system-bar');
 const resources=node('div',head,'four-resources astral-hud-actions');
 mountStamina?.(resources);
 wallet(resources,walletAPI);
 button(resources,'返回大厅',home,'four-home astral-home-button');
 return head;
}
function mount(stage,{title,back,home}){
 stage.classList.add('four-screen');
 const head=node('header',stage,'four-header');
 button(head,'返回',back,'four-back astral-back-button');
 node('h2',head,'four-title',title);
 return enhance(head,home);
}
window.AstralFourChrome=Object.freeze({mount,wallet,enhance});
})();
