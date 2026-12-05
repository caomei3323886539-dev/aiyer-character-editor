(()=>{'use strict';
const style=document.createElement('style');style.textContent=`
dialog.astral-message:not([open]){display:none!important}
dialog.astral-message[open]{position:fixed!important;inset:0!important;margin:auto!important;display:flex!important;flex-direction:column;box-sizing:border-box;width:min(440px,84vw)!important;max-height:85dvh!important;padding:0!important;border:1px solid #a9c9ee!important;border-radius:16px!important;background:#f6faff!important;color:#244f80!important;box-shadow:0 14px 40px #203f7455!important;overflow:hidden;animation:astralMessageIn 160ms ease-out both}
dialog.astral-message::backdrop{background:#203c685f}
.astral-message .am-head{padding:12px 16px;background:linear-gradient(90deg,#e1effff0,#f6fbffee),url('assets/character/header.png') center/cover no-repeat;border-bottom:1px solid #c8def4}
.astral-message .am-head h2{margin:0;font-size:clamp(16px,4.4dvh,23px);color:#214e84}
.astral-message .am-body{padding:18px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;font-size:clamp(14px,3.5dvh,18px);line-height:1.55}
.astral-message .am-actions{display:flex;justify-content:flex-end;gap:10px;padding:12px 16px;border-top:1px solid #d8e7f6;flex-shrink:0}
.astral-message button{min-height:44px;min-width:90px;border:1px solid #b7d2ef!important;border-radius:9px!important;background:#fff!important;color:#275a91!important;box-shadow:none!important;font:inherit;touch-action:manipulation;padding:8px 14px!important}
.astral-message button.am-primary{background:#397fc9!important;color:#fff!important;border-color:#397fc9!important}
.astral-message button:active{transform:scale(.96);filter:brightness(1.07)}
.astral-toast{position:fixed;bottom:max(5dvh,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);z-index:10000;max-width:84vw;padding:10px 20px;border:1px solid #b2d2f2;border-radius:12px;background:#f5faff;color:#24548a;box-shadow:0 5px 20px #1e4b7633;font-size:clamp(12px,3.2dvh,17px);pointer-events:none;overflow-wrap:anywhere}
.astral-toast[hidden]{display:none!important}
.astral-toast[data-kind="error"]{border-color:#c9a4a4;color:#8b4141}
@keyframes astralMessageIn{from{opacity:0;transform:scale(.97)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){dialog.astral-message[open]{animation:none}.astral-message button:active{transform:none}}
`;document.head.append(style);
const dlg=document.createElement('dialog');dlg.className='astral-message';dlg.setAttribute('aria-labelledby','astralMessageTitle');dlg.setAttribute('aria-describedby','astralMessageBody');document.body.append(dlg);
const toast=document.createElement('div');toast.className='astral-toast';toast.hidden=true;toast.setAttribute('role','status');toast.setAttribute('aria-live','polite');document.body.append(toast);
let pending=null,timer=0;
function finish(value){if(!pending)return false;const old=pending;pending=null;if(dlg.open)dlg.close();old.resolve(value);return true}
function show(message,opts={}){if(pending)return Promise.resolve(false);window.AstralSelect?.close();return new Promise(resolve=>{pending={resolve};dlg.replaceChildren();const head=document.createElement('div');head.className='am-head';const title=document.createElement('h2');title.id='astralMessageTitle';title.textContent=opts.title||'星界档案';head.append(title);const body=document.createElement('div');body.className='am-body';body.id='astralMessageBody';body.textContent=String(message);const actions=document.createElement('div');actions.className='am-actions';let cancel=null;if(opts.confirm){cancel=document.createElement('button');cancel.type='button';cancel.textContent='取消';cancel.onclick=()=>finish(false);actions.append(cancel)}const ok=document.createElement('button');ok.type='button';ok.className='am-primary';ok.textContent=opts.ok||'确定';ok.onclick=()=>finish(true);actions.append(ok);dlg.append(head,body,actions);try{dlg.showModal();(cancel||ok).focus({preventScroll:true})}catch{finish(false)}})}
dlg.addEventListener('cancel',e=>{e.preventDefault();finish(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&pending){e.preventDefault();e.stopImmediatePropagation();finish(false)}},true);
function notify(message,kind='info'){clearTimeout(timer);toast.dataset.kind=kind;toast.textContent=String(message);toast.hidden=false;timer=setTimeout(()=>{toast.hidden=true},2800)}
window.AstralMessage=Object.freeze({confirm:(message,opts={})=>show(message,{...opts,confirm:true}),notice:(message,opts={})=>show(message,opts),notify,back:()=>finish(false)});
})();
