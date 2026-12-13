let workspaceRole=null;
const sections={'角色':'角色档案 · 养成 · 技能天赋','背包':'背包与资源','角色档案':'档案列表与人物资料','角色编辑':'基础资料、设定与立绘','战斗能力':'基础与进阶属性','技能天赋':'技能与四天赋','武器系统':'武器资料','契约物':'契约物资料','魔装系统':'魔装与词条','魔装总览':'魔装与词条','角色养成':'等级与成长','世界记录':'世界观关联','数据管理':'档案备份与迁移'};
function node(tag,value,parent){const e=document.createElement(tag);if(value!=null)e.textContent=value;if(parent)parent.append(e);return e}
function renderWorkspace(section,push=true){if(push&&history.state?.workspace!==section)history.pushState({workspace:section},'','#'+encodeURIComponent(section));$('heading').textContent=section+' · 星界工作台';$('lobby').hidden=true;$('work').hidden=false;setNav(section);const root=$('workspace');window.AstralHuntStages?.unmount();window.AstralPortraitBattle?.unmount();root.replaceChildren();root.classList.remove('ac-editor','ac-v4','aw-world','aw-art-panels','acr-workspace','abp-workspace','awr-workspace','adm-workspace','acb-workspace','apb-workspace');$('work').classList.toggle('awr-work',section==='武器系统');$('work').classList.toggle('abp-work',section==='背包');$('work').classList.toggle('acr-work',section==='角色');$('work').classList.toggle('adm-work',section==='数据管理');$('work').classList.toggle('acb-work',section==='契约物');$('work').classList.toggle('apb-work',section==='讨伐');if(section==='角色试战'){
 const character=quickTrialRole;quickTrialRole=null;
 $('heading').textContent='讨伐 · 本地试战';
 $('nav').hidden=true;$('work').classList.remove('aw-full');$('work').classList.add('apb-work');
 $('back').setAttribute('aria-label','返回角色编辑');
 const stage=window.AstralHuntProgress.find('01-01');
 if(!character||!stage){node('p','本地试战已结束，请返回角色编辑重新选择。',root);return}
 const returnEditor=returnQuickTrial;
 window.AstralPortraitBattle.mount(root,{read:()=>[character],leave:returnEditor,
   initialRole:'0',lockRole:true,autoStart:true,partyMode:true,portrait:window.AstralHuntTeam.portrait,
   stageTitle:'星桥演练 · 本地试战（无奖励）',encounter:{id:stage.id,enemyElement:stage.intel.enemy,resistance:stage.intel.resistance,enemies:stage.enemies,training:true,reward:0}});
 return
}if(section==='讨伐'){$('work').classList.remove('aw-full');$('back').setAttribute('aria-label',window.AstralTerminal?.returnsToTerminal()?'返回 U 终端':'返回星辉大厅');$('nav').hidden=true;window.AstralHuntStages.mount(root,{work:$('work'),heading:$('heading'),backButton:$('back'),returnsToTerminal:()=>window.AstralTerminal?.returnsToTerminal(),read:()=>window.AstralArchiveStore.read().list});return}if(section==='契约物'){$('nav').hidden=true;window.AstralContractBox.mount(root,{read:()=>window.AstralArchiveStore.read().list,leave:()=>returnLobby(),home:goLobbyHome});return}if(section==='数据管理'){$('nav').hidden=true;window.AstralDataManagement.mount(root,{read:()=>window.AstralArchiveStore.read(),leave:()=>returnLobby(),home:goLobbyHome});return}if(section==='武器系统'){$('nav').hidden=true;window.AstralWeaponRoster.mount(root,{read:()=>window.AstralArchiveStore.read().list,leave:()=>returnLobby(),home:goLobbyHome});return}if(section==='背包'){$('nav').hidden=true;window.AstralBackpack.mount(root,{read:()=>window.AstralArchiveStore.read(),leave:()=>returnLobby(),home:goLobbyHome,preferred:workspaceRole});return}if(section==='角色'){$('nav').hidden=true;window.AstralCharacterRoster.mount(root,{read:()=>window.AstralArchiveStore.read().list,leave:()=>returnLobby(),home:goLobbyHome,edit:()=>openWorkspace('角色编辑')});return};$('back').setAttribute('aria-label',window.AstralTerminal?.returnsToTerminal()?'返回 U 终端':'返回星辉大厅');$('work').classList.toggle('aw-full',section==='世界记录');if(section==='世界记录'){const heading=$('heading');heading.replaceChildren();const layout=node('span',null,heading);layout.className='aw-banner-layout';const art=node('span',null,layout);art.className='aw-banner-art';art.setAttribute('aria-hidden','true');for(const part of ['left','sky','right']){const piece=node('span',null,art);piece.className='aw-banner-piece aw-banner-'+part;if(part!=='sky'){const img=node('img',null,piece);img.src='assets/world-v1/title-banner.png';img.alt='';img.draggable=false}}const copy=node('span',null,layout);copy.className='aw-title-copy';node('span','世界记录',copy).className='aw-title-cn';node('span','Astral World',copy).className='aw-title-en';$('nav').hidden=true;window.AstralWorld.mount(root);return}if(section==='角色档案'||section==='角色编辑'){$('heading').textContent='角色档案 · 人设编辑';$('nav').hidden=true;window.AstralCharacterEditor.mount(root);return}$('nav').hidden=false;const side=node('aside',null,root),main=node('article',null,root);const list=readWorkspaceList();node('h3','角色档案 · '+list.length,side);for(const c of list){const b=node('button',name(c),side);b.onclick=()=>{workspaceRole=c.id;openWorkspace(section,false)}}const c=list.find(x=>workspaceRole!==null&&x.id===workspaceRole)||list[0];node('h2',sections[section]||section,main);if(section==='魔装系统'||section==='魔装总览'){const entry=node('button','独立魔装库',main);entry.onclick=()=>window.AstralEquipmentGallery.open(entry,{type:'gear',characterId:c?.id,onChange:()=>renderWorkspace(section,false)});if(section==='魔装系统'){const overview=node('button','魔装总览',main);overview.onclick=()=>openWorkspace('魔装总览')}}if(!c){node('p','当前应用尚无角色档案。浏览器存档与 Android 存档相互独立；档案迁移及新建功能尚未接入。',main);return}node('h3',name(c),main);const src=art(c);if(typeof src==='string'&&/^data:image\/(png|jpeg|webp|gif);/i.test(src)){const img=node('img',null,main);img.src=src;img.alt='角色立绘'}if(section==='角色档案'||section==='角色编辑'){for(const k of ['name','race','element','level','description','personality','background'])if(typeof c[k]==='string'||typeof c[k]==='number')node('p',k+'：'+c[k],main)}node('p','当前为独立工作台框架。此模块的编辑、数值结算及保存操作将在后续版本接入；现有档案不会被修改。',main)}
function setNav(section){for(const b of $('nav').children){if(b.dataset.section===section||(b.textContent==='角色'&&['角色档案','角色编辑','角色养成','技能天赋'].includes(section)))b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}}
function returnLobby(){if(window.AstralMessage?.back())return;if(window.AstralEquipmentGallery?.close())return;if(window.AstralTransition?.isBusy()){window.AstralTransition.back();return}if(currentSection==='角色试战'){returnQuickTrial();return}if(currentSection==='讨伐'&&window.AstralHuntStages.back())return;if(currentSection==='世界记录'&&window.AstralWorld.back())return;if(currentSection==='角色'&&window.AstralCharacterRoster.back())return;if(currentSection==='武器系统'&&window.AstralWeaponRoster.back())return;if(currentSection==='契约物'&&window.AstralContractBox.back())return;navigate(null,true)}
function goLobbyHome(){if(!window.AstralTransition?.isBusy())navigate(null,true,true)}
function showLobby(){$('nav').hidden=false;$('work').hidden=true;$('lobby').hidden=false;setNav('星辉大厅');refreshBoard();window.AstralTerminal?.beforeLobby()}
document.body.append($('nav'));
let currentSection=null,transitioning=false,pending=null;
let cachedList=null;
function readWorkspaceList(){return cachedList||(cachedList=window.AstralArchiveStore.read().list)}
function invalidateWorkspace(){cachedList=null}
window.addEventListener('storage',invalidateWorkspace);
window.addEventListener('focus',invalidateWorkspace);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)invalidateWorkspace()});
const standby=document.createElement('section');standby.className='work';standby.hidden=true;standby.innerHTML='<header><button type="button" class="astral-back-button" aria-label="返回星辉大厅"></button><strong></strong></header><div class="workspace-grid"></div>';document.body.insertBefore(standby,$('nav'));
window.AstralFourChrome?.enhance($('work').querySelector(':scope > header'),goLobbyHome);
window.AstralFourChrome?.enhance(standby.querySelector('header'),goLobbyHome);
let spare=standby;
function swapWorkspace(){const active=$('work');active.removeAttribute('id');active.querySelector('#back').removeAttribute('id');active.querySelector('#heading').removeAttribute('id');active.querySelector('#workspace').removeAttribute('id');spare.id='work';spare.querySelector('button').id='back';spare.querySelector('button').onclick=returnLobby;spare.querySelector('strong').id='heading';spare.querySelector('.workspace-grid').id='workspace';spare=active;return active}
$('workspace').classList.add('workspace-grid');
const nextFrame=()=>new Promise(r=>requestAnimationFrame(r));
const warmImages=['assets/lobby-suntrack/lobby.png','assets/lobby-suntrack/character.png'].map(src=>{const img=new Image();img.src=src;img.decode?.().catch(()=>{});return img});
const warm=()=>{if(!document.hidden)readWorkspaceList()};if(window.requestIdleCallback)requestIdleCallback(warm,{timeout:1500});else setTimeout(warm,500);
// Developer-only performance diagnostics, not a normal user preference.
const perfEnabled=new URLSearchParams(location.search).get('perf')==='1';
let samples=[],lastFrame=0,perfBox=null;
function measureFrame(t){if(!document.hidden&&lastFrame){const d=t-lastFrame;if(d>0)samples.push(d)}lastFrame=document.hidden?0:t;if(samples.length>=120){const a=samples.splice(0).sort((x,y)=>x-y),mean=a.reduce((x,y)=>x+y,0)/a.length;perfBox.textContent='rAF '+(1000/mean).toFixed(1)+' FPS | avg '+mean.toFixed(1)+'ms | P99 '+a[Math.ceil(a.length*.99)-1].toFixed(1)+'ms | >25ms '+a.filter(x=>x>25).length;const hexa=window.AstralHexaMotion?.lastStats();if(hexa?.samples)perfBox.textContent+=' | Hexa '+hexa.rafHz.toFixed(1)+'Hz rAF / P95 '+hexa.p95Ms.toFixed(1)+'ms / '+hexa.reason}requestAnimationFrame(measureFrame)}
if(perfEnabled){perfBox=document.createElement('output');perfBox.className='perf-hud';document.body.append(perfBox);requestAnimationFrame(measureFrame)}

