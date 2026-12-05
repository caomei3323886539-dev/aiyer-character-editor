(()=>{'use strict';
const bindings=new WeakMap();let active=null;
const style=document.createElement('style');style.textContent=`
select.astral-native-select[hidden]{display:none!important}
.astral-select-trigger{box-sizing:border-box;display:flex!important;align-items:center;justify-content:space-between;gap:8px;width:100%;min-width:0;min-height:44px;padding:8px 12px!important;border:1px solid #b7d1ee!important;border-radius:9px!important;background:#f7fbff!important;color:#254f82!important;font:inherit!important;text-align:left!important;box-shadow:none!important;touch-action:manipulation}
.astral-select-trigger .astral-select-value{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.astral-select-trigger .astral-select-arrow{color:#4387d4;flex:none;font-size:1.15em}
.astral-select-trigger[aria-expanded="true"]{border-color:#568fdf!important;background:#e9f4ff!important}
.ac-editor.ac-v4 .ac-toolbar .astral-select-trigger{width:auto;max-width:48%;flex-shrink:0}
.astral-select-trigger:disabled{opacity:.55}
dialog.astral-select-dialog{position:fixed!important;inset:0!important;margin:auto!important;box-sizing:border-box;width:min(460px,82vw)!important;max-width:calc(100vw - 24px)!important;max-height:84dvh!important;padding:0!important;border:1px solid #a7c9ee!important;border-radius:16px!important;background:#f4f9ff!important;color:#204b80!important;overflow:hidden!important;box-shadow:0 14px 45px #193f7855!important}
dialog.astral-select-dialog:not([open]){display:none!important}
dialog.astral-select-dialog[open]{display:flex!important;flex-direction:column;animation:astralSelectIn 160ms cubic-bezier(.2,.75,.25,1) both}
dialog.astral-select-dialog::backdrop{background:rgba(24,58,103,.38)}
.astral-select-dialog .as-head{flex:none;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 16px;background:linear-gradient(100deg,#e2efffef,#f6fbffee),url('assets/character/header.png') center/cover no-repeat;border-bottom:1px solid #ccdef3}
.astral-select-dialog .as-head h2{margin:0;font-size:clamp(16px,4.5dvh,23px);color:#214f87}
.astral-select-dialog button{font:inherit;box-sizing:border-box;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;box-shadow:none!important}
.astral-select-dialog .as-close{flex:none;min-height:44px;padding:6px 14px;border:1px solid #c1d9f1;border-radius:9px;background:#fff;color:#285b96}
.astral-select-dialog .as-options{padding:10px;min-height:0;overflow:auto;overscroll-behavior:contain;display:grid;gap:6px;scrollbar-width:thin}
.astral-select-dialog .as-option{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:44px;width:100%;padding:10px 14px;text-align:left;border:1px solid #d7e6f6;border-radius:9px;background:white;color:#244b78;font-size:clamp(14px,3.8dvh,19px);transition:transform 90ms ease,background 90ms ease}
.astral-select-dialog .as-option[aria-checked="true"]{border-color:#8cb8ef;background:#deedff;color:#18569f;font-weight:700}
.astral-select-dialog .as-option:active{transform:scale(.975);background:#cee5ff}
.astral-select-dialog .as-option:focus-visible,.astral-select-trigger:focus-visible{outline:2px solid #407fd1;outline-offset:-2px}
.astral-select-dialog .as-option:disabled{opacity:.5}
.astral-select-dialog .as-mark{color:#347cd3;flex:none;width:1.2em;text-align:center}
.astral-select-dialog .as-empty{padding:14px;color:#5c7596}
@keyframes astralSelectIn{from{opacity:0;transform:translateY(6px) scale(.97)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){dialog.astral-select-dialog[open]{animation:none}.astral-select-dialog .as-option{transition:none}.astral-select-dialog .as-option:active{transform:none}}
`;document.head.append(style);
const dlg=document.createElement('dialog');dlg.className='astral-select-dialog';dlg.setAttribute('aria-labelledby','astralSelectHeading');document.body.append(dlg);
function sync(select){const b=bindings.get(select);if(!b)return;b.value.textContent=select.selectedOptions[0]?.textContent||'未选择';b.button.disabled=select.disabled||!select.options.length}
function close(restore=true){const old=active;active=null;if(old)old.button.setAttribute('aria-expanded','false');if(dlg.open)dlg.close();if(restore&&old?.button.isConnected&&!old.button.closest('[hidden]'))old.button.focus({preventScroll:true});return !!old}
function open(select){const b=bindings.get(select);if(!b||b.button.disabled||!select.isConnected)return;close(false);active={select,button:b.button};b.button.setAttribute('aria-expanded','true');dlg.replaceChildren();
 const head=document.createElement('div');head.className='as-head';const h=document.createElement('h2');h.id='astralSelectHeading';h.textContent='请选择'+b.title;const cancel=document.createElement('button');cancel.type='button';cancel.className='as-close';cancel.textContent='取消';cancel.onclick=()=>close();head.append(h,cancel);
 const list=document.createElement('div');list.className='as-options';list.setAttribute('role','radiogroup');list.setAttribute('aria-labelledby',h.id);dlg.append(head,list);
 for(const [i,opt] of Array.from(select.options).entries()){const row=document.createElement('button');row.type='button';row.className='as-option';row.setAttribute('role','radio');row.setAttribute('aria-checked',String(i===select.selectedIndex));row.disabled=opt.disabled||!!(opt.parentElement?.tagName==='OPTGROUP'&&opt.parentElement.disabled);const label=document.createElement('span');label.textContent=opt.textContent;const mark=document.createElement('span');mark.className='as-mark';mark.setAttribute('aria-hidden','true');mark.textContent=i===select.selectedIndex?'✓':'';row.append(label,mark);row.onclick=()=>{if(active?.select!==select||!select.isConnected){close(false);return}if(row.disabled||select.disabled||select.options[i]!==opt){close();sync(select);return}const changed=select.selectedIndex!==i;select.selectedIndex=i;sync(select);close();if(changed){select.dispatchEvent(new Event('input',{bubbles:true}));select.dispatchEvent(new Event('change',{bubbles:true}))}};list.append(row)}
 dlg.showModal();const selected=list.querySelector('[aria-checked="true"]:not(:disabled)')||list.querySelector('button:not(:disabled)')||cancel;selected.focus({preventScroll:true});if(selected!==cancel)list.scrollTop=Math.max(0,selected.offsetTop-list.offsetTop-list.clientHeight/2);
}
function enhance(select,title){if(!select||select.multiple)return null;if(bindings.has(select)){sync(select);return bindings.get(select).button}const button=document.createElement('button');button.type='button';button.className='astral-select-trigger';button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-expanded','false');button.setAttribute('aria-label',title);const value=document.createElement('span');value.className='astral-select-value';const arrow=document.createElement('span');arrow.className='astral-select-arrow';arrow.setAttribute('aria-hidden','true');arrow.textContent='⌄';button.append(value,arrow);select.classList.add('astral-native-select');select.hidden=true;select.tabIndex=-1;select.setAttribute('aria-hidden','true');select.after(button);bindings.set(select,{button,value,title});button.onclick=e=>{e.preventDefault();e.stopPropagation();sync(select);open(select)};select.addEventListener('change',()=>sync(select));sync(select);return button}
dlg.addEventListener('cancel',e=>{e.preventDefault();close()});dlg.addEventListener('click',e=>{if(e.target!==dlg)return;const r=dlg.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&active){e.preventDefault();e.stopImmediatePropagation();close()}},true);
window.AstralSelect=Object.freeze({enhance,sync,back:()=>close(),close:()=>close(false)});
})();
