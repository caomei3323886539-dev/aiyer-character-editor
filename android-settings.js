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
  close.type='button';close.className='astral-back-button';close.setAttribute('aria-label','返回');close.style.cssText='display:block;margin:auto';
  close.onclick=()=>viewer.close();viewer.onclose=()=>viewer.remove();
  img.onerror=()=>{viewer.close();window.AstralMessage.notify('请先下载高清立绘或导入斯蕾缇娅立绘包')};
  viewer.append(img,close);document.body.append(viewer);viewer.showModal();
  img.src='assets/official-art/slaytia-v1/portrait.png?v='+Date.now();
 };
 new MutationObserver(render).observe(document.getElementById('dialog'),{attributes:true,subtree:true,attributeFilter:['open','hidden']});
 setInterval(render,1000);
})();
;(()=>{
async function showNight(pack,host){
 if(pack.id!=='CHR-900001'||pack.version!==2)throw Error('请更新静态场景')
 const D=document,mix=window.AstralAudio,gain=k=>mix?mix.gain(k):k==='bgm'?.65:1
 const art=new Image()
 art.alt='斯蕾缇娅 · 夜航灯下'
 art.src=pack.bg
 await art.decode()
 if(art.naturalWidth!==1536||art.naturalHeight!==864)throw Error('场景尺寸不匹配')
 const root=D.createElement('dialog')
 root.style.cssText='margin:auto;padding:0;border:none;max-width:none;max-height:none;width:100vw;height:100vh;background:#080e21;color:white;overflow:hidden;animation:none;transition:none'
 const stage=D.createElement('div')
 stage.style.cssText='width:min(100vw,177.77777vh);position:absolute;left:50%;top:50%;transform:translate(-50%,-50%)'
 art.style.cssText='display:block;width:100%;height:auto;object-fit:contain;user-select:none;animation:none;transition:none'
 const nav=D.createElement('div'),box=D.createElement('div')
 nav.style.cssText='position:absolute;top:3%;right:2%;display:flex;gap:8px'
 box.style.cssText='position:absolute;bottom:5%;left:5%;width:90%;box-sizing:border-box;padding:1.4vw 3%;font:clamp(13px,2vw,26px) sans-serif;pointer-events:none;background:#101831db;border-left:3px solid #9ae8ff;border-radius:9px;color:white'
 box.hidden=true
 stage.append(art,nav,box);root.append(stage);D.body.append(root);root.showModal()
 if(host)window.nightDialog=root
 const music=new Audio(pack.NightLamp),speech=window.speechSynthesis
 music.loop=true
 let timer,enabled=true,playing=host,closed=false
 function stop(){window.AstralUpdater?.memorialSpeak?.(-1,0);speech?.cancel();mix?.stopVoice()}
 function btn(label,fn){const b=D.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;b.style.cssText='color:white;font:clamp(11px,1.3vw,19px) sans-serif;padding:.55em 1em;border-radius:2em;background:#10193791;border:1px solid #def8;cursor:pointer';nav.append(b);return b}
 const play=btn('音乐',()=>{playing=!playing;sync()})
 const voice=btn('语音 开',()=>{enabled=!enabled;if(!enabled)stop();voice.textContent=enabled?'语音 开':'语音 关'})
 if(host){const back=btn('',()=>root.close());back.type='button';back.className='astral-back-button';back.setAttribute('aria-label','返回')}
 else btn('全屏',()=>D.fullscreenElement?D.exitFullscreen():root.requestFullscreen?.())
 function sync(){
 music.volume=gain('bgm')
 if(playing&&!D.hidden&&!closed)music.play().catch(()=>{if(!D.hidden){playing=false;play.textContent='开启音乐'}})
 else music.pause()
 play.textContent=playing?'音乐 开':'音乐 关'
 }
 function visibility(){if(D.hidden)stop();sync()}
 const off=mix?.subscribe(sync)
 D.addEventListener('visibilitychange',visibility)
 if(host)window.AstralTitleMusic?.pause()
 sync()
 art.onclick=e=>{
 const b=art.getBoundingClientRect(),x=(e.clientX-b.left)*960/b.width,y=(e.clientY-b.top)*540/b.height
 const i=y>385&&x>215&&x<605?2:x>765||x>410&&x<530&&y>150&&y<300?1:x>480&&y<465?0:-1
 stop();clearTimeout(timer);box.hidden=i<0
 if(i<0)return
 const line=['……还没睡吗？茶还温着。','羽翼？……请轻一点。','这页记的是神之谷的航道。要听我读吗？'][i]
 box.textContent='斯蕾缇娅　 '+line
 timer=setTimeout(()=>box.hidden=true,4200)
 if(!enabled||!gain('voice'))return
 if(host&&window.AstralUpdater?.memorialSpeak){window.AstralUpdater.memorialSpeak(i,gain('voice'));return}
 if(speech&&window.SpeechSynthesisUtterance){const v=new SpeechSynthesisUtterance(line);v.lang='zh-CN';v.rate=.91;v.pitch=1.08;v.volume=gain('voice');speech.speak(v)}
 }
 if(!host)root.oncancel=e=>e.preventDefault()
 root.onclose=()=>{closed=true;clearTimeout(timer);music.pause();stop();off?.();D.removeEventListener('visibilitychange',visibility);root.remove();if(host){delete window.nightDialog;window.AstralTitleMusic?.resume()}}
}
const api=window.AstralUpdater,anchor=document.getElementById('portraitPackPanel')
if(api?.memorialPackStatus&&anchor){
 const panel=document.createElement('div')
 panel.innerHTML='<h3>记忆大厅</h3><p>斯蕾缇娅 · 夜航灯下（静态）　<span></span></p><div style="display:flex;gap:6px;flex-wrap:wrap"></div>'
 anchor.after(panel)
 const status=panel.querySelector('span')
 function add(label,run){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=run;panel.querySelector('div').append(b)}
 status.setAttribute('role','status')
 add('下载静态场景',()=>{
 status.textContent='正在检查网络…'
 try{api.memorialPackDownload()}catch(e){alert('下载服务不可用，请重新打开应用或导入 AML。')}
 })
 add('导入 AML',()=>api.memorialPackImport())
 add('进入大厅',async()=>{try{
 const res=await fetch('assets/memorial/CHR-900001/v2/NightLamp.aml',{cache:'no-store'})
 if(!res.ok)throw Error()
 await showNight(await res.json(),true)
 }catch(e){alert('请先下载或导入《夜航灯下》静态资源包 V2。')}})
 add('清理',()=>api.memorialPackClear())
 const refresh=()=>{if(panel.getClientRects().length)status.textContent=api.memorialPackStatus()}
 refresh();setInterval(refresh,900)
}
})();