async function navigate(section,push=true,toHome=false){
if(transitioning){pending={section,push,toHome};return}
if(section===currentSection)return;transitioning=true;
try{if(currentSection==='世界记录'&&!await window.AstralWorld.canLeave()){if(!push)history.replaceState({workspace:currentSection},'','#'+encodeURIComponent(currentSection));return}if((currentSection==='角色档案'||currentSection==='角色编辑')&&!await window.AstralCharacterEditor.canLeave()){if(!push)history.replaceState({workspace:currentSection},'','#'+encodeURIComponent(currentSection));return}window.AstralSelect?.close();setNav(section||'星辉大厅');const change=()=>{if(section)window.AstralTerminal?.beforeWorkspace();window.AstralEquipmentGallery?.close(false);if(currentSection==='世界记录')window.AstralWorld.unmount();if(currentSection==='角色')window.AstralCharacterRoster.unmount();if(currentSection==='武器系统')window.AstralWeaponRoster.unmount();if(currentSection==='契约物')window.AstralContractBox.unmount();if(currentSection==='背包')window.AstralBackpack.unmount();if(currentSection==='讨伐')window.AstralHuntStages.unmount();if(currentSection==='角色试战')window.AstralPortraitBattle.unmount();const old=currentSection?$('work'):$('lobby');if(section){if(currentSection)swapWorkspace();renderWorkspace(section,push)}else{if(push&&history.state?.workspace)history.pushState(null,'',location.pathname+location.search);if(toHome)window.AstralTerminal?.clearReturn?.();showLobby()}const next=section?$('work'):$('lobby');if(old!==next)old.hidden=true;currentSection=section};if(window.AstralTransition)await window.AstralTransition.run(section,change,!section&&!toHome&&window.AstralTerminal?.returnsToTerminal()?'terminal':undefined,section?()=>({background:true,portrait:true}):undefined);else change()}finally{transitioning=false;if(pending){const p=pending;pending=null;navigate(p.section,p.push,p.toHome)}}
}
function openWorkspace(section,push=true){if(!transitioning&&!window.AstralTransition?.isBusy()&&section===currentSection&&!push){if(section==='世界记录')return;renderWorkspace(section,false);return}navigate(section,push)}
let quickTrialRole=null,quickReturnPending=false;
function returnQuickTrial(){if(quickReturnPending)return;if(history.state?.workspace==='角色试战'){quickReturnPending=true;history.back()}else openWorkspace('角色编辑')}
window.AstralQuickTrial=Object.freeze({async open(character){
 if(transitioning||currentSection!=='角色编辑'&&currentSection!=='角色档案'||!character?.id)return;
 const snapshot=structuredClone(character);quickTrialRole=snapshot;quickReturnPending=false;
 try{await navigate('角色试战',true)}finally{if(quickTrialRole===snapshot)quickTrialRole=null}
}});
window.addEventListener('popstate',e=>{if(currentSection==='讨伐'&&e.state?.workspace==='讨伐'){window.AstralHuntStages.sync(e.state);return}if(currentSection==='角色'&&e.state?.workspace==='角色'){window.AstralCharacterRoster.sync();return}if(currentSection==='武器系统'&&e.state?.workspace==='武器系统'){window.AstralWeaponRoster.sync(e.state);return}navigate(e.state?.workspace||null,false)});$('back').onclick=returnLobby;setNav('星辉大厅');

