/* Shared scene chrome for the four approved home and system surfaces. */
(function(){
'use strict';
const node=(tag,parent,cls,text)=>{const n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;parent.append(n);return n};
function button(parent,label,handler,cls=''){
 const b=node('button',parent,'four-button '+cls);b.type='button';b.setAttribute('aria-label',label);b.addEventListener('click',handler);return b;
}
function image(parent,src){const im=node('img',parent,'four-icon');im.src=src;im.alt='';im.draggable=false;return im}
function wallet(parent){
 const buttons=[['inmana','因玛那'],['starstone','星石']].map(([id,label])=>{
  const b=button(parent,label,()=>window.AstralWallet?.open(),'four-currency');
  image(b,'assets/currency/'+id+'.png');return[id,node('span',b,'four-value','—')];
 });
 const display=new Intl.NumberFormat('zh-CN');
 const stop=window.AstralWallet?.subscribe(balances=>{for(const [id,n] of buttons){const value=balances?.[id];n.textContent=value==null?'—':display.format(value)}});
 if(stop){const observer=new MutationObserver(()=>{if(!parent.isConnected){stop();observer.disconnect()}});observer.observe(document.body,{childList:true,subtree:true});}
}
function mount(stage,{title,back,home}){
 stage.classList.add('four-screen');
 const head=node('header',stage,'four-header');
 const reverse=button(head,'返回',back,'four-back');node('span',reverse,'four-back-glyph','←');
 node('h2',head,'four-title',title);
 const resources=node('div',head,'four-resources');
 wallet(resources);
 image(button(resources,'返回大厅',home,'four-home'),'assets/suntrack-profile/home.png');
 return head;
}
window.AstralFourChrome=Object.freeze({mount,wallet});
})();
