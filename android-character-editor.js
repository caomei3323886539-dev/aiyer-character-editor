(()=>{'use strict';
const KEY='aiyer_character_editor_v2',S=window.AstralCharacterSchema;
let draft,original,group=0,dirty=false,host,editorEpoch=0;
function updateDirty(){const flag=host?.querySelector('.ac-dirty');if(flag){flag.textContent=dirty?'未保存修改':'已同步';flag.dataset.dirty=String(dirty)} }
function markDirty(){dirty=true;updateDirty()}
function isCurrent(root,record,epoch){return host===root&&draft===record&&editorEpoch===epoch&&root.isConnected&&!root.closest('.work')?.hidden}
function read(){const raw=localStorage.getItem(KEY);const d=raw===null?{list:[],active:''}:JSON.parse(raw);if(!d||!Array.isArray(d.list)||d.list.some(c=>!c||typeof c.id!=='string')||new Set(d.list.map(c=>c.id)).size!==d.list.length)throw Error('档案格式异常，禁止覆盖');return d}
function el(tag,parent,text){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;parent.append(e);return e}
function button(p,t,fn){const b=el('button',p,t);b.type='button';b.onclick=fn;return b}
function type(){return draft.characterType==='companion'?'companion':'general'}
function clean(raw){const t=document.createElement('template');t.innerHTML=String(raw??'');for(const e of [...t.content.querySelectorAll('*')]){if(!/^(B|STRONG|I|EM|U|S|STRIKE|P|DIV|BR|UL|OL|LI|H2|H3|H4|BLOCKQUOTE|SPAN|FONT)$/.test(e.tagName)){if(/^(SCRIPT|STYLE|IFRAME|OBJECT|SVG|MATH|EMBED)$/.test(e.tagName))e.remove();else e.replaceWith(...e.childNodes);continue}const color=e.style.color||e.getAttribute('color'),bg=e.style.backgroundColor;for(const a of [...e.attributes])e.removeAttribute(a.name);if(/^(SPAN|FONT)$/.test(e.tagName)){if(color)e.style.color=color;if(bg)e.style.backgroundColor=bg}}return t.innerHTML}
async function allow(){if(!dirty)return true;const root=host,record=draft,epoch=editorEpoch;return await window.AstralMessage.confirm('放弃尚未保存的修改？',{title:'未保存修改',ok:'放弃修改'})&&isCurrent(root,record,epoch)}
function open(c,pristine=false){
 const epoch=++editorEpoch;
 original=c?JSON.stringify(c):null;
 if(window.AstralPortraitVault.has(c)){
  draft=null;dirty=false;host.textContent='正在读取立绘…';
  window.AstralPortraitVault.restore(c).then(()=>{
   if(epoch!==editorEpoch)return;
   finishOpen(c,pristine);
   const file=pendingImport;pendingImport=null;if(file)void importFile(file);
  }).catch(e=>{if(epoch===editorEpoch){host.textContent='立绘读取失败，原档案未修改。'+e.message;button(host,'重试',()=>open(JSON.parse(original)))}});
  return;
 }
 finishOpen(c,pristine);
}
function finishOpen(c,pristine){draft=c?S.draft(c):{id:crypto.randomUUID(),name:'未命名角色',characterType:'general',rarity:5,skills:Array.from({length:4},(_,i)=>({type:['普通攻击','主力技','衍生技','绝招'][i],name:'',cost:'',cooldown:'',description:'',effect:''})),gallery:[],custom:[]};dirty=!c&&!pristine;group=0;draw()}
let saving=false;
async function save(){
 if(saving||!draft)return;
 const root=host,record=draft,epoch=editorEpoch;
 saving=true;
 try{
  const before=localStorage.getItem(KEY),d=read(),i=d.list.findIndex(c=>c.id===record.id);
  if(original!==null&&(i<0||JSON.stringify(d.list[i])!==original)||original===null&&i>=0)throw Error('档案已在其他位置修改，请重新打开');
  const snapshot=JSON.stringify(record),copy=JSON.parse(snapshot);
  if(i<0)d.list.push(copy);else d.list[i]=copy;
  d.active=record.id;
  const commit=await window.AstralPortraitVault.stage(d.list);
  if(!isCurrent(root,record,epoch))return;
  if(snapshot!==JSON.stringify(record))throw Error('内容已变更，请再次保存');
  if(localStorage.getItem(KEY)!==before)throw Error('档案已变更，请重新打开');
  localStorage.setItem(KEY,JSON.stringify(d));
  commit();original=JSON.stringify(copy);dirty=false;invalidateWorkspace();updateDirty();draw();status('已保存');
 }catch(e){if(isCurrent(root,record,epoch))status('保存失败：'+(e.name==='QuotaExceededError'?'存储空间不足，请先导出当前 JSON 备份，勿清除应用数据':e.message))}
 finally{saving=false}
}

let search='',filter='all';
function displayName(c){return (c.characterType==='companion'?c.companionProfile472?.name||c.name:c.name)||'未命名角色'}
function status(t){const e=host?.querySelector('.ac-status');if(e)e.textContent=t;window.AstralMessage.notify(t,/失败|异常/.test(t)?'error':'info')}
let pendingImport=null;
async function importFile(f){const root=host,record=draft,epoch=editorEpoch;try{if(!f)return;if(f.size>20*1024*1024)throw Error('文件过大');const raw=JSON.parse(await f.text());if(!isCurrent(root,record,epoch))return;if(raw?.manifest?.format==='astral-character-package'){await deployPackage(raw,root,record,epoch);return}const imported=window.AstralCharacterProtocol.decode(raw),c=imported.record;if(!c||Array.isArray(c)||typeof c!=='object'||typeof c.name!=='string'||typeof c.id!=='string'||!c.id)throw Error('不是有效的单角色档案');if(!await allow()||!isCurrent(root,record,epoch))return;const d=read();const copy=S.draft(c);if(d.list.some(x=>x.id===copy.id)){if(!await window.AstralMessage.confirm('已有同编号档案，作为新档案导入？',{title:'重复档案编号',ok:'作为新档案'})||!isCurrent(root,record,epoch))return;copy.id=crypto.randomUUID()}editorEpoch++;original=null;draft=copy;markDirty();group=0;draw();status('已导入预览，请保存档案'+(imported.issues.length?' · '+imported.issues.length+' 项待完善':''))}catch(e){if(isCurrent(root,record,epoch))status('导入失败：'+e.message)}}

async function deployPackage(raw,root,record,epoch){
 const D=window.AstralCharacterDeployer;
 const checked=await D.verify(raw,{settlement:window.aiyerSettlement350,probe:async src=>{const im=new Image();im.src=src;await im.decode();return {width:im.naturalWidth,height:im.naturalHeight}}});
 if(!isCurrent(root,record,epoch)||!await allow()||!isCurrent(root,record,epoch))return;
 const ticket=await D.reviewInstall(localStorage,checked);if(!isCurrent(root,record,epoch))return;
 if(ticket.action==='unchanged'){status('该角色版本已安装，无须重复实装');return}
 const replacing=ticket.action==='update';
 const message=(replacing?'更新同编号角色「'+ticket.previousName+'」至版本 '+ticket.revision+'？这将完整替换档案（包含养成数值、武器、契约物及魔装），不会保留本地单独修改。':'实装「'+ticket.name+'」版本 '+ticket.revision+'？保留角色原始ID并注册到本地档案库。')+' 已保存的旧档案可撤销最近一次实装。'+(ticket.replacesPreviousUndo?' 本次会替换更早的撤销快照。':'');
 if(!await window.AstralMessage.confirm(message,{title:replacing?'确认角色更新':'确认角色实装',ok:replacing?'完整更新':'确认实装'})||!isCurrent(root,record,epoch))return;
 const result=D.commit(ticket);invalidateWorkspace();const next=read().list.find(c=>c.id===result.active);if(next)open(next);status(replacing?'角色更新完成 · ID不变':'角色实装完成 · 已进入角色库');
}
async function rollbackPackage(){
 const root=host,record=draft,epoch=editorEpoch;
 try{if(!await allow()||!isCurrent(root,record,epoch))return;const D=window.AstralCharacterDeployer,t=await D.reviewRollback(localStorage);if(!isCurrent(root,record,epoch))return;
 if(!await window.AstralMessage.confirm('撤销「'+t.name+'」最近一次ACP实装？'+(t.restoresPrevious?'恢复实装前档案及版本。':'移除本次新注册角色。')+' 仅本地操作。',{title:'撤销最近实装',ok:'确认撤销'})||!isCurrent(root,record,epoch))return;
 const r=D.commit(t);invalidateWorkspace();const d=read(),next=d.list.find(c=>c.id===r.active)||d.list[0];open(next||null,!next);status('已撤销最近一次ACP实装')
 }catch(e){if(isCurrent(root,record,epoch))status('撤销失败：'+e.message)}
}


function equipmentLibrary(p){
 const A=window.AstralEquipmentLibrary,root=host,record=draft,epoch=editorEpoch;
 const box=el('details',p);el('summary',box,'独立装备库 · AEL');const list=el('div',box),file=el('input',box);file.type='file';file.accept='.json,application/json';file.hidden=true;
 function live(){return isCurrent(root,record,epoch)}
 async function run(make,message){try{if(!live()||!await allow()||!live())return;const t=await make();if(!live())return;if(t.action==='unchanged'){status('该装备版本已注册');return}if(!await window.AstralMessage.confirm(message(t),{title:'独立装备库',ok:'确认'})||!live())return;A.commit(t);invalidateWorkspace();const c=read().list.find(x=>x.id===record.id);if(c)open(c);else{refresh();}status('装备库操作完成')}catch(e){if(live())status('装备库操作失败：'+e.message)}}
 function refresh(){list.replaceChildren();try{const v=A.inspect(localStorage),saved=v.characters.some(x=>x.id===record.id);el('p',list,'已注册 '+v.items.length+' 份独立设计；设计可重复选择，未绑定时不产生属性加成。');const select=el('select',list);select.setAttribute('aria-label','独立装备设计');for(const x of v.items)select.add(new Option(({weapon:'武器',contract:'契约物',gear:'魔装'}[x.type])+' · '+x.data.name+' R'+x.revision,x.id));const equip=button(list,'装备到当前角色',()=>run(()=>A.bind(localStorage,record.id,select.value),t=>'将「'+t.name+'」R'+t.revision+' 绑定至 '+displayName(record)+'？'+(t.replaces?'原槽位将暂时替换，解除时可恢复。':'')));equip.disabled=!saved||!v.items.length;
 for(const b of v.bindings.filter(x=>x.characterId===record.id)){const name=v.items.find(x=>x.id===b.designId)?.data.name||b.designId;el('p',list,name+' · R'+b.revision+' · '+b.slot);button(list,'解除并恢复原槽位',()=>run(()=>A.unbind(localStorage,record.id,b.slot),()=> '解除「'+name+'」并恢复原槽位？'));button(list,'清理失效关联',()=>run(()=>A.forgetStale(localStorage,record.id,b.slot),()=> '仅清理已失效的关联记录，保留人物当前装备？'))}
 if(!saved)el('p',list,'先保存人物档案，才可选择装备。');
 }catch(e){el('p',list,'装备库读取失败：'+e.message)}}
 button(box,'导入独立装备设计',()=>file.click());file.onchange=async()=>{try{const f=file.files[0];if(!f)return;if(f.size>window.AstralEquipmentArt.MAX_FILE)throw Error('装备设计文件超过2 MiB');const raw=JSON.parse(await f.text());if(live())await run(()=>A.registerVerified(localStorage,raw),t=>'注册或更新「'+t.name+'」R'+t.revision+'？已绑定的装备不会自动更新。')}catch(e){if(live())status('装备导入失败：'+e.message)}finally{file.value=''}};refresh();
}

function quickCharacterTools(parent){
 const D=window.AstralCharacterDeployer,X=window.AstralCharacterExpress;
 const box=el('details',parent);box.className='ac-quick-character';
 el('summary',box,'快速实装 / 试战');
 el('p',box,'选择已完成数值的单角色 JSON。已有内嵌立绘无需额外上传。仅本地使用，不上传或发行。');
 const input=el('input',box);input.type='file';input.accept='.json,application/json';input.hidden=true;
 const artfile=el('input',box);artfile.type='file';artfile.accept='image/png,image/jpeg,image/webp';artfile.hidden=true;
 const actions=el('div',box),report=el('div',box);report.setAttribute('aria-live','polite');
 const root=host,initial=draft,epoch=editorEpoch;
 const live=()=>isCurrent(root,initial,epoch)&&box.isConnected;
 const probe=async src=>{const im=new Image();im.src=src;await im.decode();return {width:im.naturalWidth,height:im.naturalHeight}};
 let source=null,portrait='',request=0;
 const write=t=>{report.replaceChildren();el('p',report,t)};
 const allowed=async()=>live()&&await allow()&&live();
 function display(r){
  report.replaceChildren();
  el('strong',report,r.report.identity.name+' · '+(r.report.readyForTrial?'战斗预检通过':'暂不可试战'));
  if(r.report.issues.length){const list=el('ul',report);for(const issue of r.report.issues.slice(0,10))el('li',list,(issue.level==='error'?'需修正：':'提醒：')+issue.message)}
 }
 const trial=c=>{if(live())void window.AstralQuickTrial.open(c)};
 async function check(revision){
  try{
   const r=await D.prepareQuick(localStorage,source,{portrait,probe,settlement:window.aiyerSettlement350});
   if(!live()||revision!==request)return;
   display(r);
   if(!r.record)return;
   button(report,r.kind==='existing'?'不覆盖，试战导入版本':'不保存直接试战',()=>revision===request&&trial(r.record));
   if(r.kind==='existing'){el('p',report,'同编号档案已保留。需要更新请使用有版本号的 ACP 实装包。');return}
   button(report,'确认实装并试战',async()=>{
    if(revision!==request||!await allowed()||revision!==request)return;
    try{D.commit(r.ticket)}catch(e){el('p',report,e.name==='QuotaExceededError'?'存储空间不足，档案未修改。仍可选择「不保存直接试战」。':e.message);return}
    invalidateWorkspace();
    const c=read().list.find(c=>c.id===r.record.id);
    if(c){open(c);status('本地实装完成 · 不影响发行权限');window.AstralQuickTrial.open(c)}
   });
  }catch(e){if(live()&&revision===request)write('预检未通过：'+e.message+(source?'。如缺少内嵌立绘，可选配一张本地图。':''))}
 }
 button(actions,'选择角色 JSON',()=>input.click());
 button(actions,'选配一张立绘',()=>artfile.click());
 if(initial&&original!==null)button(actions,'试战已保存的角色',async()=>{
  if(dirty){write('请先保存当前角色修改，或从 JSON 直接试战。');return}
  const c=read().list.find(c=>c.id===initial.id);if(!c){write('角色尚未保存。');return}
  try{const r=X.audit(c,window.aiyerSettlement350);display({report:r});if(r.readyForTrial)await trial(c)}
  catch(e){write('试战检查失败：'+e.message)}
 });
 input.onchange=async()=>{const f=input.files[0];input.value='';if(!f)return;const run=++request;source=null;write('正在预检…');
  try{if(f.size>D.MAX_BYTES)throw Error('角色档案超过20 MiB');const raw=JSON.parse(await f.text());if(!live()||run!==request)return;source=raw;await check(run)}catch(e){if(live()&&run===request)write('读取档案失败：'+e.message)}
 };
 artfile.onchange=async()=>{const f=artfile.files[0];artfile.value='';if(!f)return;const run=++request;portrait='';write('正在读取立绘…');
  try{if(f.size>8*1024*1024)throw Error('立绘超过8 MiB');const src=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('立绘读取失败'));reader.readAsDataURL(f)});X.portraitBytes(src);if(!live()||run!==request)return;portrait=src;if(source)await check(run);else write('已选配立绘，请选择角色 JSON。')}
  catch(e){if(live()&&run===request)write('读取立绘失败：'+e.message)}
 };
}
function transfer(p){
 const input=el('input',p);input.type='file';input.accept='.json,application/json';input.hidden=true;
 button(p,'导入 JSON / ACP 实装包',()=>input.click());
 button(p,'撤销最近ACP实装',rollbackPackage);
 equipmentLibrary(p);
 input.onchange=async()=>{try{await importFile(input.files[0])}finally{input.value=''}};
 if(!draft)return;
 button(p,'导出 JSON',()=>{const blob=new Blob([JSON.stringify(draft,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=displayName(draft).replace(/[\\/:*?"<>|]/g,'_')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)});
 button(p,'导出 ACP 0.1',()=>{try{const pack=window.AstralCharacterProtocol.encode(draft);const blob=new Blob([JSON.stringify(pack,null,2)],{type:'application/json'});if(blob.size>20*1024*1024)throw Error('ACP 文件超过20 MiB');const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='ACP_'+displayName(draft).replace(/[\\/:*?"<>|]/g,'_')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);status('已导出 ACP 单角色交换包，未修改存档')}catch(e){status('ACP 导出失败：'+e.message)}});
 button(p,'导出角色资源清单模板',async()=>{const root=host,record=draft,epoch=editorEpoch;try{const m=await window.AstralCharacterResources.create(record);if(!isCurrent(root,record,epoch))return;const blob=new Blob([JSON.stringify(m,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='ACP_resources_'+m.resourceId+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);status('已导出资源清单模板（尚未绑定资源，不修改存档）')}catch(e){if(isCurrent(root,record,epoch))status('资源清单导出失败：'+e.message)}});
 button(p,'复制档案',async()=>{const root=host,record=draft,epoch=editorEpoch;if(!await window.AstralMessage.confirm('复制当前编辑内容为新档案？',{title:'复制档案',ok:'复制'})||!isCurrent(root,record,epoch))return;editorEpoch++;draft=S.draft(draft);draft.id=crypto.randomUUID();original=null;markDirty();draw();status('副本尚未保存')});
 if(original!==null)button(p,'删除档案',async()=>{const root=host,record=draft,epoch=editorEpoch;if(!await window.AstralMessage.confirm('永久删除此档案？建议先导出 JSON。',{title:'删除档案',ok:'确认删除'})||!isCurrent(root,record,epoch))return;try{const d=read(),i=d.list.findIndex(c=>c.id===draft.id);if(i<0||JSON.stringify(d.list[i])!==original)throw Error('档案已变更，请重新打开');d.list.splice(i,1);if(d.active===draft.id)d.active=d.list[0]?.id||'';localStorage.setItem(KEY,JSON.stringify(d));invalidateWorkspace();draft=null;original=null;dirty=false;const next=d.list.find(c=>c.id===d.active)||d.list[0];if(next)open(next);else open(null,true)}catch(e){status('删除失败：'+e.message)}});
}


function portraitControls(p){
 const record=draft,kind=type(),root=host,epoch=editorEpoch,target=kind==='companion'?(record.companionProfile472??={}):record;
 const frame=el('div',p);frame.className='ac-portrait-preview';frame.style.cssText='height:clamp(100px,35dvh,300px);overflow:hidden;position:relative;border:12px solid transparent;border-image:url(assets/character/portrait-frame.png) 45 fill stretch';
 const img=el('img',frame);img.alt='角色立绘';img.style.cssText='width:100%;height:100%;object-fit:contain;max-height:none;transform-origin:center;border:0;position:absolute;inset:0';
 const defaults={zoom:100,x:0,y:0};const saved=target.astralEditorPortraitLayout||{};const limit=(v,f,min,max)=>Number.isFinite(Number(v))&&v!==null?Math.min(max,Math.max(min,Number(v))):f;const layout={zoom:limit(saved.zoom,100,50,300),x:limit(saved.x,0,-100,100),y:limit(saved.y,0,-100,100)};
 const empty=el('span',frame,'尚未设置立绘');empty.className='ac-portrait-empty';
 function apply(){const src=art(record);img.hidden=!/^data:image\/(png|jpeg|webp|gif);|^https:\/\//i.test(src);empty.hidden=!img.hidden;if(!img.hidden){if(img.getAttribute('src')!==src)img.src=src}else img.removeAttribute('src');img.style.transform='translate('+layout.x+'%, '+layout.y+'%) scale('+layout.zoom/100+')'}
 img.onerror=()=>{img.hidden=true;empty.hidden=false;empty.textContent='立绘加载失败'};apply();const controls=el('details',p);controls.className='ac-portrait-actions';el('summary',controls,'立绘管理与构图');p=controls;const file=el('input',p);file.type='file';file.accept='image/png,image/jpeg,image/webp,image/gif';file.hidden=true;
 button(p,'上传 / 更换立绘',()=>file.click());
 file.onchange=async()=>{try{const f=file.files[0];if(!f)return;if(!/^image\/(png|jpeg|webp|gif)$/.test(f.type)||f.size>8*1024*1024)throw Error('请选择 8 MB 以内的 PNG、JPEG、WebP 或 GIF');const src=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('图片读取失败'));reader.readAsDataURL(f)});const test=new Image();test.src=src;await test.decode();if(!isCurrent(root,record,epoch)||type()!==kind)return;target.portrait=src;delete target.astralPortraitRemoved;markDirty();apply();status('立绘已更新，请保存档案')}catch(e){if(isCurrent(root,record,epoch))status(e.message)}finally{file.value=''}};
 button(p,'移除立绘',async()=>{if(!await window.AstralMessage.confirm('移除当前类型的立绘？',{title:'移除立绘',ok:'移除'})||!isCurrent(root,record,epoch)||type()!==kind)return;target.portrait='';if(kind==='companion'){target.image='';target.avatar='';target.astralPortraitRemoved=true}else target.astralPortraitRemoved=true;markDirty();apply()});
 const sliders=[];for(const [k,label,min,max] of [['zoom','缩放',50,300],['x','水平位置',-100,100],['y','垂直位置',-100,100]]){const row=el('label',p,label+' ');const out=el('span',row,String(layout[k])+'%');const input=el('input',row);input.type='range';input.min=min;input.max=max;input.value=layout[k];input.oninput=()=>{layout[k]=Number(input.value);out.textContent=layout[k]+'%';target.astralEditorPortraitLayout={...layout};markDirty();apply()};sliders.push([k,input,out])}
 button(p,'重置构图',()=>{Object.assign(layout,defaults);target.astralEditorPortraitLayout={...layout};for(const [k,input,out] of sliders){input.value=layout[k];out.textContent=layout[k]+'%'}markDirty();apply()});
}


/* Astral Character V4.2–V4.4 — reuse illustrated PNG assets with lightweight surfaces. */
const visual=document.createElement('style');visual.id='astral-character-v4';
visual.textContent=`
.work:has(.ac-editor.ac-v4){padding-bottom:0;background:#e6f2ff url("assets/character/background.png") center/cover no-repeat}
.work:has(.ac-editor.ac-v4)>header{border:0!important;border-image:none!important;background:#f7fbfff0!important;padding:0.6dvh max(2vw,env(safe-area-inset-right))!important;min-height:44px;box-sizing:border-box;display:flex;align-items:center;gap:12px;flex-shrink:0;color:#204c83}
.ac-editor.ac-v4{grid-template-columns:minmax(0,29%) minmax(0,1fr)!important;grid-template-rows:minmax(0,1fr)!important;gap:clamp(8px,1.3vw,18px)!important;padding:clamp(6px,1.1vw,15px)!important;color:#294a73}
.ac-editor.ac-v4>.ac-library,.ac-editor.ac-v4>.ac-main{box-sizing:border-box;min-width:0;min-height:0;border:1px solid #b5d4f2!important;border-image:none!important;border-radius:14px!important;background:#f8fbfff2!important;padding:clamp(8px,1.2vw,16px)!important;box-shadow:0 3px 10px #305c9820!important}
.ac-editor.ac-v4>.ac-library{overflow:auto;display:flex;flex-direction:column;gap:7px;overscroll-behavior:contain}
.ac-editor.ac-v4 h3,.ac-editor.ac-v4 h2{margin:0;color:#204c83;font-size:clamp(14px,3.6dvh,23px);font-weight:800}
.ac-editor.ac-v4 .ac-list{max-height:22dvh;min-height:44px;overflow:auto;display:grid;gap:4px;flex-shrink:0}
.ac-editor.ac-v4 button{box-sizing:border-box;min-height:44px!important;min-width:0;border:1px solid #c4daf2!important;border-image:none!important;border-radius:9px!important;box-shadow:none!important;background:#eef6ff!important;color:#255485!important;font-weight:650;padding:6px 10px!important;white-space:normal;overflow-wrap:anywhere;touch-action:manipulation}
.ac-editor.ac-v4 button:active{background:#dcecff!important}
.ac-editor.ac-v4 button:focus-visible{outline:2px solid #427ee0;outline-offset:1px}
.ac-editor.ac-v4 button[aria-current="page"]{background:#dbeaff!important;border-color:#7aaae9!important;color:#194e9a!important;font-weight:800}
.ac-editor.ac-v4 .ac-library button{margin:0!important;width:100%}
.ac-editor.ac-v4 .ac-library input[type="search"],.ac-editor.ac-v4 select,.ac-editor.ac-v4 .ac-form input,.ac-editor.ac-v4 .ac-form textarea,.ac-editor.ac-v4 .ac-rich{box-sizing:border-box;width:100%;min-width:0;border:1px solid #c5d9ee!important;border-image:none!important;border-radius:8px!important;background:#fff!important;color:#284768!important;padding:8px 10px!important;font:inherit}
.ac-editor.ac-v4 .ac-library input[type="search"],.ac-editor.ac-v4 select,.ac-editor.ac-v4 .ac-form input{min-height:44px}
.ac-editor.ac-v4 .ac-main{display:flex;flex-direction:column;overflow:hidden;gap:8px}
.ac-editor.ac-v4 .ac-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-shrink:0}
.ac-editor.ac-v4 .ac-toolbar select{width:auto;max-width:48%;flex-shrink:0}
.ac-editor.ac-v4 .ac-tabs{display:flex;gap:6px;overflow-x:auto;overflow-y:hidden;flex-shrink:0;scrollbar-width:thin;overscroll-behavior-x:contain}
.ac-editor.ac-v4 .ac-tabs button{flex:1 0 auto;min-width:76px;white-space:nowrap}
.ac-editor.ac-v4 .ac-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 12px;flex:1;min-height:0;overflow:auto;padding:3px;align-content:start;overscroll-behavior:contain}
.ac-editor.ac-v4 .ac-form label{font-weight:650;color:#35587e;font-size:clamp(12px,3.1dvh,17px)}
.ac-editor.ac-v4 .ac-form label.ac-wide{grid-column:1/-1}
.ac-editor.ac-v4 .ac-element-field{grid-column:1/-1;min-width:0;display:flex;flex-direction:column;gap:6px}
.ac-editor.ac-v4 .ac-element-field .ac-element-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}
.ac-editor.ac-v4 .ac-element-grid button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-height:60px!important;margin:0!important;padding:4px!important;font-size:12px;line-height:1.2;background:#f3f8ff!important}
.ac-editor.ac-v4 .ac-element-grid button[aria-pressed=true]{background:#d8eaff!important;border-color:#74a8de!important;box-shadow:inset 0 0 0 1px #74a8de!important;color:#174b8e!important}
.ac-editor.ac-v4 .ac-element-grid img{display:block;float:none!important;max-width:100%!important;width:30px;height:30px;max-height:none!important;object-fit:contain;pointer-events:none}
.ac-editor.ac-v4 .ac-element-status{display:flex;align-items:center;justify-content:space-between;gap:8px;color:#345e8d;font-size:12px}
.ac-editor.ac-v4 .ac-element-status button{flex:none;min-height:44px!important}
@media(max-width:480px){.ac-editor.ac-v4 .ac-element-field .ac-element-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
.ac-editor.ac-v4 .ac-rich{min-height:90px;font-weight:400}
.ac-editor.ac-v4 .ac-form textarea{min-height:90px;resize:vertical}
.ac-editor.ac-v4 .ac-form label>div:not(.ac-rich){display:flex;flex-wrap:wrap;gap:4px}
.ac-editor.ac-v4 .ac-form label>div:not(.ac-rich) button{min-width:44px}
.ac-editor.ac-v4 footer{display:flex;align-items:center;gap:8px;flex-shrink:0;padding:6px 0 0;border-top:1px solid #dce9f6}
.ac-editor.ac-v4 footer button:first-child{background:#387fce!important;color:white!important;border-color:#387fce!important}
.ac-editor.ac-v4 .ac-status{flex:1 1 100%;min-height:1em;color:#345e8d}
.ac-editor.ac-v4 .ac-portrait-preview{flex-shrink:0;border:1px solid #c5d9ee!important;border-image:none!important;border-radius:10px;background:#eaf4ff url("assets/character/portrait-frame.png") center/100% 100% no-repeat}
.ac-editor.ac-v4 .ac-portrait-preview img{border:0!important;border-image:none!important}
.ac-editor.ac-v4 details{flex-shrink:0;border-top:1px solid #dbe8f6;padding-top:5px}
.ac-editor.ac-v4 summary{padding:8px 0;font-weight:700;cursor:pointer;color:#345e8d}
.ac-editor.ac-v4 details>button{margin-bottom:5px!important}
.ac-editor.ac-v4 .ac-portrait-actions label{display:grid;gap:3px;font-size:12px}
.ac-editor.ac-v4 .ac-portrait-actions input[type="range"]{width:100%}
/* Keep artwork separate from live text and controls, and soften legacy bevels. */
.work:has(.ac-editor.ac-v4){background-image:linear-gradient(115deg,#e8f4ffb0,#f0f8ff60),url("assets/terminal-v3/u-workspace.png")}
.work:has(.ac-editor.ac-v4)>header{background:linear-gradient(90deg,#f6fbfff5 0%,#f6fbffed 50%,#f6fbffb5 100%),url("assets/character/header.png") center/cover no-repeat!important}
.ac-editor.ac-v4 .ac-toolbar{min-height:48px;padding:5px 10px;border-radius:10px;background:linear-gradient(90deg,#edf6fff5 0%,#edf6ffe8 60%,#eaf4ffad 100%),url("assets/character/header.png") center/cover no-repeat}
.ac-editor.ac-v4 .ac-toolbar h2{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ac-editor.ac-v4 .ac-tabs button{background:linear-gradient(#f1f7ffdf,#f1f7ffdf),url("assets/character/nav-normal.png") center/100% 100% no-repeat!important}
.ac-editor.ac-v4 .ac-tabs button[aria-current="page"]{background:linear-gradient(#d5e8ffc7,#d5e8ffc7),url("assets/character/nav-active.png") center/100% 100% no-repeat!important}
.ac-editor.ac-v4 footer button:first-child{background:linear-gradient(#3679bfaa,#3679bfaa),url("assets/character/button-primary.png") center/100% 100% no-repeat!important}
.ac-editor.ac-v4 .ac-quick-character{padding:8px;border:1px solid #c4daf2;border-radius:10px;background:#f5faff;overflow-wrap:anywhere}
.ac-editor.ac-v4 .ac-quick-character summary{font-weight:800;color:#23598d}
.ac-editor.ac-v4 .ac-quick-character p,.ac-editor.ac-v4 .ac-quick-character ul{margin:6px 0;font-size:13px}
.ac-editor.ac-v4 .ac-quick-character button{margin-top:5px!important}
.ac-editor.ac-v4 .ac-status:empty{display:none}
.ac-editor.ac-v4 .ac-dirty{font-size:12px;color:#37688e;white-space:nowrap;align-self:center}
.ac-editor.ac-v4 .ac-dirty[data-dirty="true"]{color:#98601d;font-weight:700}
.ac-editor.ac-v4 .ac-portrait-empty{position:absolute;inset:0;display:grid;place-items:center;color:#627fa1;font-size:12px;pointer-events:none}
.ac-editor.ac-v4 .ac-portrait-empty[hidden]{display:none!important}
.ac-editor.ac-v4 .ac-rich-tools{display:flex;gap:4px;flex-wrap:wrap}
.ac-editor.ac-v4 .ac-rich-tools button{min-height:40px!important}
.ac-editor.ac-v4 .ac-rich-tools button[aria-pressed="true"]{background:#d6eaff!important;color:#164b91!important}
.ac-editor.ac-v4 .ac-form{scroll-padding:12px}
.ac-editor.ac-v4 .ac-library{scroll-padding:8px}
.ac-editor.ac-v4 .ac-form input:focus,.ac-editor.ac-v4 .ac-form textarea:focus,.ac-editor.ac-v4 .ac-form select:focus,.ac-editor.ac-v4 .ac-rich:focus{outline:2px solid #79b4ef;outline-offset:-1px}

@media(max-width:680px){.ac-editor.ac-v4 .ac-form{grid-template-columns:1fr}.ac-editor.ac-v4 .ac-form label.ac-wide{grid-column:auto}}
@media(orientation:portrait){.ac-editor.ac-v4{grid-template-columns:1fr!important;grid-template-rows:minmax(0,34%) minmax(0,1fr)!important}.ac-editor.ac-v4 .ac-list{max-height:12dvh}}
`;document.head.append(visual);
function elementControls(parent,value,change){
 const field=el('div',parent);field.className='ac-element-field';field.setAttribute('role','group');field.setAttribute('aria-label','元素属性');
 const label=el('label',field,'元素属性');const grid=el('div',field);grid.className='ac-element-grid';
 const state=el('div',field);state.className='ac-element-status';const text=el('span',state);text.setAttribute('role','status');const choices=[];
 let selected=value;
 function update(){for(const [v,b] of choices)b.setAttribute('aria-pressed',String(v===selected));text.textContent=selected?(S.elements.includes(selected)?'已选择：'+selected+'元素':'历史元素：'+selected+'（请选择标准元素）'):'尚未指定元素属性';clear.disabled=!selected}
 function choose(v){if(v===selected)return;change(v);selected=v;update()}
 for(const v of S.elements){const b=button(grid,'',()=>choose(v));b.setAttribute('aria-label',v+'元素');const img=el('img',b);img.alt='';img.src='assets/elements/'+encodeURIComponent(v)+'.webp';img.onerror=()=>img.remove();el('span',b,v);choices.push([v,b])}
 const clear=button(state,'清除元素',()=>choose(''));update()
}
let renderedId=null,renderedGroup=-1,renderedType='';
function draw(){window.AstralSelect?.close();const sameRecord=renderedId===draft?.id;const sameGroup=sameRecord&&renderedGroup===group&&renderedType===type();const libraryScroll=sameRecord?(host.querySelector('.ac-library')?.scrollTop||0):0;const listScroll=sameRecord?(host.querySelector('.ac-list')?.scrollTop||0):0;const formScroll=sameGroup?(host.querySelector('.ac-form')?.scrollTop||0):0;renderedId=draft?.id;renderedGroup=group;renderedType=draft?type():'';const prevTabs=host.querySelector('.ac-tabs');const tabScroll=prevTabs?.scrollLeft||0;const oldTools=host.querySelector('.ac-library details');const oldPortrait=host.querySelector('.ac-portrait-actions');const toolsOpen=!!oldTools?.open,portraitOpen=!!oldPortrait?.open;host.replaceChildren();const left=el('aside',host);left.className='ac-library';const main=el('article',host);main.className='ac-main';const d=read();el('h3',left,'角色档案');button(left,'新建角色',async()=>{if(await allow())open(null)});const query=el('input',left);query.type='search';query.placeholder='搜索角色';query.setAttribute('aria-label','搜索角色');query.value=search;const category=el('select',left);category.setAttribute('aria-label','档案分类');for(const [v,t] of [['all','全部档案'],['general','通用人设'],['companion','伴生器人设']])category.add(new Option(t,v));category.value=filter;const results=el('div',left);results.className='ac-list';function renderList(){results.replaceChildren();for(const c of d.list.filter(c=>(filter==='all'||(c.characterType==='companion'?'companion':'general')===filter)&&displayName(c).toLowerCase().includes(search.toLowerCase()))){const b=button(results,displayName(c),async()=>{if(await allow())open(c)});if(c.id===draft?.id)b.setAttribute('aria-current','page')}}query.oninput=()=>{search=query.value;renderList()};category.onchange=()=>{filter=category.value;renderList()};window.AstralSelect.enhance(category,'档案分类');renderList();results.scrollTop=listScroll;const tools=el('details',left);el('summary',tools,'档案操作');tools.open=toolsOpen;transfer(tools);quickCharacterTools(left);if(!draft){el('p',main,'请选择或新建角色');return}portraitControls(left);left.querySelector('.ac-portrait-actions').open=portraitOpen;const toolbar=el('div',main);toolbar.className='ac-toolbar';const title=el('h2',toolbar,displayName(draft));const sel=el('select',toolbar);sel.setAttribute('aria-label','人设类型');for(const [v,t] of [['general','通用人设'],['companion','伴生器人设']])sel.add(new Option(t,v));sel.value=type();sel.onchange=()=>{draft.characterType=sel.value;editorEpoch++;markDirty();group=0;draw()};window.AstralSelect.enhance(sel,'人设类型');const groups=S.fields(type());const tabs=el('nav',main);tabs.className='ac-tabs';tabs.setAttribute('aria-label','档案分类导航');groups.forEach(([t],i)=>{const b=button(tabs,t,()=>{group=i;draw()});if(i===group)b.setAttribute('aria-current','page')});tabs.scrollLeft=tabScroll;const selectedTab=tabs.querySelector('[aria-current="page"]');if(selectedTab){const delta=selectedTab.offsetLeft-tabs.firstElementChild.offsetLeft;if(delta<tabs.scrollLeft)tabs.scrollLeft=delta;else if(delta+selectedTab.offsetWidth>tabs.scrollLeft+tabs.clientWidth)tabs.scrollLeft=delta+selectedTab.offsetWidth-tabs.clientWidth}const form=el('div',main);form.className='ac-form';for(const [k,label,kind] of groups[group][1]){if(kind==='element'){elementControls(form,S.read(draft,type(),k)??'',v=>{S.set(draft,type(),k,v);markDirty()});continue}const row=el('label',form,label);if(kind==='rich'||kind==='textarea')row.className='ac-wide';let value=S.read(draft,type(),k)??'';const change=v=>{S.set(draft,type(),k,v);markDirty();if(k==='name')title.textContent=displayName(draft);if(k==='talentPreset'||k==='talentMode')draw()};if(Array.isArray(kind)){const input=el('select',row);for(const v of new Set([...kind,String(value)]))input.add(new Option(v||'未选择',v));input.value=value;input.onchange=()=>change(input.value);window.AstralSelect.enhance(input,label)}else if(kind==='rich'){const bar=el('div',row);bar.className='ac-rich-tools';const ed=el('div',row);ed.className='ac-rich';ed.contentEditable='true';ed.setAttribute('role','textbox');ed.setAttribute('aria-multiline','true');ed.setAttribute('aria-label',label);ed.innerHTML=/<\/?[a-z][^>]*>/i.test(value)?clean(value):'';if(!ed.innerHTML)ed.textContent=value;ed.oninput=()=>change(clean(ed.innerHTML));let range=null;const remember=()=>{const sel=window.getSelection();if(sel?.rangeCount&&ed.contains(sel.getRangeAt(0).commonAncestorContainer))range=sel.getRangeAt(0).cloneRange()};
for(const ev of ['keyup','pointerup','input','focusout'])ed.addEventListener(ev,remember);
ed.onpaste=e=>{e.preventDefault();const plain=e.clipboardData?.getData('text/plain')||'';if(!document.execCommand('insertText',false,plain)){const sel=window.getSelection();if(sel?.rangeCount&&ed.contains(sel.getRangeAt(0).commonAncestorContainer)){const r=sel.getRangeAt(0);r.deleteContents();const n=document.createTextNode(plain);r.insertNode(n);r.setStartAfter(n);r.collapse(true);sel.removeAllRanges();sel.addRange(r)}}change(clean(ed.innerHTML));remember()};
for(const [cmd,t,accessible] of [['bold','B','粗体'],['italic','I','斜体'],['underline','U','下划线'],['insertUnorderedList','列表','无序列表']]){const b=button(bar,t,()=>{ed.focus();const sel=window.getSelection();if(range&&ed.contains(range.commonAncestorContainer)&&sel){sel.removeAllRanges();sel.addRange(range)}document.execCommand(cmd);change(clean(ed.innerHTML));remember()});b.setAttribute('aria-label',accessible);b.onmousedown=e=>{remember();e.preventDefault()}}}else{const input=el(kind==='textarea'?'textarea':'input',row);input.value=value;input.oninput=()=>change(input.value)}}const foot=el('footer',main);button(foot,'保存档案',save);button(foot,'撤销未保存修改',async()=>{if(await allow()){if(original)open(JSON.parse(original));else open(null,true)}});const flag=el('span',foot,'');flag.className='ac-dirty';flag.setAttribute('role','status');const message=el('span',foot,'');message.className='ac-status';message.setAttribute('role','status');updateDirty();left.scrollTop=libraryScroll;form.scrollTop=formScroll}
window.AstralCharacterEditor={mount(root){editorEpoch++;host=root;renderedId=null;renderedGroup=-1;renderedType='';root.classList.add('ac-editor','ac-v4');draft=null;dirty=false;try{const d=read(),c=d.list.find(c=>c.id===d.active)||d.list[0];if(c)open(c);else open(null,true);if(draft){const file=pendingImport;pendingImport=null;if(file)void importFile(file)}}catch(e){pendingImport=null;root.textContent='档案读取失败，原数据未修改：'+e.message}},canLeave:allow,queueImport(file){pendingImport=file}};
})();