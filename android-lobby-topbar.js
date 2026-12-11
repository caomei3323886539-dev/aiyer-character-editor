(()=>{'use strict';
const base='assets/lobby-topbar/',top=document.querySelector('#lobby .top'),choose=document.getElementById('choose'),settings=document.getElementById('settings');if(!top||!choose||!settings)return;
const css=document.createElement('style');css.textContent=`
#lobby .top.astral-topbar{position:absolute;top:max(2.5%,env(safe-area-inset-top));left:max(2%,env(safe-area-inset-left));right:max(2%,env(safe-area-inset-right));display:grid!important;grid-template-columns:minmax(0,1.48fr) minmax(0,1.02fr) minmax(0,1.35fr) minmax(0,1.35fr) auto;align-items:center;justify-content:stretch;gap:clamp(3px,.65vw,12px);z-index:8;color:#214b80}
#lobby .top.astral-topbar>div{min-width:0}
#lobby .top.astral-topbar .at-identity{gap:clamp(3px,.6vw,8px)}
#lobby .top.astral-topbar .at-resource{gap:clamp(2px,.45vw,7px)}
#lobby .astral-topbar .at-identity,#lobby .astral-topbar .at-resource{position:relative;box-sizing:border-box;display:flex;align-items:center;min-width:0;height:clamp(36px,8.8dvh,58px);padding:0 9%;border:0;border-radius:7px;overflow:hidden;white-space:nowrap;background:#f6faff;color:#234a7e;font-size:clamp(11px,2.9dvh,22px);font-weight:700;box-shadow:0 1px 3px #244e8133}
#lobby .astral-topbar .at-identity{background:#264f83;color:white;gap:6px;justify-content:flex-start;padding:0 13% 0 11%;height:clamp(39px,9.8dvh,64px)}
#lobby .astral-topbar .at-resource{justify-content:space-between;gap:4px;padding:0 8%}
#lobby .astral-topbar .at-art-ready{background:var(--at-art) center/100% 100% no-repeat!important;box-shadow:none!important}
#lobby .astral-topbar .at-label{flex:none;font-size:.82em}
#lobby .astral-topbar .at-name{overflow:hidden;text-overflow:ellipsis;min-width:0}
#lobby .astral-topbar .at-permission{flex:none;color:#e4f5ff;font-size:.84em}
#lobby .astral-topbar .at-resource img{width:clamp(18px,5.9dvh,38px);height:clamp(18px,5.9dvh,38px);object-fit:contain;flex:none}
#lobby .astral-topbar .at-value{min-width:0;flex:1;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:var(--at-size,1em)}
#lobby .astral-topbar .at-actions{display:flex!important;align-items:center;gap:clamp(2px,.45vw,8px)!important}
#lobby .astral-topbar .at-actions button.top-art{position:relative;box-sizing:border-box;min-width:44px;width:clamp(44px,9dvh,64px);height:clamp(44px,8.8dvh,58px);border:0!important;border-radius:7px;padding:0!important;background:#f6faff!important;color:#245c9d!important;font-size:22px;box-shadow:none!important;touch-action:manipulation}
#lobby .astral-topbar .at-actions button.top-art.at-art-ready{background:var(--at-art) center/contain no-repeat!important;color:transparent!important}
#lobby .astral-topbar .at-recruit img{display:block;width:83%;height:83%;object-fit:contain;margin:auto;pointer-events:none}
#lobby .astral-topbar .at-actions button.top-art:active{transform:scale(.93);filter:brightness(1.08)}
#lobby .astral-topbar .at-actions button.top-art.at-bounce{animation:astralTopBounce 210ms ease-out both}
@keyframes astralTopBounce{0%{transform:scale(.93)}60%{transform:scale(1.025)}100%{transform:scale(1)}}
@media(max-width:660px){#lobby .astral-topbar .at-label{font-size:.72em}#lobby .top.astral-topbar{grid-template-columns:minmax(0,1.35fr) minmax(0,.95fr) minmax(0,1.1fr) minmax(0,1.1fr) auto;gap:3px}#lobby .astral-topbar .at-resource{padding:0 6%}}
@media(orientation:portrait){#lobby .top.astral-topbar{grid-template-columns:repeat(6,minmax(0,1fr));grid-template-rows:auto auto}#lobby .astral-topbar .at-identity{grid-column:1/4;grid-row:1;height:44px}#lobby .astral-topbar .at-actions{grid-column:4/7;grid-row:1;justify-content:end}#lobby .astral-topbar .at-actions button.top-art{width:44px;height:44px}#lobby .astral-topbar .at-resource{grid-column:span 2;height:38px;font-size:12px}#lobby .astral-topbar .at-resource img{width:24px;height:24px}}
@media(orientation:landscape) and (max-height:360px){#lobby .astral-topbar .at-identity{font-size:12px}#lobby .astral-topbar .at-resource{font-size:12px}}
#lobby .astral-topbar .at-resource:focus-visible,#lobby .astral-topbar .at-actions button:focus-visible{outline:2px solid #72b4f1;outline-offset:1px}
#lobby .astral-topbar .at-resource button{background:none}

#lobby .astral-topbar .at-identity{text-shadow:0 1px 2px #10294c;filter:drop-shadow(0 1px 3px rgba(104,170,245,calc(var(--astral-night-weight,0)*.30)))}
#lobby .astral-topbar .at-resource{filter:drop-shadow(0 1px 2px rgba(12,36,72,calc(.10 + var(--astral-night-weight,0)*.17)))}
@media(prefers-reduced-motion:reduce){#lobby .astral-topbar .at-actions button.top-art.at-bounce{animation:none}#lobby .astral-topbar .at-actions button.top-art:active{transform:none}}
`;document.head.append(css);
function el(tag,parent,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;parent.append(e);return e}
function setArt(node,file){const image=new Image();const src=base+file+'.png';image.onload=()=>{node.style.setProperty('--at-art','url("'+src+'")');node.classList.add('at-art-ready')};image.src=src}
top.classList.add('astral-topbar');top.replaceChildren();
const identity=el('div',top,'at-identity');identity.setAttribute('aria-label','权限未同步，访客');el('span',identity,'at-permission','权限 —');el('span',identity,'','/');el('span',identity,'at-name','访客');setArt(identity,'identity');
identity.tabIndex=0;identity.setAttribute('role','button');
const openAccount=()=>window.AstralAccountUI?.open();
identity.addEventListener('click',openAccount);
identity.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openAccount()}});
function paintAccount(){const a=window.AstralAccountUI?.state()?.account;identity.querySelector('.at-name').textContent=a?.nickname||'访客';identity.querySelector('.at-permission').textContent=a?({player:'权限 Lv.1',tester:'权限 Lv.3',admin:'权限 Lv.4',owner:'权限 Lv.5'}[a.authority]||'权限 —'):'权限 —';identity.setAttribute('aria-label',a?'账号 '+a.nickname+'，UID '+a.uid:'账号入口，访客')}
window.addEventListener('astral-account-change',paintAccount);paintAccount();

