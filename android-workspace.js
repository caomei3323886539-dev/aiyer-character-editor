let workspaceRole=null;
const sections={'角色档案':'档案列表与人物资料','角色编辑':'基础资料、设定与立绘','战斗能力':'基础与进阶属性','技能天赋':'技能与四天赋','武器系统':'武器资料','契约物':'契约物资料','魔装系统':'魔装与词条','魔装总览':'魔装与词条','角色养成':'等级与成长','世界记录':'世界观关联','数据管理':'档案备份与迁移'};
function node(tag,value,parent){const e=document.createElement(tag);if(value!=null)e.textContent=value;if(parent)parent.append(e);return e}
function renderWorkspace(section,push=true){if(push&&history.state?.workspace!==section)history.pushState({workspace:section},'','#'+encodeURIComponent(section));$('heading').textContent=section+' · 星界工作台';$('lobby').hidden=true;$('work').hidden=false;setNav(section);const root=$('workspace');root.replaceChildren();const side=node('aside',null,root),main=node('article',null,root);const list=window.AstralArchiveStore.read().list;node('h3','角色档案 · '+list.length,side);for(const c of list){const b=node('button',name(c),side);b.onclick=()=>{workspaceRole=c.id;openWorkspace(section,false)}}const c=list.find(x=>workspaceRole!==null&&x.id===workspaceRole)||list[0];node('h2',sections[section]||section,main);if(section==='数据管理'){node('p','当前应用共有 '+list.length+' 份档案。此阶段仅提供只读档案浏览，完整备份与迁移将在后续接入。',main);return}if(!c){node('p','当前应用尚无角色档案。浏览器存档与 Android 存档相互独立；档案迁移及新建功能尚未接入。',main);return}node('h3',name(c),main);const src=art(c);if(typeof src==='string'&&/^data:image\/(png|jpeg|webp|gif);/i.test(src)){const img=node('img',null,main);img.src=src;img.alt='角色立绘'}if(section==='角色档案'||section==='角色编辑'){for(const k of ['name','race','element','level','description','personality','background'])if(typeof c[k]==='string'||typeof c[k]==='number')node('p',k+'：'+c[k],main)}node('p','当前为独立工作台框架。此模块的编辑、数值结算及保存操作将在后续版本接入；现有档案不会被修改。',main)}
function setNav(section){for(const b of $('nav').children){if(b.textContent===section)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}}
function returnLobby(){navigate(null,true)}
function showLobby(){$('work').hidden=true;$('lobby').hidden=false;setNav('星辉大厅');refreshBoard()}
document.body.append($('nav'));
let currentSection=null,transitioning=false,pending=null;
async function navigate(section,push=true){
if(transitioning){pending={section,push};return}
if(section===currentSection)return;
transitioning=true;setNav(section||'星辉大厅');
const old=currentSection?$('work'):$('lobby');
let overlay=null,animations=[];
try{
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
if(!reduced&&old.animate){
overlay=old.cloneNode(true);
overlay.removeAttribute('id');overlay.querySelectorAll('[id]').forEach(e=>e.removeAttribute('id'));
overlay.setAttribute('aria-hidden','true');overlay.inert=true;
Object.assign(overlay.style,{position:'fixed',inset:'0',width:'100%',height:'100%',margin:'0',zIndex:'18',pointerEvents:'none',overflow:'hidden'});
// preserve ID-based styling on the snapshot through inline computed layout where needed
const originals=[old,...old.querySelectorAll('*')],copies=[overlay,...overlay.querySelectorAll('*')];
for(let i=0;i<originals.length;i++){if(originals[i].id){const cs=getComputedStyle(originals[i]);for(const prop of ['display','position','gridTemplateColumns','gridTemplateRows','gap','padding','overflow','flex','width','height','maxHeight','maxWidth','objectFit'])if(i!==0)copies[i].style[prop]=cs[prop]}}
document.body.append(overlay);
}
if(section)renderWorkspace(section,push);else{if(push&&history.state?.workspace)history.pushState(null,'',location.pathname+location.search);showLobby()}
currentSection=section;
const next=section?$('work'):$('lobby');
if(overlay){
const opts={duration:340,easing:'cubic-bezier(.22,.75,.25,1)',fill:'both'};
animations=[overlay.animate([{opacity:1,transform:'translateX(0)'},{opacity:0,transform:'translateX(-10px)'}],opts),next.animate([{transform:'translateX(12px)'},{transform:'translateX(0)'}],opts)];
await Promise.allSettled(animations.map(a=>a.finished));
}
}finally{overlay?.remove();animations.forEach(a=>a.cancel());transitioning=false;if(pending){const p=pending;pending=null;navigate(p.section,p.push)}}
}
function openWorkspace(section,push=true){if(section===currentSection&&!push){renderWorkspace(section,false);return}navigate(section,push)}
window.addEventListener('popstate',e=>navigate(e.state?.workspace||null,false));$('back').onclick=returnLobby;setNav('星辉大厅');
