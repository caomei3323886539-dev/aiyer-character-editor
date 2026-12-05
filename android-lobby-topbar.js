(()=>{'use strict';
const base='assets/lobby-topbar/',top=document.querySelector('#lobby .top'),choose=document.getElementById('choose'),settings=document.getElementById('settings');if(!top||!choose||!settings)return;
const css=document.createElement('style');css.textContent=`
#lobby .top.astral-topbar{position:absolute;top:max(2.5%,env(safe-area-inset-top));left:max(2%,env(safe-area-inset-left));right:max(2%,env(safe-area-inset-right));display:grid!important;grid-template-columns:minmax(0,1.65fr) minmax(0,1.05fr) minmax(0,1.25fr) minmax(0,1.25fr) auto;align-items:center;justify-content:stretch;gap:clamp(3px,.65vw,12px);z-index:8;color:#214b80}
#lobby .top.astral-topbar>div{min-width:0;gap:0}
#lobby .astral-topbar .at-identity,#lobby .astral-topbar .at-resource{position:relative;box-sizing:border-box;display:flex;align-items:center;min-width:0;height:clamp(34px,8.8dvh,62px);padding:0 9%;border:0;border-radius:7px;overflow:hidden;white-space:nowrap;background:#f6faff;color:#234a7e;font-size:clamp(11px,2.9dvh,22px);font-weight:700;box-shadow:0 1px 3px #244e8133}
#lobby .astral-topbar .at-identity{background:#264f83;color:white;gap:6px;justify-content:flex-start;padding:0 10%;height:clamp(37px,10dvh,72px)}
#lobby .astral-topbar .at-resource{justify-content:space-between;gap:4px;padding:0 8%}
#lobby .astral-topbar .at-art-ready{background:var(--at-art) center/100% 100% no-repeat!important;box-shadow:none!important}
#lobby .astral-topbar .at-label{flex:none;font-size:.82em}
#lobby .astral-topbar .at-name{overflow:hidden;text-overflow:ellipsis;min-width:0}
#lobby .astral-topbar .at-permission{flex:none;color:#e4f5ff;font-size:.84em}
#lobby .astral-topbar .at-resource img{width:clamp(19px,6.1dvh,46px);height:clamp(19px,6.1dvh,46px);object-fit:contain;flex:none}
#lobby .astral-topbar .at-value{min-width:0;flex:1;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:var(--at-size,1em)}
#lobby .astral-topbar .at-actions{display:flex!important;align-items:center;gap:clamp(2px,.45vw,8px)!important}
#lobby .astral-topbar .at-actions button.top-art{position:relative;box-sizing:border-box;min-width:32px;width:clamp(32px,9dvh,64px);height:clamp(32px,8.8dvh,62px);border:0!important;border-radius:7px;padding:0!important;background:#f6faff!important;color:#245c9d!important;font-size:22px;box-shadow:none!important;touch-action:manipulation}
#lobby .astral-topbar .at-actions button.top-art.at-art-ready{background:var(--at-art) center/contain no-repeat!important;color:transparent!important}
#lobby .astral-topbar .at-actions button.top-art:active{transform:scale(.93);filter:brightness(1.08)}
#lobby .astral-topbar .at-actions button.top-art.at-bounce{animation:astralTopBounce 210ms ease-out both}
@keyframes astralTopBounce{0%{transform:scale(.93)}60%{transform:scale(1.025)}100%{transform:scale(1)}}
@media(max-width:660px){#lobby .astral-topbar .at-label{font-size:.72em}#lobby .top.astral-topbar{grid-template-columns:minmax(0,1.35fr) minmax(0,.95fr) minmax(0,1.1fr) minmax(0,1.1fr) auto;gap:3px}#lobby .astral-topbar .at-resource{padding:0 6%}}
@media(orientation:portrait){#lobby .top.astral-topbar{grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:auto auto}#lobby .astral-topbar .at-identity{grid-column:1/3;grid-row:1}#lobby .astral-topbar .at-actions{grid-column:3;grid-row:1;justify-content:end}}
@media(prefers-reduced-motion:reduce){#lobby .astral-topbar .at-actions button.top-art.at-bounce{animation:none}#lobby .astral-topbar .at-actions button.top-art:active{transform:none}}
`;document.head.append(css);
function el(tag,parent,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;parent.append(e);return e}
function setArt(node,file){const image=new Image();const src=base+file+'.png';image.onload=()=>{node.style.setProperty('--at-art','url("'+src+'")');node.classList.add('at-art-ready')};image.src=src}
top.classList.add('astral-topbar');top.replaceChildren();
const identity=el('div',top,'at-identity');identity.setAttribute('aria-label','权限未同步，访客');el('span',identity,'at-permission','权限 —');el('span',identity,'','/');el('span',identity,'at-name','访客');setArt(identity,'identity');
function valueText(v){const s=String(v??'');if(!/^\d+$/.test(s))return '—';return s.replace(/\B(?=(\d{3})+(?!\d))/g,',')}
function paint(node,v){const exact=valueText(v);node.textContent=exact;node.title=exact;node.style.setProperty('--at-size',exact.length>14?'.68em':exact.length>10?'.80em':exact.length>7?'.91em':'1em')}
function resource(label,icon){const panel=el('div',top,'at-resource');panel.setAttribute('aria-label',label);if(icon){const im=el('img',panel);im.src='assets/currency/'+icon+'.png';im.alt='';}else el('span',panel,'at-label',label);const value=el('span',panel,'at-value','—');setArt(panel,'resource-bar');return {panel,value}}
const count=resource('角色档案'),inmana=resource('因玛那','inmana'),starstone=resource('星石','starstone');
function refresh(n){if(!Number.isSafeInteger(n)||n<0)n=window.AstralArchiveStore.read().list.length;paint(count.value,n);count.panel.setAttribute('aria-label','角色档案 '+n)}
// Balances and authority are deliberately unknown until authenticated account data exists.
paint(inmana.value,null);paint(starstone.value,null);
inmana.panel.setAttribute('aria-label','因玛那，余额未同步');starstone.panel.setAttribute('aria-label','星石，余额未同步');
const actions=el('div',top,'at-actions');actions.append(choose);choose.textContent='↻';setArt(choose,'switch');
const mail=el('button',actions,'top-art','✉');mail.type='button';mail.setAttribute('aria-label','邮箱');mail.onclick=()=>window.AstralMessage.notice('邮箱系统尚未接入。',{title:'邮箱'});setArt(mail,'mail');
actions.append(settings);setArt(settings,'settings');
for(const b of [choose,mail,settings]){b.addEventListener('pointerdown',()=>b.classList.remove('at-bounce'));b.addEventListener('pointerup',()=>b.classList.add('at-bounce'));b.addEventListener('pointercancel',()=>b.classList.remove('at-bounce'));b.addEventListener('animationend',e=>{if(e.animationName==='astralTopBounce')b.classList.remove('at-bounce')})}
window.AstralLobbyTopbar=Object.freeze({refresh});refresh();window.addEventListener('storage',()=>refresh());window.addEventListener('focus',()=>refresh());
})();