function valueText(v){if(typeof v==='number'&&(!Number.isSafeInteger(v)||v<0))return '—';const s=String(v??'');if(!/^\d+$/.test(s))return '—';return s.replace(/^0+(?=\d)/,'').replace(/\B(?=(\d{3})+(?!\d))/g,',')}
function compactText(v){const s=v.replace(/,/g,'');if(!/^\d+$/.test(s)||s.length<5)return v;const group=Math.floor((s.length-1)/4);const suffix=['','万','亿','万亿','亿亿'][group];if(!suffix)return s[0]+'.'+s.slice(1,3)+'e'+(s.length-1);const cut=s.length-group*4;const frac=s.slice(cut,cut+2).replace(/0+$/,'');return s.slice(0,cut)+(frac?'.'+frac:'')+suffix}
const values=new Map();
function fit(node){const exact=values.get(node);if(exact===undefined||!node.clientWidth)return;node.textContent=exact;node.style.setProperty('--at-size','1em');for(const size of ['1em','.91em','.80em','.72em']){node.style.setProperty('--at-size',size);if(node.scrollWidth<=node.clientWidth+1)return}node.textContent=compactText(exact);if(node.scrollWidth>node.clientWidth+1)node.style.setProperty('--at-size','.65em')}
function paint(node,v){const exact=valueText(v);values.set(node,exact);node.title=exact;node.setAttribute('aria-label',exact==='—'?'未同步':exact);node.textContent=exact;fit(node)}
let fitFrame=0;
function fitAll(){for(const node of values.keys())fit(node)}
function scheduleFit(){if(fitFrame)return;fitFrame=requestAnimationFrame(()=>{fitFrame=0;fitAll()})}
function resource(label,icon){const panel=el('div',top,'at-resource');panel.setAttribute('aria-label',label);if(icon){const im=el('img',panel);im.src='assets/currency/'+icon+'.png';im.alt='';}else el('span',panel,'at-label',label);const value=el('span',panel,'at-value','—');if(icon){panel.tabIndex=0;panel.setAttribute('role','button');const details=()=>{const exact=values.get(value);window.AstralMessage.notice(exact==='—'?'余额尚未同步，独立账号与资源系统尚未接入。':exact,{title:label})};panel.onclick=details;panel.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();details()}}}setArt(panel,'resource-bar');return {panel,value}}
const count=resource('角色档案'),inmana=resource('因玛那','inmana'),starstone=resource('星石','starstone');
function refresh(n){if(!Number.isSafeInteger(n)||n<0)n=window.AstralArchiveStore.read().list.length;paint(count.value,n);count.panel.setAttribute('aria-label','角色档案 '+n)}
// Balances and authority are deliberately unknown until authenticated account data exists.
paint(inmana.value,null);paint(starstone.value,null);
inmana.panel.setAttribute('aria-label','因玛那，余额未同步');starstone.panel.setAttribute('aria-label','星石，余额未同步');
const actions=el('div',top,'at-actions');actions.append(choose);choose.textContent='🔁';setArt(choose,'switch');
const mail=el('button',actions,'top-art','✉');mail.id='astralOpenMailbox';mail.type='button';
const mailDot=el('i',mail,'astral-mail-top-dot');mailDot.setAttribute('aria-hidden','true');
function paintMail(){const n=window.AstralMailbox?.unreadCount()||0;mailDot.hidden=!n;mail.setAttribute('aria-label',n?'邮箱，'+n+' 封未读':'邮箱')}
mail.onclick=()=>{if(!window.AstralMailbox?.open())window.AstralMessage.notice('暂时无法打开邮箱。',{title:'邮箱'})};setArt(mail,'mail');paintMail();window.addEventListener('astral-mailbox-change',paintMail);
const recruit=el('button',actions,'top-art at-recruit');recruit.id='astralOpenRecruit';recruit.type='button';recruit.title='招募';recruit.setAttribute('aria-label','招募');
const recruitArt=el('img',recruit);recruitArt.alt='';recruitArt.src='assets/recruitment/invitation.png';recruit.onclick=()=>location.assign('astral-recruit.html');
actions.append(settings);setArt(settings,'settings');
for(const b of [choose,mail,recruit,settings]){let pressed=false;const clear=()=>{pressed=false;b.classList.remove('at-bounce')};b.addEventListener('pointerdown',e=>{if(!e.isPrimary||e.button!==0)return;clear();pressed=true});b.addEventListener('pointerup',()=>{if(!pressed)return;pressed=false;b.classList.add('at-bounce')});for(const ev of ['pointercancel','pointerleave','lostpointercapture','blur'])b.addEventListener(ev,clear);b.addEventListener('animationend',e=>{if(e.animationName==='astralTopBounce')b.classList.remove('at-bounce')})}
window.AstralLobbyTopbar=Object.freeze({refresh});refresh();window.addEventListener('storage',()=>refresh());window.addEventListener('focus',()=>{refresh();fitAll()});window.addEventListener('resize',scheduleFit);if(typeof ResizeObserver==='function'){const ro=new ResizeObserver(scheduleFit);ro.observe(top)}if(document.fonts){document.fonts.ready.then(scheduleFit);document.fonts.addEventListener('loadingdone',scheduleFit)}document.addEventListener('visibilitychange',()=>{if(!document.hidden){refresh();fitAll()}});
})();
