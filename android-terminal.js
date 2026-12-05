(()=>{
'use strict';
const t=$('terminal'),base='assets/terminal-v3/',legacy='assets/terminal-v2/';
let active=false,fromTerminal=false,busy=false,poll=0;
const style=document.createElement('style');
style.textContent=`
#terminal.terminal-v3{position:fixed!important;inset:0!important;width:100vw!important;height:100dvh!important;max-width:none!important;max-height:none!important;aspect-ratio:auto!important;transform:none!important;opacity:1!important;z-index:90!important;display:block;overflow:hidden;isolation:isolate;border:0!important;border-radius:0!important;background:#d7eaff!important;transition:none!important}
#terminal.terminal-v3::before,#terminal.terminal-v3::after{content:none!important;display:none!important}
#terminal.terminal-v3[hidden]{display:none!important}
body.terminal-active #nav{visibility:hidden!important;pointer-events:none!important}
#terminal.terminal-v3 .u-background{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center;z-index:0;pointer-events:none}
#terminal.terminal-v3 .u-person{position:absolute;left:3%;bottom:7%;width:34%;height:76%;object-fit:contain;object-position:center bottom;pointer-events:none;z-index:1}
#terminal.terminal-v3 .u-header{position:absolute;left:max(1.7%,env(safe-area-inset-left));top:max(3.5%,env(safe-area-inset-top));height:7%;display:flex;align-items:center;gap:.65em;z-index:3;color:#183e81;font-size:clamp(13px,3.4dvh,28px);font-weight:800;background:#f4f9ffeb;border-radius:999px;padding-right:1.2em;box-shadow:0 1px 3px #397bc331}
#terminal.terminal-v3 button{appearance:none;-webkit-appearance:none;box-sizing:border-box;border:0!important;background:transparent!important;box-shadow:none!important;cursor:pointer;touch-action:manipulation;margin:0!important;padding:0!important;min-width:0!important;min-height:0!important;-webkit-tap-highlight-color:transparent;transition:filter 140ms ease,transform 140ms ease}
#terminal.terminal-v3 button:active{transform:scale(.975);filter:brightness(1.1)}
#terminal.terminal-v3 button:focus-visible{outline:2px solid #386fdf;outline-offset:2px}
#terminal.terminal-v3 .u-back{height:100%;width:auto;aspect-ratio:114/64;display:block;overflow:hidden;border-radius:999px!important}
#terminal.terminal-v3 .u-back img{display:block;width:100%;height:100%;object-fit:contain}
#terminal.terminal-v3 #terminalCards{position:absolute!important;right:max(3.6%,env(safe-area-inset-right));top:48.7%;left:auto!important;bottom:auto!important;width:min(56vw,105dvh);height:auto!important;transform:translateY(-50%);display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:auto auto auto;gap:1.8dvh 1vw;align-items:start;justify-items:stretch;min-height:0;overflow:visible!important;padding:0!important;z-index:2}
#terminal.terminal-v3 #terminalCards button{position:relative!important;display:block!important;flex:none!important;width:100%!important;height:auto!important;aspect-ratio:2.53/1!important;overflow:hidden!important;border-radius:0!important;animation:none!important;text-align:left;isolation:isolate}
#terminal.terminal-v3 #terminalCards button:first-child{grid-column:1/-1;aspect-ratio:949/206!important}
#terminal.terminal-v3 #terminalCards button img{position:absolute!important;inset:0!important;display:block;width:100%!important;height:100%!important;object-fit:contain!important;pointer-events:none}
#terminal.terminal-v3 #terminalCards button.is-fallback img{object-fit:cover!important}
#terminal.terminal-v3 #terminalCards button.is-fallback{border-radius:10px!important;background:#e4f0ff!important}
#terminal.terminal-v3 #terminalCards button .u-label{position:absolute!important;left:5%!important;right:5%!important;bottom:7%!important;margin:0!important;white-space:nowrap;font-size:clamp(11px,3.2dvh,24px)!important;font-weight:800;color:#183e81;text-shadow:0 0 3px white,0 0 7px white;display:none!important}
#terminal.terminal-v3 #terminalCards button.is-fallback .u-label{display:block!important}
@media(orientation:portrait){#terminal.terminal-v3 .u-person{left:0;width:40%;height:50%;bottom:5%}#terminal.terminal-v3 #terminalCards{right:3%;width:60vw;top:55%;gap:1dvh 1vw}#terminal.terminal-v3 .u-header{height:5%;font-size:clamp(12px,2.4dvh,22px)}}
@media(prefers-reduced-motion:reduce){#terminal.terminal-v3 button{transition:none!important}}
`;
document.head.append(style);
t.className='terminal-v3';t.hidden=true;t.replaceChildren();
function image(src,fallback,cls){
 const im=new Image();im.alt='';im.className=cls||'';im.decoding='async';
 if(fallback) im.addEventListener('error',()=>{im.src=fallback},{once:true});
 im.src=src;return im;
}
t.append(image(base+'u-workspace.png','assets/landscape/hall_bg_day.png','u-background'));
t.append(image(legacy+'u-portrait.png',null,'u-person'));
const header=document.createElement('div');header.className='u-header';
const back=document.createElement('button');back.id='terminalBack';back.type='button';back.className='u-back';back.setAttribute('aria-label','返回');
back.append(image(base+'back.png',legacy+'back.png'));const heading=document.createElement('strong');heading.textContent='U终端';header.append(back,heading);t.append(header);
const cards=document.createElement('div');cards.id='terminalCards';t.append(cards);document.body.append(t);
const modules=[['角色编辑','character-edit','角色编辑'],['世界记录','world-record','世界记录'],['数据管理','data-management','数据管理'],['导入','archive-import','角色编辑'],['导出','archive-export','角色编辑']];
for(const [title,art,section] of modules){
 const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',title);
 const im=new Image();im.alt='';im.decoding='async';
 im.addEventListener('error',()=>{b.classList.add('is-fallback');im.src=legacy+art+'.png'},{once:true});
 im.src=base+art+'.png';
 const label=document.createElement('span');label.className='u-label';label.textContent=title;label.setAttribute('aria-hidden','true');b.append(im,label);
 b.onclick=()=>{if(busy)return;fromTerminal=true;hide();openWorkspace(section);
  if(title==='导入'||title==='导出'){let tries=0;clearInterval(poll);poll=setInterval(()=>{const root=$('workspace');const target=root&&[...root.querySelectorAll('button')].find(x=>x.textContent.trim()===title+' JSON');if(target||++tries>40){clearInterval(poll);poll=0;if(target)target.focus()}},100)}
 };
 cards.append(b);
}
function show(){active=true;t.hidden=false;document.body.classList.add('terminal-active')}
function hide(){active=false;t.hidden=true;document.body.classList.remove('terminal-active');clearInterval(poll);poll=0}
async function toggle(open){if(busy)return;busy=true;try{const change=open?show:hide;if(window.AstralTransition)await window.AstralTransition.run(open?'U终端':null,change);else change()}finally{busy=false}}
$('terminalOpen').onclick=()=>toggle(true);back.onclick=()=>toggle(false);
window.AstralTerminal={beforeLobby(){if(fromTerminal){fromTerminal=false;show();return true}return false},beforeWorkspace(){if(active)hide()},back(){if(!active)return false;toggle(false);return true}};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&window.AstralTerminal.back())e.preventDefault()});
})();
