/* V5.7.6: original PNG skins for live native settings controls. */
(function(){
'use strict';
const root=document.getElementById('dialog');if(!root)return;
const artRoot='assets/settings-v4/';
const required=Object.freeze(["audio-normal.png","audio-selected.png","basic-normal.png","basic-selected.png","button-apply.png","button-cancel.png","button-reset.png","data-normal.png","data-selected.png","display-normal.png","display-selected.png","divider.png","header-strip.png","icon-close.png","icon-confirm.png","icon-reset.png","option-disabled.png","option-normal.png","option-pressed.png","option-selected.png","panel-frame.png","select-base.png","sidebar-strip.png","slider-fill.png","slider-thumb.png","slider-track.png","switch-off.png","switch-on.png","value-pill.png"]);
function rangePercent(min,max,value){const a=Number(min),b=Number(max),v=Number(value);return Number.isFinite(a)&&Number.isFinite(b)&&Number.isFinite(v)&&b>a?Math.max(0,Math.min(100,(v-a)*100/(b-a))):0}
function sync(){for(const slider of root.querySelectorAll('input[type=range]'))slider.style.setProperty('--asv-fill',rangePercent(slider.min,slider.max,slider.value)+'%')}
root.addEventListener('input',sync);root.addEventListener('change',sync);
root.addEventListener('click',()=>queueMicrotask(sync));
const observer=new MutationObserver(()=>{if(root.open)sync()});observer.observe(root,{attributes:true,attributeFilter:['open']});
function load(name){return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=artRoot+name})}
Promise.all(required.map(load)).then(()=>{
 for(const button of root.querySelectorAll('[data-settings-art]')){const n=button.dataset.settingsArt;button.querySelector('.setting-normal').src=artRoot+n+'-normal.png';button.querySelector('.setting-selected').src=artRoot+n+'-selected.png'}
 root.classList.add('asv-art-ready');sync()
}).catch(()=>{root.classList.remove('asv-art-ready')});
window.AstralSettings=Object.freeze({sync,rangePercent});sync();
})();

;(()=>{
 const api=window.AstralUpdater,panel=document.getElementById('titlePackPanel');
 if(!panel||!api?.titlePackStatus)return;
 panel.hidden=false;
 const render=()=>{if(panel.getClientRects().length)document.getElementById('titlePackState').textContent=api.titlePackStatus()};
 document.getElementById('titlePackGet').onclick=()=>api.titlePackDownload();
 document.getElementById('titlePackOpen').onclick=()=>api.titlePackImport();
 document.getElementById('titlePackRemove').onclick=()=>api.titlePackClear();
 new MutationObserver(render).observe(document.getElementById('dialog'),{attributes:true,subtree:true,attributeFilter:['open','hidden']});
 setInterval(render,1000);
})();
;(()=>{
 const api=window.AstralUpdater,panel=document.getElementById('musicPackPanel');
 if(!panel||!api?.musicPackStatus)return;
 panel.hidden=false;
 const render=()=>{if(panel.getClientRects().length)document.getElementById('musicPackState').textContent=api.musicPackStatus()};
 document.getElementById('musicPackGet').onclick=()=>api.musicPackDownload();
 document.getElementById('musicPackOpen').onclick=()=>api.musicPackImport();
 document.getElementById('musicPackRemove').onclick=()=>api.musicPackClear();
 new MutationObserver(render).observe(document.getElementById('dialog'),{attributes:true,subtree:true,attributeFilter:['open','hidden']});
 setInterval(render,1000);
})();
;(()=>{
 const api=window.AstralUpdater,panel=document.getElementById('portraitPackPanel');
 if(!panel||!api?.portraitPackStatus)return;
 panel.hidden=false;
 const render=()=>{if(panel.getClientRects().length)document.getElementById('portraitPackState').textContent=api.portraitPackStatus()};
 document.getElementById('portraitPackGet').onclick=()=>api.portraitPackDownload();
 document.getElementById('portraitPackOpen').onclick=()=>api.portraitPackImport();
 document.getElementById('portraitPackRemove').onclick=()=>api.portraitPackClear();
 document.getElementById('portraitPackPreview').onclick=()=>{
  const viewer=document.createElement('dialog'),img=document.createElement('img'),close=document.createElement('button');
  viewer.style.cssText='border:0;border-radius:18px;background:linear-gradient(140deg,#e9f7ff,#f4edff);padding:8px;max-height:96dvh';
  img.alt='斯蕾缇娅 · 全身立绘';img.style.cssText='display:block;max-width:84vw;height:79dvh;object-fit:contain';
  close.textContent='返回';close.type='button';close.style.cssText='display:block;margin:auto;border:0;border-radius:20px;background:#d5eeff;color:#244875;padding:7px 35px;font:inherit';
  close.onclick=()=>viewer.close();viewer.onclose=()=>viewer.remove();
  img.onerror=()=>{viewer.close();window.AstralMessage.notify('请先下载高清立绘或导入斯蕾缇娅立绘包')};
  viewer.append(img,close);document.body.append(viewer);viewer.showModal();
  img.src='assets/official-art/slaytia-v1/portrait.png?v='+Date.now();
 };
 new MutationObserver(render).observe(document.getElementById('dialog'),{attributes:true,subtree:true,attributeFilter:['open','hidden']});
 setInterval(render,1000);
})();