const displayBridge=window.AstralDisplay;
if(displayBridge){
 const label=document.createElement('label');label.textContent='刷新率模式 ';
 const select=document.createElement('select');
 const labels=[[0,'自动（系统决定）'],[60,'60 Hz'],[90,'90 Hz'],[120,'120 Hz']];
 function refreshOptions(){let supported=[];try{const parsed=JSON.parse(displayBridge.supportedRates());if(Array.isArray(parsed))supported=parsed}catch{}
  const current=Number(displayBridge.mode()),available=labels.filter(([v])=>v===0||supported.includes(v));
  select.replaceChildren(...available.map(([v,t])=>new Option(t,String(v))));select.value=available.some(([v])=>v===current)?String(current):'0';window.AstralSelect?.sync(select)
 }
 select.onchange=()=>{try{displayBridge.setMode(Number(select.value))}finally{refreshOptions()}};
 label.className='refresh-setting';select.id='refreshMode';label.htmlFor=select.id;label.append(select);document.getElementById('astralGraphicsSettings')?.append(label);refreshOptions();window.AstralSelect.enhance(select,'刷新率模式');
 const refreshHint=document.createElement('p');refreshHint.className='asv-quality-hint';refreshHint.textContent='仅显示设备支持的档位。系统可根据温度、电量等因素调整实际刷新率。';label.after(refreshHint);
 new MutationObserver(()=>{if(document.getElementById('dialog')?.open)refreshOptions()}).observe(document.getElementById('dialog'),{attributes:true,attributeFilter:['open']});
 window.addEventListener('focus',refreshOptions);
 if(perfEnabled){const nativeBox=document.createElement('output');nativeBox.className='perf-hud';nativeBox.style.top='22px';document.body.append(nativeBox);
 setInterval(()=>{if(document.hidden)return;try{const s=JSON.parse(displayBridge.stats());nativeBox.textContent='原生窗口 '+s.frames+'帧/采样 | avg '+s.avg.toFixed(1)+'ms | max '+s.max.toFixed(1)+'ms | >16.7ms '+s.over16}catch{}},2000);}
}
