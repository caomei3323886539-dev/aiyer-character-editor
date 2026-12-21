(()=>{const bridge=window.AstralUpdater;if(!bridge)return;
const style=document.createElement('style');style.textContent=`
#astralTitleTools .title-news-dot{display:block;position:absolute;right:9px;top:5px;width:8px;height:8px;border-radius:50%;background:#ec5166;box-shadow:0 0 0 2px #fff;pointer-events:none}#astralTitleTools .title-news-dot[hidden]{display:none}
#astralTitlePanel[data-kind=news]{width:min(88vw,920px);max-height:88dvh;overflow:hidden;border:1px solid #b8dbf4;box-shadow:0 12px 40px #17355066;background:#f5faff}
#astralTitlePanel[data-kind=news] header{background:linear-gradient(105deg,#e3f4ff,#cce9fc);border-bottom:2px solid #7dbce5;padding:6px 16px}
#astralTitlePanel[data-kind=news] .title-news-body{display:flex;flex-direction:column;gap:8px;padding:10px;height:min(63dvh,480px);box-sizing:border-box;min-height:0}
#astralTitlePanel .title-news-tabs{display:flex;gap:5px;flex-wrap:nowrap;overflow-x:auto;flex:none;padding:0 0 5px;border-bottom:1px solid #d3e6f4}
#astralTitlePanel .title-news-tabs button{flex:1;min-width:64px;white-space:nowrap;font-size:clamp(11px,3.2dvh,15px);background:#e7f2fa;border-color:#c6dff1;border-radius:4px}
#astralTitlePanel .title-news-tabs button[aria-pressed=true]{background:#398ecb;color:#fff;border-color:#398ecb}
#astralTitlePanel .title-news-columns{display:grid;grid-template-columns:minmax(0,39fr) minmax(0,61fr);gap:9px;flex:1;min-height:0}
#astralTitlePanel .title-news-list,#astralTitlePanel .title-news-detail{min-width:0;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
#astralTitlePanel .title-news-list{display:flex;flex-direction:column;gap:6px;padding:1px 3px 1px 0}
#astralTitlePanel .title-news-card{flex:none;display:flex;flex-direction:column;align-items:stretch;text-align:left;gap:4px;padding:9px;border:1px solid #d4e4ef;border-left:3px solid #9acbea;background:white;box-shadow:0 2px 4px #254d7010;border-radius:4px}
#astralTitlePanel .title-news-card[aria-pressed=true]{background:#e5f5ff;border-color:#69b4e6}
#astralTitlePanel .title-news-meta{display:flex;align-items:center;gap:5px;flex-wrap:wrap;font-size:10px;color:#52738c}
#astralTitlePanel .title-news-tag{background:#e1f1ff;color:#266a99;padding:2px 5px;border-radius:3px}
#astralTitlePanel .title-news-tag[data-category="问题通知"]{background:#fff1dc;color:#94621b}#astralTitlePanel .title-news-tag[data-category="开发动态"]{background:#ecebff;color:#615a9c}
#astralTitlePanel .title-news-new{font-weight:700;color:#d44255;font-size:10px}
#astralTitlePanel .title-news-card strong{font-size:clamp(12px,3.5dvh,17px);overflow-wrap:anywhere}
#astralTitlePanel .title-news-card small{font-size:11px;color:#52738c;overflow-wrap:anywhere}
#astralTitlePanel .title-news-detail{background:#fff;border:1px solid #d4e4ef;border-radius:4px;padding:0 12px 12px}
#astralTitlePanel .title-news-banner{margin:0 -12px 12px;padding:14px 12px;background:linear-gradient(115deg,#d9effe,#edf8ff);border-bottom:2px solid #93c9ed}
#astralTitlePanel .title-news-banner h2{font-size:clamp(16px,5dvh,24px);margin:5px 0;color:#285b85;overflow-wrap:anywhere}
#astralTitlePanel .title-news-banner small,#astralTitlePanel .title-news-banner time{font-size:10px;letter-spacing:.04em;color:#52738c}
#astralTitlePanel .title-news-detail p{font-size:clamp(12px,3.7dvh,16px);line-height:1.75;margin:10px 0;overflow-wrap:anywhere}
#astralTitlePanel .title-news-empty{text-align:center;color:#52738c;padding-top:15px}
@media(max-height:360px){#astralTitlePanel[data-kind=news] .title-news-body{padding:6px;gap:4px}#astralTitlePanel .title-news-card{padding:6px}#astralTitlePanel .title-news-banner{padding:8px 12px}}

#astralTitlePanel[data-kind=menu]{width:min(72vw,660px);box-shadow:0 12px 48px #183b6255;border:1px solid #c2e3f8;overflow:auto}#astralTitlePanel[data-kind=menu] header{background:linear-gradient(110deg,#e5f5ff,#cce8fb);border-bottom:2px solid #7dbce5;padding:10px 20px}#astralTitlePanel .title-panel-heading{display:flex;align-items:baseline;gap:12px}#astralTitlePanel .title-panel-heading b{font-size:clamp(18px,5dvh,28px);font-style:italic;letter-spacing:.12em}#astralTitlePanel .title-panel-heading small{font-size:12px;color:#557c99}#astralTitlePanel header button{min-width:44px;font-size:22px;padding:0;border:0;background:transparent}#astralTitlePanel[data-kind=menu] section{padding:clamp(10px,4dvh,22px);gap:12px}#astralTitlePanel .title-menu-item{position:relative;display:flex;flex-direction:column;align-items:flex-start;justify-content:center;min-height:clamp(54px,19dvh,82px);padding:8px 16px;border:1px solid #c2dff2;border-left:4px solid #77bce9;background:linear-gradient(115deg,#fff,#eaf6ff);box-shadow:0 2px 5px #285b8510;text-align:left;transition:background .15s,box-shadow .15s}#astralTitlePanel .title-menu-item strong{font-size:clamp(13px,4dvh,18px)}#astralTitlePanel .title-menu-item small{font-size:10px;letter-spacing:.08em;color:#557c99;margin-top:4px}#astralTitlePanel .title-menu-item:active{background:#d5efff;box-shadow:0 0 12px #91d4ff}#astralTitlePanel .title-menu-item:focus-visible{outline:2px solid #3188c5;outline-offset:2px}

#launchTitle[data-phase=ready] #launchEnter:not([hidden]){isolation:isolate}
#launchTitle[data-phase=ready] #launchEnter::before,#launchTitle[data-phase=ready] #launchEnter::after{content:'';position:absolute;left:8%;right:8%;height:1px;background:linear-gradient(90deg,transparent,#fff,transparent);pointer-events:none}
#launchTitle[data-phase=ready] #launchEnter::before{top:0}
#launchTitle[data-phase=ready] #launchEnter::after{bottom:0}
#astralTitleTools button[data-panel]{position:relative;overflow:hidden;border:1px solid #d7efff;background:linear-gradient(110deg,#fffF,#e6f5ffed);border-radius:3px;color:#315b7b;font-size:clamp(12px,3.3dvh,17px);font-weight:600;letter-spacing:.06em;transition:background .16s,box-shadow .16s;display:flex;align-items:center;gap:8px;padding:6px 12px}
#astralTitleTools button[data-panel]::after{content:'';position:absolute;right:0;top:0;width:4px;height:100%;background:#75bce7;pointer-events:none}
#astralTitleTools button[data-panel]:active{background:#d0efff;box-shadow:0 0 16px #8ddaff}
#astralTitleTools .title-tool-icon{width:19px;height:19px;flex:none;stroke:currentColor;fill:none;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
@media(max-height:360px){#astralTitleTools{gap:3px}#astralTitleTools button[data-panel]{padding:4px 8px}}

#launchTitle[data-phase=ready] #launchEnter:not([hidden]){position:absolute;left:50%;bottom:7%;transform:translateX(-50%);width:48%;min-height:44px;border:0;border-radius:0;background:linear-gradient(90deg,transparent,#f5fbffe8 25%,#f5fbffe8 75%,transparent);color:#244b6b;box-shadow:none;letter-spacing:.22em;animation:astralEnterPulse 3.6s ease-in-out infinite;z-index:8;text-shadow:none;font-weight:600;font-size:clamp(14px,4dvh,22px)}
@keyframes astralEnterPulse{0%,100%{opacity:.18}50%{opacity:.72}}
#astralTitleTools{position:absolute;left:max(3%,env(safe-area-inset-left));bottom:max(5%,env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:6px;z-index:9}#astralTitleTools[hidden]{display:none}#astralTitleTools button{width:clamp(96px,15vw,140px);text-align:left;box-shadow:0 2px 8px #17355022}#astralTitleTools button:active{background:#cdeaff;box-shadow:0 0 12px #82cfff}#astralTitleTools button span{display:inline-block;width:1.4em;text-align:center}#astralTitleTools button,#astralTitlePanel button{min-height:44px;border:1px solid #9ac4e5;border-radius:5px;background:#f4fbfff0;color:#285b85;font:inherit;padding:6px 14px}#astralTitlePanel{width:min(70vw,620px);max-height:85dvh;border:0;border-radius:10px;padding:0;background:#f8fcff;color:#244969}#astralTitlePanel::backdrop{background:#17355088}#astralTitlePanel header{display:flex;align-items:center;justify-content:space-between;padding:8px 18px;background:#d9efff;font-weight:bold}#astralTitlePanel section{padding:14px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}#astralTitlePanel nav,#astralTitlePanel p{grid-column:1/-1}#astralTitlePanel nav{display:flex;gap:6px;flex-wrap:wrap}@media(prefers-reduced-motion:reduce){#launchTitle[data-phase=ready] #launchEnter{animation:none}}

#astralUpdate{border:0;padding:0;width:min(68vw,620px);max-height:88dvh;background:#f8fcff;color:#244969;border-radius:12px;box-shadow:0 12px 48px #163b6655;font:inherit;overflow:auto;z-index:var(--z-modal)}
#astralUpdate::backdrop{background:#17355066;backdrop-filter:blur(3px)}
#astralUpdate header{padding:12px 24px;background:#e3f2ff;border-bottom:2px solid #70b9ec;display:flex;align-items:center;gap:12px}
#astralUpdate header b{font-size:clamp(16px,3.5dvh,25px);color:#286b9d}
#astralUpdate header small{margin-left:auto;color:#4a7798;letter-spacing:2px}
#astralUpdate section{padding:12px 24px}
#astralUpdate h2{margin:0 0 8px;font-size:clamp(18px,4.5dvh,28px)}
#astralUpdate .detail{white-space:pre-wrap}
#astralUpdate p{margin:6px 0;font-size:clamp(12px,3.5dvh,18px)}
#astralUpdate .notes{white-space:pre-wrap;max-height:24dvh;overflow:auto;background:#eaf4fc;padding:10px;border-radius:6px}
#astralUpdate footer{display:flex;justify-content:center;flex-wrap:wrap;gap:8px;padding:8px 24px 16px}
#astralUpdate button:not(.astral-back-button){min-height:44px;min-width:120px;border:1px solid #9ac4e5;border-radius:6px;background:#fff;color:#285b85;font:inherit;font-weight:bold;padding:8px 20px}
#astralUpdate button.primary{background:#398ed0;color:white;border-color:#398ed0}
/* Progress appearance is shared in android-launch.css. */
#astralUpdateCheck{position:absolute;right:3%;bottom:15%;z-index:8;background:#edf8ffe8;color:#285b85;border:1px solid #9ac4e5;border-radius:6px;padding:8px 16px;min-height:44px;font:inherit}
#astralLoading.ota-loading{z-index:12;pointer-events:auto;background:linear-gradient(90deg,#102e49c9,#102e4977);padding:10px 14px;border-radius:8px}
#astralLoading.ota-loading small{white-space:pre-wrap}
#astralLoading.ota-loading button{float:right;min-height:36px;padding:5px 12px;font-size:12px;color:#285b85;text-shadow:none}

 
/* Title final polish: one visual language, stable touch targets and compact landscape layout. */
#launchTitle[data-phase=ready] #launchEnter:not([hidden]){left:50%;right:auto;bottom:max(7%,env(safe-area-inset-bottom));margin:0;min-width:0;width:clamp(280px,52vw,560px);padding:6px 10px;box-sizing:border-box;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
#launchTitle[data-phase=ready] #launchEnter:focus-visible{animation:none;opacity:1;outline:2px solid #8ddaff}
#launchTitle[data-phase=ready] #launchEnter:active{animation:none;opacity:1;background:linear-gradient(90deg,transparent,#d4efff 25%,#d4efff 75%,transparent)}
#astralTitleTools button,#astralTitlePanel button{touch-action:manipulation;-webkit-tap-highlight-color:transparent}
#astralTitleTools button:focus-visible,#astralTitlePanel button:focus-visible{outline:2px solid #3188c5;outline-offset:-2px}
#launchTitle:not([data-phase=ready]) #astralTitleTools{display:none}
#astralTitlePanel{margin:auto;box-sizing:border-box;overscroll-behavior:contain}
#astralTitlePanel[data-kind=news] .title-news-body{height:min(calc(88dvh - 58px),480px)}
#astralTitlePanel .title-news-card:active{background:#d5efff}
#astralTitlePanel .title-news-tabs button:active{box-shadow:inset 0 0 0 2px #8fc9f0}
@media(max-height:360px){#astralTitlePanel[data-kind=news] header{padding:2px 12px}#astralTitlePanel[data-kind=news] .title-news-body{height:calc(88dvh - 48px)}#astralTitlePanel .title-news-tabs button{padding:4px 6px}}
@media(max-width:600px){#astralTitlePanel[data-kind=news]{width:94vw}#astralTitlePanel .title-news-columns{grid-template-columns:minmax(0,43fr) minmax(0,57fr)}}
@media(prefers-reduced-motion:reduce){#astralTitlePanel[open],#launchTitle[data-phase=ready] #launchEnter:not([hidden]){animation:none;opacity:1}}
/* Title controls: slim entry strip and slanted ice-white buttons. */
#launchTitle[data-phase=ready] #launchEnter:not([hidden]){font-size:clamp(13px,3.0dvh,18px);min-height:44px;background-size:100% 18px;background-repeat:no-repeat;background-position:center}
#launchTitle[data-phase=ready] #launchEnter::before{top:13px}
#launchTitle[data-phase=ready] #launchEnter::after{bottom:13px}
#astralTitleTools{gap:5px}
#astralTitleTools button[data-panel]{width:80px;height:44px;min-height:44px;box-sizing:border-box;padding:4px 6px;display:flex;align-items:center;justify-content:center;font-size:clamp(12px,3.4dvh,15px);font-weight:700;letter-spacing:.14em;white-space:nowrap;border:0;background:transparent;box-shadow:none;isolation:isolate;overflow:visible;color:#23475e}
#astralTitleTools button[data-panel]::before{content:'';position:absolute;inset:6px 3px;z-index:-1;border:1px solid #faffff;border-radius:5px;transform:skewX(-12deg);background:linear-gradient(180deg,#fbfdff 0%,#edf5fc 84%,#dcebf5 84%,#dcebf5 100%);box-shadow:0 2px 0 #f8fcff,0 4px 7px #19334c33;pointer-events:none}
#astralTitleTools button[data-panel]::after{content:none}
#astralTitleTools button[data-panel]:active{background:transparent;box-shadow:none}
#astralTitleTools button[data-panel]:active::before{background:linear-gradient(180deg,#e8f7ff 0%,#d4edff 84%,#b5d9f2 84%);box-shadow:0 1px 0 #f8fcff,0 0 12px #8ddaff;transform:translateY(1px) skewX(-12deg)}
#astralTitleTools .title-news-dot{right:5px;top:6px;width:6px;height:6px}
#launchTitle[data-phase=ready] #launchEnter:active:not([hidden]){background-size:100% 18px;background-repeat:no-repeat;background-position:center}
@media(max-width:600px){#launchTitle[data-phase=ready] #launchEnter:not([hidden]){width:min(52vw,calc(100vw - 190px));min-width:0}}
`;document.head.append(style);
const d=document.createElement('dialog');d.id='astralUpdate';d.setAttribute('aria-labelledby','astralUpdateHeading');
d.innerHTML='<header class="au-head"><div><small>ASTRAL ARCHIVE / UPDATE</small><h2 id="astralUpdateHeading"></h2></div></header><section class="au-body"><div class="au-lead"><img alt="" src="assets/title-menu-v1/scan.png"><div><h3 hidden></h3><p class="detail"></p></div></div><ol class="au-steps" aria-label="检查步骤" hidden><li><b>1</b>客户端版本</li><li><b>2</b>独立资源</li></ol><p class="version"></p><p class="notes"></p><div class="astral-load-track" data-dialog-progress role="progressbar" aria-label="更新进度" aria-valuemin="0" aria-valuemax="100" hidden><div class="astral-load-fill"></div></div><p class="au-caption" hidden>检查阶段不会下载安装包。</p></section><footer></footer>';
document.body.append(d);
const q=s=>d.querySelector(s),footer=q('footer');
let state='idle',ready=false,checking=false,auto=false,resourceAuto=false,clientOnly=false,allCheck=false;
let lastPercent=0,packageSize=0;
const enter=()=>document.getElementById('launchEnter');
const lock=v=>{const el=enter();if(el&&document.getElementById('launchTitle')?.dataset.phase==='ready')el.disabled=v;};
const close=()=>{if(d.open)d.close();lock(false);};
function button(label,fn,primary=false){
 const b=document.createElement('button');b.type='button';
 if(label==='返回'){b.className='astral-back-button';b.setAttribute('aria-label',label)}
 else {b.textContent=label;if(primary)b.className='primary'}
 if(/取消|停止/.test(label))b.dataset.art='danger';else if(/下次启动|继续下载/.test(label))b.dataset.art='apply';
 b.onclick=fn;footer.append(b);
}
const dismissOffer = document.createElement('button');
dismissOffer.setAttribute('aria-label','关闭');
dismissOffer.textContent = '×';
dismissOffer.onclick = back;
q('.au-head').append(dismissOffer);
const summary = document.createElement('div');
summary.className = 'entry-summary';
summary.setAttribute('aria-live','polite');
q('.au-body').prepend(summary);
function renderEntry(title,version,detail) {
 const check = title === '检查更新';
 const offer = title === '发现客户端更新' || title === '发现独立资源更新';
 dismissOffer.hidden = !offer;
 summary.hidden = !check && !offer;
 if (summary.hidden) { delete d.dataset.entry; return; }
 d.dataset.entry = check ? 'check' : 'offer';
 q('h2').textContent = check ? '检查游戏资料' : '游戏更新';
 const image = document.createElement('img');
 image.src = 'assets/title-menu-v1/'+(check?'file-check':'download-box')+'.png';
 image.alt = '';
 const rows = document.createElement('div');
 summary.replaceChildren(image,rows);
 function row(type,text) {
   const item = document.createElement('div');
   item.className = type;
   item.textContent = text;
   rows.append(item);
 }
 if (check) {
   const resources = state === 'resourceChecking';
   if (!resources) row('running','正在检查客户端…');
   else if (allCheck) row('done','客户端检查完成');
   if (resources) row('running','正在校验游戏资源…');
   else if (allCheck) row('pending','等待校验游戏资源');
 } else {
   row('headline',state === 'resourceOffer'?'发现资源更新':'发现新版本');
   row('info',state === 'resourceOffer'?version:'版本　'+version);
   row('info',detail.replace('更新包大小 · ','下载大小　'));
 }
}
function show(title,version='',notes='',detail='',progress=null){
 q('h2').textContent=title;
 renderEntry(title,version,detail);
 const lead=q('.au-lead h3'),subtitle=title==='检查更新'?(state==='resourceChecking'?'正在检查独立资源':'正在检查客户端'):title==='发现客户端更新'?'有新版本可用':'';
 lead.textContent=subtitle;lead.hidden=!subtitle;
 if(title==='检查更新'&&state==='checking')detail='正在连接更新服务器，请稍候。';
 for(const [selector,value] of [['.version',version],['.notes',notes],['.detail',detail]]){
  const el=q(selector);el.textContent=value;el.hidden=!value;
 }
 const isCheck=['checking','resourceChecking'].includes(state),steps=q('.au-steps');
 steps.hidden=!isCheck||!allCheck;
 Array.from(steps.children).forEach((li,i)=>{
  const active=i===(state==='resourceChecking'?1:0);
  li.classList.toggle('active',active);if(active)li.setAttribute('aria-current','step');else li.removeAttribute('aria-current');
 });
 q('.au-caption').hidden=!isCheck;
 const bar=q('[data-dialog-progress]'),p=Math.max(0,Math.min(100,Number(progress)||0));
 bar.hidden=progress===null&&!isCheck;bar.classList.toggle('indeterminate',isCheck&&progress===null);
 if(progress===null)bar.removeAttribute('aria-valuenow');else bar.setAttribute('aria-valuenow',String(p));
 bar.querySelector('.astral-load-fill').style.width=progress===null?'':p+'%';
 footer.replaceChildren();if(!d.open)d.showModal();lock(true);
}
let inForeground=true,lastForegroundProbe=0,offerRetry=null,probeTimer=null;
const pendingOffers={client:null,resource:null};
const shownOffers={client:new Set(),resource:new Set()};
const visibleForeground=()=>inForeground&&!document.hidden;
const hasPendingOffer=()=>Boolean(pendingOffers.client||pendingOffers.resource);
function clearOfferRetry(){if(offerRetry!==null){clearTimeout(offerRetry);offerRetry=null;}}
function flushForegroundOffers(){
 clearOfferRetry();
 if(!visibleForeground()||!hasPendingOffer())return;
 const title=document.getElementById('launchTitle');
 if(document.getElementById('astralAccount')?.open||d.open||checking||resourceRunning||(title&&!title.hidden&&title.dataset.phase!=='ready')||window.AstralTransition?.isBusy()){
  offerRetry=setTimeout(flushForegroundOffers,350);return;
 }
 if(pendingOffers.client){
  const x=pendingOffers.client;pendingOffers.client=null;allCheck=false;receive({...x,state:'offer'});return;
 }
 const x=pendingOffers.resource;pendingOffers.resource=null;allCheck=false;resourceAuto=false;
 window.AstralUpdateUI.resourceEvent({...x,state:'resourceOffer'});
}
function queueForegroundOffer(kind,x){
 const key=kind==='client'?x.code:x.version;
 if(shownOffers[kind].has(key)){
  bridge.discardForegroundOffer?.(kind==='client');
  return;
 }
 pendingOffers[kind]=x;flushForegroundOffers();
}
function foregroundProbe(minimumGap=180000){
 if(!ready||!visibleForeground()||!navigator.onLine||d.open||checking||resourceRunning||hasPendingOffer())return;
 const now=Date.now();if(now-lastForegroundProbe<minimumGap)return;
 lastForegroundProbe=now;
 bridge.foregroundCheck?.();bridge.foregroundResourceCheck?.();bridge.refreshAnnouncements?.();
}
function syncForeground(){
 if(probeTimer!==null){clearInterval(probeTimer);probeTimer=null;}
 if(!visibleForeground()){clearOfferRetry();return;}
 if(!ready)return;
 flushForegroundOffers();foregroundProbe(45000);
 probeTimer=setInterval(()=>foregroundProbe(),180000);
}
document.addEventListener('visibilitychange',syncForeground);
window.addEventListener('online',()=>foregroundProbe(15000));
d.addEventListener('close',()=>{if(hasPendingOffer())setTimeout(flushForegroundOffers,0);});
const resourceLabels={art:'原画',ui:'界面美术',motion:'动态美术',element:'元素图标',world:'世界资源',config:'配置',data:'内容数据',image:'图像资源',titleBgm:'标题音乐',lobbyBgm:'大厅音乐',sfx:'交互音效',otherAudio:'其他音频'};
const resourceSummary=x=>Array.isArray(x.categories)?x.categories.map(c=>(resourceLabels[c.kind]||'其他资源')+' · '+c.count+' 项 · '+mb(c.size)+' MB').join('\n'):'';
const mb=n=>(Number(n||0)/1e6).toFixed(1);
const resourceModuleNames=[['art','A','原画'],['ui','U','界面'],['motion','M','动画'],['audio','B','音频'],['element','E','元素'],['world','W','世界'],['config','C','配置'],['data','D','内容']];
let resourceIndex=null,resourceOfferIndex=null,lastResourceEvent=null;
function moduleSummary(modules){return resourceModuleNames.map(([k,p,label])=>{const m=modules?.[k];return label+' '+(Number.isSafeInteger(m?.version)?p+String(m.version).padStart(4,'0'):'—')}).join(' · ')}
function resourceArt(name){const img=document.createElement('img');img.src='assets/resource-center-v1/'+name+'.png';img.alt='';img.setAttribute('aria-hidden','true');img.className='resource-art-icon';img.onerror=()=>img.remove();return img}
function drawResourceModules(target,index){target.replaceChildren();const caption=document.createElement('small');caption.textContent=index?.error||(!index?.version?'内置资源 · 尚无已保存的签名模块索引':'已保存资源 R'+String(index.version).padStart(4,'0')+' · 重启后生效');target.append(caption);const grid=document.createElement('div');grid.className='resource-module-grid';for(const [key,prefix,label] of resourceModuleNames){const m=index?.modules?.[key],cell=document.createElement('div'),name=document.createElement('span'),version=document.createElement('strong'),size=document.createElement('small');name.textContent=label;version.textContent=Number.isSafeInteger(m?.version)?prefix+String(m.version).padStart(4,'0'):'—';size.textContent=m?m.count+' 项 · '+mb(m.size)+' MB':'暂无索引';cell.append(resourceArt('icon-'+key),name,version,size);grid.append(cell)}target.append(grid)}
function resourceDetail(x){const speed=Number(x.speed||0),left=Math.max(0,Number(x.size||0)-Number(x.bytes||0));return mb(x.bytes)+' / '+mb(x.size)+' MB · '+speed.toFixed(2)+' MB/s'+(speed>0?' · 预计 '+Math.ceil(left/1e6/speed)+' 秒':'')+(x.path?'\n'+(resourceLabels[x.category]||'资源')+' · '+x.path:'')}
style.textContent+=`
#astralTitlePanel[data-kind=menu]{width:min(90vw,850px);background:#f7fbff}
#astralTitlePanel[data-kind=menu] section{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;padding:10px}
#astralTitlePanel .resource-center-overview{grid-column:1/-1;background:white!important;border-radius:8px!important}
.resource-module-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:8px 0}
.resource-module-grid>div{display:flex;flex-direction:column;min-width:0;gap:3px;padding:6px 8px;background:#edf7ff;border:1px solid #d3e8f6;border-radius:5px}
.resource-module-grid strong{font-size:clamp(12px,3.4dvh,18px);color:#24638f}.resource-module-grid small{font-size:10px;color:#58768c;overflow-wrap:anywhere}
@media(max-width:600px){.resource-module-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
`;
style.textContent+=`
/* RC1-C6 uploaded raster artwork; dynamic text and native controls remain live. */
#astralUpdate,#astralTitlePanel[data-kind=menu]{background:#f8fcff url('assets/resource-center-v1/panel-main.png') center/100% 100% no-repeat}
#astralUpdate header,#astralTitlePanel[data-kind=menu] header{background:#e3f2ff url('assets/resource-center-v1/header-strip.png') center/100% 100% no-repeat}
#astralTitlePanel[data-kind=menu] .resource-center-overview{background:transparent!important}
.resource-module-grid>div{background:#edf7ff url('assets/resource-center-v1/module-card.png') center/100% 100% no-repeat;display:grid;grid-template-columns:32px minmax(0,1fr);align-items:center;column-gap:6px}
.resource-module-grid .resource-art-icon{grid-row:1/4;width:32px;height:32px;object-fit:contain}
.resource-module-grid>div>small,.resource-module-grid>div>strong,.resource-module-grid>div>span{grid-column:2}
#astralUpdate button:not(.astral-back-button),#astralTitlePanel[data-kind=menu] .title-menu-item{background:#fff url('assets/resource-center-v1/button-secondary.png') center/100% 100% no-repeat}
#astralUpdate button.primary{background:#398ed0 url('assets/resource-center-v1/button-primary.png') center/100% 100% no-repeat}
#astralUpdate button[data-art=apply]{background:#edf8ff url('assets/resource-center-v1/button-apply.png') center/100% 100% no-repeat;color:#285b85}
#astralUpdate button[data-art=danger],#astralTitlePanel[data-kind=menu] button[data-art=danger]{background:#fff1f3 url('assets/resource-center-v1/button-danger.png') center/100% 100% no-repeat;color:#a8374c}
#astralTitlePanel[data-kind=menu] header button .resource-art-icon{width:30px;height:30px;object-fit:contain}
#astralUpdate .astral-load-track,#astralLoading.ota-loading .astral-load-track{background:#dce9f3 url('assets/resource-center-v1/progress-track.png') center/100% 100% no-repeat}
#astralUpdate .astral-load-fill,#astralLoading.ota-loading .astral-load-fill{background:#4ba9e4 url('assets/resource-center-v1/progress-fill.png') center/100% 100% no-repeat}
#astralResourceStatus .resource-art-icon{width:20px;height:20px;object-fit:contain;vertical-align:middle;margin-right:4px}
#astralTitlePanel[data-kind=menu] .resource-back-icon{width:26px;height:26px;object-fit:contain;margin-right:8px}
@media(max-height:360px){.resource-module-grid>div{grid-template-columns:24px minmax(0,1fr);padding:4px}.resource-module-grid .resource-art-icon{width:24px;height:24px}}
`;
let resourceRunning=false;
const updateProgress={client:null,resource:null,announcement:null};
const updateStatus={client:'尚未检测',resource:'尚未检测',announcement:'尚未检测'};
function recordUpdate(channel,x){const labels={checking:'检测中',offer:'发现新版',current:'已是最新',download:'下载中',verify:'校验中',install:'等待安装',error:'更新未完成',waitingNetwork:'等待网络',connecting:'连接中',retrying:'重试中',cancelling:'停止中',permission:'等待授权',resourceChecking:'检测中',resourceOffer:'发现新版',resourceCurrent:'已是最新',resourceDownload:'下载中',resourceVerify:'校验中',resourceComplete:'已保存 · 下次启动生效',resourceError:'更新未完成',resourceIdle:'已结束',resourcePrefetched:'音频已缓存',resourceAudioComplete:'音频已保存 · 下次启动生效'};let label=labels[x.state]||'空闲';if(x.state==='resourceCurrent'&&x.noManifest)label='暂无可用资源清单';if(['download','resourceDownload'].includes(x.state)){label+=' · '+mb(x.bytes)+' / '+mb(x.size)+' MB · '+Number(x.speed||0).toFixed(2)+' MB/s'}updateStatus[channel]=label;updateProgress[channel]=['download','resourceDownload'].includes(x.state)&&Number(x.size)>0?Math.max(0,Math.min(100,100*Number(x.bytes||0)/Number(x.size))):null;}

let resourceChip=null;
function resourceStatus(message,percent,finished=false){
 if(!resourceChip){resourceChip=document.createElement('button');resourceChip.type='button';resourceChip.id='astralResourceStatus';resourceChip.style.cssText='position:fixed;right:max(12px,env(safe-area-inset-right));top:max(48px,env(safe-area-inset-top));z-index:60;max-width:45vw;padding:8px 12px;border:1px solid #9ac4e5;border-radius:6px;background:#f4fbfff2;color:#285b85;font:inherit;font-size:12px;box-shadow:0 2px 8px #17355022';document.body.append(resourceChip)}
 resourceChip.textContent=message+(percent==null?'':' · '+percent+'%');const s=lastResourceEvent?.state;const art=({resourceDownload:'downloading',resourceVerify:'active',resourceComplete:'complete',resourceAudioComplete:'complete',resourceError:'error',resourceIdle:'waiting',resourcePrefetched:'complete',resourceChecking:'recovering'})[s]||'waiting';resourceChip.prepend(resourceArt('state-'+art));resourceChip.onclick=finished?()=>{resourceChip.remove();resourceChip=null}:null;resourceChip.setAttribute('aria-label',resourceChip.textContent+(finished?'，点击关闭':''));
}
function nextResource(){close();if(clientOnly){clientOnly=false;return}resourceAuto=true;state='resourceChecking';show('检查更新','','','正在验证独立资源清单…');bridge.resourceCheck()}
function receive(x){
 if(x.state==='releaseMetadata'){recordReleaseNotice?.('client',x);return;}
 if(x.state==='passiveOffer'){queueForegroundOffer('client',x);return;}
 if(x.state==='offer')pendingOffers.client=null;
 recordUpdate('client',x);state=x.state;switch(state){case 'checking':checking=true;lock(true);show('检查更新','','','正在检查客户端，连接更新服务器…');break;case 'offer':checking=false;lastPercent=0;packageSize=x.size;if(x.code)shownOffers.client.add(x.code);show('发现客户端更新',(window.AstralReleaseNews.build(x.current,x.currentCode)||x.current)+'  →  '+(window.AstralReleaseNews.build(x.version,x.code)||x.version),x.notes,'更新包大小 · '+mb(x.size)+' MB'+(x.route?' · 检测线路 '+x.route:''));button('稍后更新',()=>{bridge.dismiss();});button('下载更新',()=>bridge.accept('system'),true);break;case 'waitingNetwork':lastPercent=packageSize?Math.floor((x.bytes||0)/packageSize*100):lastPercent;show('等待可用网络','','','请检查当前网络连接 · 已缓存 '+mb(x.bytes)+' MB',lastPercent);button('取消下载',()=>bridge.cancel());break;case 'connecting':show('正在连接下载服务器','','','第 '+(x.attempt||1)+' 次连接 · '+(x.network||'检测网络')+' · 已缓存 '+mb(x.bytes)+' MB',packageSize?Math.floor((x.bytes||0)/packageSize*100):lastPercent);button('取消下载',()=>bridge.cancel());break;case 'retrying':show('正在重新连接','','','即将进行第 '+x.attempt+' 次尝试 · 已缓存 '+mb(x.bytes)+' MB',packageSize?Math.floor((x.bytes||0)/packageSize*100):lastPercent);button('取消下载',()=>bridge.cancel());break;case 'cancelling':show('正在停止下载','','','已下载数据将保留');break;case 'download':lastPercent=x.percent;show('正在下载更新','', '',(x.network||'')+' · '+mb(x.bytes)+' / '+mb(x.size)+' MB  ·  '+Number(x.speed||0).toFixed(2)+' MB/s  ·  '+x.percent+'%'+(x.speed>0?' · 剩余约 '+Math.ceil((x.size-x.bytes)/1e6/x.speed)+' 秒':'')+(x.wifiBytes!==undefined?'\nWi-Fi '+mb(x.wifiBytes)+' MB / '+Number(x.wifiSpeed||0).toFixed(2)+' MB/s · 移动 '+mb(x.mobileBytes)+' MB / '+Number(x.mobileSpeed||0).toFixed(2)+' MB/s':''),x.percent);button('取消下载',()=>bridge.cancel());break;case 'verify':show('正在校验更新包','','','正在验证文件及签名',100);break;case 'install':show('准备安装','','','即将打开 Android 安装器',100);break;case 'permission':show('安装授权','','请允许星界档案安装未知来源应用，返回后继续安装。');button('稍后',()=>bridge.dismiss());button('前往授权',()=>bridge.authorize(),true);break;case 'error':checking=false;if(x.manual){show('更新未完成','','',x.message);button('关闭',close);button('重试',()=>{auto=false;bridge.check()},true);if(x.discovery){button('切换检测网络',()=>{show('选择检测网络','','','移动数据检测可能产生少量流量；VPN开启时请选择系统网络。');for(const [label,mode] of [['系统网络','system'],['仅 Wi-Fi','wifi'],['仅移动数据','mobile'],['双网络探测','dual']])button(label,()=>{auto=false;bridge.discover(mode)},mode==='dual');button('关闭',close)})}}else nextResource();break;case 'current':checking=false;if(x.manual){show('已是最新版本');button('确定',nextResource,true)}else nextResource();break;default:checking=false;close()}}
let networkRestore=null;
function networkNotice(kind){
 if(!d.open||!['offer','resourceOffer'].includes(state)) {bridge.networkDecision(false);return}
 if(networkRestore)return;
 const previous={title:q('h2').textContent,version:q('.version').textContent,notes:q('.notes').textContent,detail:q('.detail').textContent,buttons:[...footer.children]};
 const restore=()=>{networkRestore=null;bridge.networkDecision(false);show(previous.title,previous.version,previous.notes,previous.detail);footer.replaceChildren(...previous.buttons)};
 networkRestore=restore;
 show(kind==='offline'?'网络不可用':kind==='meteredWifi'?'计费 Wi-Fi 使用提醒':'移动数据使用提醒','','',kind==='offline'?'请检查网络连接后重试。':kind==='meteredWifi'?'当前已连接 Wi-Fi，但系统将其标记为计费网络。下载可能产生费用，是否继续？':'当前网络可能使用移动数据（包括无法确认底层网络的 VPN），下载可能产生费用，是否继续？');
 button(kind==='offline'?'返回':'取消',restore);
 if(kind!=='offline')button('继续下载',()=>{if(!networkRestore)return;networkRestore=null;footer.replaceChildren();bridge.networkDecision(true)},true)
}
function back(){const account=document.getElementById('astralAccount');if(account?.open&&!d.open){return window.AstralAccountUI.back()}if(networkRestore){networkRestore();return true}const panel=document.getElementById('astralTitlePanel');if(!d.open){if(!panel?.open)return false;if(panel.dataset.kind==='menu'&&activeTitleMenu?.back())return true;if(panel.dataset.kind==='news'&&panel.querySelector('.title-news-back:not([hidden])')?.offsetWidth){panel.querySelector('.title-news-back').click();return true;}panel.close();return true;}if(state==='resourceOffer'){bridge.resourceDismiss();close()}else if(['offer','permission'].includes(state))bridge.dismiss();else if(!['waitingNetwork','connecting','retrying','cancelling','download','verify','install','checking','resourceChecking'].includes(state))close();return true}
d.addEventListener('cancel',e=>{e.preventDefault();back()});
let applyAnnouncementConfig=null;
let applyStorageResult=null,activeTitleMenu=null,recordReleaseNotice=null;
let setNewsRefreshStatus=null;
window.AstralUpdateUI={receive,back,networkNotice,hasUpdateDialog:()=>d.open,appForeground(active){inForeground=active===true;syncForeground()},announcementConfig(x){applyAnnouncementConfig?.(x)},announcementStatus(x){setNewsRefreshStatus?.(x);updateStatus.announcement=({checking:'检测中',verified:'已验证有效配置',cached:'离线缓存可用',offline:'使用内置公告'})[x]||'未知状态'},storageResult(x){applyStorageResult?.(x)},resourceEvent(x){if(x.state==='resourceMetadata'){recordReleaseNotice?.('resource',x);return}if(x.state==='passiveResourceOffer'){queueForegroundOffer('resource',x);return}if(x.state==='resourceOffer')pendingOffers.resource=null;lastResourceEvent=x;recordUpdate('resource',x);if(x.state==='resourceDownload'||x.state==='resourceVerify'){if(!resourceRunning){resourceRunning=true;close()}resourceStatus(x.state==='resourceVerify'?'正在校验资源':'后台下载资源 · '+resourceDetail(x),x.state==='resourceVerify'?100:(x.size?Math.floor(x.bytes/x.size*100):100));return}if(resourceRunning&&['resourceComplete','resourceError','resourceIdle','resourcePrefetched','resourceAudioComplete'].includes(x.state)){resourceRunning=false;resourceStatus(x.state==='resourceAudioComplete'?'音频更新完成 · 下次启动生效':x.state==='resourcePrefetched'?'音频已缓存 · 完整更新后生效':x.state==='resourceComplete'?'资源已就绪 · 下次启动生效':x.state==='resourceError'?'资源下载未完成 · '+x.message:'资源下载已结束',null,true);return}state=x.state;switch(state){case 'resourceChecking':show('检查更新','','','正在验证独立资源清单…');break;case 'resourceOffer':resourceAuto=false;if(x.version)shownOffers.resource.add(x.version);resourceOfferIndex=x.modules;show('发现独立资源更新','资源版本 R'+String(x.version).padStart(4,'0'),'无需重新安装客户端'+(resourceSummary(x)?'\n'+resourceSummary(x):'')+(x.modules&&Object.keys(x.modules).length?'\n'+moduleSummary(x.modules):''),'预计下载 '+mb(x.size)+' MB · '+x.count+' 项资源');button('稍后',()=>{bridge.resourceDismiss();close()});if(x.audioAvailable&&typeof bridge.resourceAcceptAudio==='function')button('仅更新音频 · '+mb(x.audioBytes)+' MB',()=>bridge.resourceAcceptAudio());button('下载资源',()=>bridge.resourceAccept(),true);break;case 'resourceDownload':show('正在下载资源',mb(x.bytes)+' / '+mb(x.size)+' MB · '+Number(x.speed||0).toFixed(2)+' MB/s\n'+(resourceLabels[x.category]?resourceLabels[x.category]+' · ':'')+x.path,x.size?Math.floor(x.bytes/x.size*100):100);break;case 'resourceVerify':titleLoading('正在校验资源','验证并切换资源版本',100);break;case 'resourceAudioComplete':show('音频独立更新完成','','','新音频已校验并保存，下次启动生效，其他资源保持原版本。');button('关闭',close,true);break;case 'resourceComplete':show('资源更新完成','资源版本 R'+String(x.version).padStart(4,'0'),'',x.reusedOnly?'已复用本地资源，无需下载资源文件。下次启动自动生效。':'资源已校验并保存，下次启动自动生效。');button('下次启动生效',close,true);break;case 'resourceError':if(resourceAuto){resourceAuto=false;close();break}show('资源更新未完成','','',x.message);button('关闭',close,true);break;case 'resourceCurrent':if(resourceAuto){resourceAuto=false;close();break}show(x.noManifest?'暂无可用资源清单':'资源已是最新版本','','',x.noManifest?'当前客户端版本尚未发布独立资源清单。':'');button('关闭',close,true);break;default:close()}},resourceResult(x){if(state!=='resourcePreview')return;show(x.error?'资源检测未完成':'资源差异预览','','',x.error||('资源版本 '+x.resourceVersion+' · 未变更 '+x.unchanged+' 项 · 新增或变更 '+x.changed.length+' 项 · 移除 '+x.removed.length+' 项 · 预计 '+mb(x.downloadBytes)+' MB。仅预览，不安装。'));button('关闭',close,true)},start(){if(ready)return;ready=true;const title=document.getElementById('launchTitle');const b=document.createElement('button');b.id='astralUpdateCheck';b.textContent='检查更新';b.onclick=()=>{auto=false;bridge.check()};title?.append(b);const badge=document.createElement('button');badge.textContent='角标诊断';badge.dataset.badgeDiagnostics='true';badge.style.cssText='position:absolute;right:3%;bottom:28%;z-index:8;background:#edf8ffe8;color:#285b85;border:1px solid #9ac4e5;border-radius:6px;padding:8px 16px;min-height:44px;font:inherit';badge.onclick=()=>bridge.badgeDiagnostics();title?.append(badge);const resource=document.createElement('button');resource.id='astralResourceCheck';resource.textContent='资源更新';resource.style.cssText='position:absolute;right:3%;bottom:41%;z-index:8;background:#edf8ffe8;color:#285b85;border:1px solid #9ac4e5;border-radius:6px;padding:8px 16px;min-height:44px;font:inherit';resource.onclick=()=>{if(resourceRunning||checking||d.open)return;resourceAuto=false;state='resourceChecking';allCheck=false;show('检查更新','','','正在验证独立资源清单…');bridge.resourceCheck()};title?.append(resource);
const tools=document.createElement('div');tools.id='astralTitleTools';tools.innerHTML='<button type="button" data-panel="news"><span aria-hidden="true" class="title-entry-icon title-bell"></span>通知</button><button type="button" data-panel="menu"><span aria-hidden="true" class="title-entry-icon title-grid"></span>菜单</button>';title?.append(tools);
const panel=document.createElement('dialog');panel.id='astralTitlePanel';panel.setAttribute('aria-labelledby','astralTitlePanelHeading');document.body.append(panel);
let configuredNotices=[
 {id:'resource-r0002',category:'更新公告',date:'2026.12.04',title:'独立资源更新 R0002',summary:'资源增量更新通过实机验收',content:'R0002 已通过八项 Android 实机验收。支持独立资源检测、增量下载、签名校验与本地持久化，无须重新安装 APK。'},
 {id:'title-renewal',category:'开发动态',date:'2026.12.04',title:'Astral Title Renewal',summary:'星界档案标题界面重制',content:'标题界面蓝白简约风格重制代码已整合，等待实机验收。新版包含呼吸式进入提示、独立 MENU 与通知中心，并保留现有地区原画和标题音乐。'},
 {id:'network-notice',category:'问题通知',date:'2026.12.04',title:'资源更新网络说明',summary:'关于不同网络环境的更新连接',content:'当前实机环境已通过关闭 VPN 的资源更新测试。其他网络环境仍需验证；如遇连接异常，可通过 MENU 手动检查资源更新。'}
];
const releaseHistoryKey='astral.official-release-history.v1';
let releaseHistory=[];
try{
 const saved=JSON.parse(localStorage.getItem(releaseHistoryKey)||'[]');
 if(Array.isArray(saved))releaseHistory=saved.filter(n=>/^official-(client|resource)-[0-9-]+$/.test(n?.id||'')&&
  ['title','content','date'].every(k=>typeof n[k]==='string')).slice(0,40);
}catch{}
let notices=window.AstralReleaseNews.merge(configuredNotices,releaseHistory);
function syncNoticeFeed(){
 notices=window.AstralReleaseNews.merge(configuredNotices,releaseHistory);syncNewsDot();
 if(panel.open&&panel.dataset.kind==='news')refreshOpenNews?.();
}
recordReleaseNotice=(kind,x)=>{
 const d=new Date(),date=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('.');
 const n=window.AstralReleaseNews.note(kind,x,date,Number(window.AstralBuildCode));
 if(!n||releaseHistory.some(old=>old.id===n.id))return;
 releaseHistory=[n,...releaseHistory].slice(0,40);
 try{localStorage.setItem(releaseHistoryKey,JSON.stringify(releaseHistory))}catch{}
 syncNoticeFeed();
};
const newsKey='astral.news.read.v1';let readNews=new Set();try{const saved=JSON.parse(localStorage.getItem(newsKey)||'[]');if(Array.isArray(saved))readNews=new Set(saved.filter(v=>typeof v==='string'))}catch{}
const newsButton=tools.querySelector('[data-panel="news"]');const dot=document.createElement('i');dot.className='title-news-dot';dot.setAttribute('aria-hidden','true');newsButton.append(dot);
function syncNewsDot(){const unread=notices.filter(n=>!readNews.has(n.id)).length;dot.hidden=unread===0;newsButton.setAttribute('aria-label',unread?'通知，'+unread+' 条未读':'通知')}
function markNews(id){readNews.add(id);try{localStorage.setItem(newsKey,JSON.stringify([...readNews]))}catch{}syncNewsDot()}
syncNewsDot();
let announcementVersion=0;
let refreshOpenNews=null;
applyAnnouncementConfig=x=>{if(!Number.isInteger(x?.configVersion)||x.configVersion<=announcementVersion||!Array.isArray(x.notices))return;announcementVersion=x.configVersion;configuredNotices=x.notices;syncNoticeFeed()};
function renderNews(body){
 body.className='title-news-body';
 const node=(tag,cls,value)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(value!=null)e.textContent=value;return e;};
 const tabs=node('nav','title-news-tabs');tabs.setAttribute('aria-label','公告分类');
 const columns=node('div','title-news-columns'),list=node('div','title-news-list'),detail=node('article','title-news-detail');
 list.setAttribute('aria-label','公告列表');detail.setAttribute('aria-label','公告正文');columns.append(list,detail);
 const categories=['全部','更新','维护与问题'];
 let category='全部',selected=null,showArticle=false;
 const refresh=node('button','title-news-refresh','刷新');
 refresh.type='button';refresh.hidden=!bridge.refreshAnnouncements;
 refresh.onclick=()=>bridge.refreshAnnouncements?.();
 const syncStatus=node('p','title-news-sync');
 body.append(tabs,syncStatus,columns);
 syncStatus.setAttribute('role','status');
 syncStatus.hidden=true;
 setNewsRefreshStatus=state=>{
  refresh.disabled=state==='checking';
  const offline=state==='offline'||state==='cached';
  refresh.textContent=offline?'重试':'刷新';
  syncStatus.textContent=state==='checking'?'正在同步公告…':offline?'暂时无法连接，正在显示已有公告。':'';
  syncStatus.hidden=!syncStatus.textContent;
 };
 tabs.append(refresh);
 const returnToList=node('button','title-news-back','‹ 返回列表');
 returnToList.type='button';returnToList.hidden=true;
 returnToList.onclick=()=>{
  showArticle=false;columns.dataset.article='false';returnToList.hidden=true;
  list.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
 };

 const filtered=()=>notices.filter(n=>category==='全部'||(n.category==='问题通知'?'维护与问题':'更新')===category);
 const tagFor=n=>{const tag=node('span','title-news-tag',n.category);tag.dataset.category=n.category;return tag;};
 function draw(chooseFirst=false,preserveArticle=false){
  const articleScroll=preserveArticle?detail.scrollTop:0;
  const visible=filtered();
  let selection=visible.find(n=>n.id===selected);
  if(!selection&&chooseFirst)selection=visible[0];
  selected=selection?.id??null;
  const listScroll=list.scrollTop;
  list.replaceChildren();
  for(const n of visible){
   const item=node('button','title-news-card');item.type='button';item.setAttribute('aria-pressed',String(selected===n.id));
   const meta=node('div','title-news-meta');if(category==='全部')meta.append(tagFor(n));
   if(!readNews.has(n.id))meta.append(node('span','title-news-new','未读'));
   const date=node('time',null,n.date);date.dateTime=n.date.replaceAll('.','-');
   meta.append(date);item.append(meta,node('strong',null,n.title));
   item.onclick=()=>{
    selected=n.id;showArticle=true;markNews(n.id);draw();
    if(returnToList.offsetWidth)returnToList.focus();
    else list.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
   };
   list.append(item);
  }
  list.scrollTop=listScroll;
  columns.dataset.article=String(showArticle);
  returnToList.hidden=!showArticle;
  detail.replaceChildren(returnToList);
  if(!selection){detail.append(node('p','title-news-empty',visible.length?'请选择公告查看详情':'当前分类暂无公告'));return;}
  const banner=node('header','title-news-banner'),content=node('div','title-news-article');
  banner.append(tagFor(selection),node('h2',null,selection.title),node('time',null,selection.date));
  content.append(node('p',null,selection.content));detail.append(banner,content);detail.scrollTop=articleScroll;
 }
 for(const c of categories){
  const tab=node('button',null,c);tab.type='button';tab.setAttribute('aria-pressed',String(c===category));
  tab.onclick=()=>{category=c;selected=null;showArticle=false;list.scrollTop=0;for(const t of tabs.querySelectorAll('[aria-pressed]'))t.setAttribute('aria-pressed',String(t===tab));draw(true);};
  tabs.insertBefore(tab,refresh);
 }
 refreshOpenNews=()=>draw(false,true);draw(true);
}
function mountCenteredTitleMenu(){
 const details=document.createElement('div');
 details.className='atm-details';
 const configLine=document.createElement('strong');
 const storageLine=document.createElement('div');
 storageLine.className='atm-storage';
 storageLine.textContent='正在读取本地资源与缓存…';
 const modulePanel=document.createElement('div');
 modulePanel.className='atm-modules';
 const moduleDetails=document.createElement('details');
 const moduleHeading=document.createElement('summary');moduleHeading.textContent='资源模块';
 moduleDetails.open=true;
 moduleDetails.append(moduleHeading,modulePanel);
 const taskLine=document.createElement('div');
 taskLine.className='atm-tasks';
 const taskCards={};
 for(const [key,label] of [['client','客户端'],['resource','独立资源'],['announcement','独立公告']]){
  const card=document.createElement('div'),name=document.createElement('strong'),status=document.createElement('div'),bar=document.createElement('progress');
  name.textContent=label;bar.max=100;bar.setAttribute('aria-label',label+'进度');bar.hidden=true;
  card.append(name,status,bar);taskLine.append(card);taskCards[key]={status,bar};
 }
 details.append(configLine,storageLine,moduleDetails,taskLine);
 drawResourceModules(modulePanel,resourceIndex);
 const actions={
  all:()=>{allCheck=true;clientOnly=false;bridge.refreshAnnouncements?.();auto=false;bridge.check()},
  client:()=>{allCheck=false;clientOnly=true;auto=false;bridge.check()},
  resource:()=>{allCheck=false;resourceAuto=false;bridge.resourceCheck()},
  announcement:()=>{bridge.refreshAnnouncements?.();openPanel('news')},
  local:()=>bridge.importApk(),share:()=>bridge.shareApk(),
  cache:()=>bridge.clearUpdatePreviewCache?.(),badge:()=>bridge.badgeDiagnostics()
 };
 const menu=window.AstralTitleMenu.mount(panel,{
  version:window.AstralBuildVersion,
  buildCode:window.AstralBuildCode,
  details,
  run(key){
   if(key==='cancel'){if(resourceRunning&&lastResourceEvent?.state==='resourceDownload')bridge.resourceCancel?.();return}
   if(resourceRunning||checking||!Object.hasOwn(actions,key))return;
   panel.close();actions[key]();
  }
 });
 activeTitleMenu=menu;
 const drawTasks=()=>{
  for(const [key,{status,bar}] of Object.entries(taskCards)){
   const txt=updateStatus[key],value=updateProgress[key];
   if(status.textContent!==txt)status.textContent=txt;
   bar.hidden=value===null;if(value!==null)bar.value=value;
  }
  configLine.textContent='独立公告 · '+(announcementVersion?'C'+String(announcementVersion).padStart(4,'0'):'内置公告');
  const x=lastResourceEvent,downloading=resourceRunning&&x?.state==='resourceDownload';
  const label=downloading?'资源下载中 · '+resourceDetail(x):'正在校验资源';
  menu.running(resourceRunning,downloading,label);
 };
 drawTasks();
 const timer=setInterval(()=>{if(!panel.open||!taskLine.isConnected){clearInterval(timer);return}drawTasks()},500);
 applyStorageResult=x=>{
  if(!panel.open||!storageLine.isConnected)return;
  resourceIndex=x.resourceIndex||null;drawResourceModules(modulePanel,resourceIndex);
  storageLine.textContent='已保存资源 · '+(x.resourceVersion?'R'+String(x.resourceVersion).padStart(4,'0'):'内置资源')+
   '\n历史资源文件 '+mb(x.mediaBytes)+' MB · 资源下载缓存 '+mb(x.resourceStagingBytes)+' MB'+
   '\n安装包缓存 '+mb(x.apkBytes)+' MB · 公告缓存 '+mb(x.announcementBytes)+' MB'+
   '\n设备可用空间 '+mb(x.freeBytes)+' MB';
 };
 panel.showModal();
 bridge.updateStorage?.();
}
const openPanel=(kind,fromLobby=false)=>{
 if((resourceRunning&&kind!=='menu')||checking||d.open||panel.open||(!fromLobby&&(enter()?.disabled||title?.dataset.phase!=='ready')))return;
 panel.replaceChildren();panel.dataset.kind=kind;
 if(kind==='menu'){mountCenteredTitleMenu();return}
 activeTitleMenu=null;
 const head=document.createElement('header'),heading=document.createElement('div'),main=document.createElement('b'),sub=document.createElement('small'),exit=document.createElement('button'),body=document.createElement('section');
 heading.className='title-panel-heading';main.id='astralTitlePanelHeading';main.textContent='通知';sub.textContent='ASTRAL ARCHIVE / NEWS';
 heading.append(sub,main);head.append(heading);exit.textContent='×';exit.setAttribute('aria-label','关闭');exit.onclick=()=>panel.close();
 head.append(exit);panel.append(head,body);renderNews(body);panel.showModal();bridge.refreshAnnouncements?.();
};
window.AstralUpdateUI.openNews=()=>{
 if(document.getElementById('lobby')?.hidden)return false;
 openPanel('news',true);
 return panel.open&&panel.dataset.kind==='news';
};
panel.addEventListener('cancel',e=>{e.preventDefault();back()});
tools.querySelectorAll('button').forEach(el=>{
 el.setAttribute('aria-label',el.textContent);
 el.onclick=()=>openPanel(el.dataset.panel);
});
const center=document.createElement('button');
center.type='button';center.id='astralResourceEntry';center.textContent='资源中心';
center.onclick=()=>{
 openPanel('menu');
 if(panel.open&&panel.dataset.kind==='menu')activeTitleMenu?.resources();
};
title?.append(center);
b.style.display='none';badge.style.display='none';resource.style.display='none';
lastForegroundProbe=Date.now();bridge.refreshAnnouncements?.();allCheck=true;auto=true;lock(true);bridge.autoCheck();syncForeground();},manual(){if(resourceRunning||checking||d.open)return false;allCheck=true;clientOnly=false;auto=false;bridge.check();return true},manualResource(){if(resourceRunning||checking||d.open)return false;allCheck=false;resourceAuto=false;bridge.resourceCheck();return true}};
const quarkShare='https://pan.quark.cn/s/efa0b629955e#/list/share';
function openQuarkDownload(){
 if(window.AstralDevice?.openWorldLink)window.AstralDevice.openWorldLink(quarkShare);
 else window.open(quarkShare,'_blank','noopener,noreferrer');
}
const settingsUpdates=document.getElementById('astralSettingsUpdates');if(settingsUpdates){
 settingsUpdates.hidden=false;
 const manualDownload=document.createElement('button');
 manualDownload.type='button';
 manualDownload.textContent='夸克网盘备用下载';
 manualDownload.onclick=openQuarkDownload;
 settingsUpdates.append(manualDownload);
 const hint=document.createElement('p');
 hint.textContent='打开夸克网盘备用下载后登录获取安装包，适用于手动安装。';
 settingsUpdates.append(hint);
document.getElementById('astralSettingsUpdateUnavailable').hidden=true;for(const [id,action] of [['astralCheckUpdate','manual'],['astralCheckResources','manualResource']]){document.getElementById(id).onclick=()=>{if(window.AstralUpdateUI[action]())document.getElementById('dialog')?.close();else window.AstralMessage?.notify('已有更新任务正在进行')}}}
})();
