(function(){
'use strict';
const S=window.AstralWorldStore;let active=null;
const artBase='assets/world-v1/',categoryArt=['all','astral','geography','race','history','organization','phenomenon','item','other'];
function categoryIcon(parent,cat){const img=el('img',parent,null,'aw-category-icon');img.alt='';img.src=artBase+'category-'+categoryArt[cat?S.categories.indexOf(cat)+1:0]+'.png';img.onerror=()=>img.remove();return img}
function el(tag,parent,text,cls){const x=document.createElement(tag);if(cls)x.className=cls;if(text!=null)x.textContent=text;parent.append(x);return x}
function button(parent,text,fn,cls){const b=el('button',parent,text,cls);b.type='button';b.onclick=fn;return b}
function notify(message,kind='info'){window.AstralMessage.notify(message,kind)}
async function canLeave(){const ctx=active;if(ctx?.saving||ctx?.editor?.busy()){notify('图片读取、保存或文字输入尚未完成，请完成后再离开');return false}if(!ctx||!ctx.dirty)return true;return window.AstralMessage.confirm('当前世界记录尚未保存，是否放弃本次修改？',{title:'未保存的世界记录',ok:'放弃修改'})}
function mount(root){
 const ctx={root,dirty:false,category:'',q:'',selected:null,draft:null,state:null,locked:false};active=ctx;root.classList.add('aw-world');root.classList.remove('aw-art-panels');
 const side=el('div',root,null,'aw-sidebar'),main=el('article',root,null,'aw-main');
 const tools=el('div',side,null,'aw-searchbar');
 try{ctx.state=S.open(localStorage)}catch(e){el('p',main,e.message,'aw-error');el('p',main,'原有数据已保留。本页面不会自动清空或覆盖不兼容记录。');return}
 button(tools,'＋ 新建记录',()=>change(()=>{const now=Date.now();ctx.selected=null;ctx.draft={id:crypto.randomUUID(),category:ctx.category||S.categories[0],number:'',title:'',summary:'',body:'',tags:'',createdAt:now,updatedAt:now};ctx.dirty=true;renderMain();renderList()}),'aw-primary aw-new');
 const search=el('input',tools);search.type='search';search.placeholder='搜索名称、编号或关键词';
 search.setAttribute('aria-label','搜索记录');
 search.oninput=()=>{
  ctx.q=search.value;
  if(ctx.q.trim()&&ctx.category){ctx.category='';renderFilters()}
  list.scrollTop=0;renderList();
 };
 const filters=el('div',side,null,'aw-filter'),directory=el('div',side,null,'aw-directory');
 const listHeading=el('h3',directory,'记录目录','aw-list-heading'),list=el('div',directory,null,'aw-list');
 // Published definitions are a read-only view, never persisted with player notes.
 let builtins=[];
 const records=()=>ctx.state.records.concat(builtins);
 async function loadItems(){
  try{
   const materials=await window.AstralMaterials.load();
   if(active!==ctx)return;
   builtins=materials.map(m=>({id:'material:'+m.id,category:'物品记录',number:m.id,title:m.name,
    summary:m.effect,body:m.description,tags:m.quality+' '+m.source,updatedAt:0,material:m}));
   renderFilters();renderList();
  }catch{
   if(active===ctx)button(tools,'图鉴加载失败，重试',e=>{e.currentTarget.remove();loadItems()});
  }
 }
 function renderFilters(){filters.replaceChildren();for(const cat of ['',...S.categories]){const n=records().filter(r=>!cat||r.category===cat).length;const b=button(filters,'',()=>{ctx.category=cat;
   list.scrollTop=0;renderFilters();renderList()});categoryIcon(b,cat);el('span',b,cat||'全部记录','aw-category-name');const badge=el('span',b,String(n),'aw-count');badge.title=String(n);b.setAttribute('aria-label',(cat||'全部记录')+'，'+n+' 条记录');b.setAttribute('aria-current',String(ctx.category===cat))}}
 function renderList(){
  const scroll=list.scrollTop,rows=S.search(records(),ctx.category,ctx.q);
  list.replaceChildren();listHeading.textContent='记录目录';
  el('small',listHeading,rows.length+' 条');
  if(!ctx.dirty&&(!ctx.draft||ctx.draft.material)&&!rows.some(r=>r.id===ctx.selected)){
   // A filtered result may open a catalog item, never an editable player record.
   const next=rows.find(r=>r.material);
   if(next||ctx.draft){
    ctx.selected=next?.id||null;ctx.draft=next?{...next}:null;renderMain();
   }
  }
  if(!rows.length)el('p',list,'暂无符合条件的记录','aw-status');
  for(const r of rows){
   const b=button(list,null,()=>change(()=>{
    ctx.selected=r.id;ctx.draft={...r};ctx.dirty=false;renderMain();renderList();
   }));
   if(r.material){const img=el('img',b);img.alt='';img.src=r.material.icon}
   else categoryIcon(b,r.category);
   const text=el('span',b);
   el('strong',text,r.title);
   el('small',text,r.number?'编号　'+r.number:r.category);
   b.setAttribute('aria-current',String(ctx.selected===r.id&&ctx.draft?.material===r.material));
  }
  list.scrollTop=scroll;
 }
 async function change(fn){if(ctx.locked||ctx.editor?.busy())return;ctx.locked=true;try{if(ctx.dirty&&!await canLeave())return;if(active===ctx)fn()}finally{ctx.locked=false}}
 function renderMain(){
 ctx.editor?.destroy();ctx.editor=null;main.replaceChildren();main.scrollTop=0;
 if(ctx.draft?.material&&builtins.some(r=>r.material===ctx.draft.material)){
  const m=ctx.draft.material;
  const page=el('section',main,null,'aw-item-record');
  const hero=el('div',page,null,'aw-item-hero');
  const art=el('img',hero);art.src=m.icon;art.alt=m.name;
  const info=el('div',hero);
  el('small',info,'物品记录　/　'+m.id);
  el('h2',info,m.name);
  const quality=el('div',info,null,'aw-quality');
  el('span',quality,m.quality.replaceAll('✦','')+'色');
  const stars=el('span',quality,null,'astral-star-rating');
  const rank=m.quality.split('✦').length-1;
  stars.setAttribute('aria-label',rank+'星');
  for(let i=0;i<rank;i++){
   const star=el('img',stars);star.alt='';star.src='assets/recruitment/startrack/rating-star.png';
  }
  for(const [title,body] of [['用途',m.effect],['获取途径',m.source],['物品故事',m.description]]){
   el('h3',page,title);el('p',page,body.replaceAll('\n',''));
  }
  return;
 }
 if(!ctx.draft){const decoration=el('img',main,null,'aw-empty-art');decoration.src=artBase+'decor-star.png';decoration.alt='';decoration.onerror=()=>decoration.remove();el('h2',main,'Astral World · 世界记录');el('p',main,'选择左侧记录，或新建独立的世界观资料。','aw-empty');el('p',main,'世界记录与角色档案独立保存。本地内容不会自动上传或同步。','aw-status');return}
 const bar=el('div',main,null,'aw-toolbar');el('h2',bar,ctx.selected?'编辑记录':'新建记录');const save=button(bar,'保存',async()=>{if(ctx.locked)return;ctx.locked=true;ctx.saving=true;main.inert=true;try{const snapshot=ctx.editor?.snapshot()||{};const candidate={...ctx.draft,...snapshot,updatedAt:Date.now()};S.validateRecord(candidate);if(S.open(localStorage).revision!==ctx.state.revision)throw Error('记录已在其他页面更新，请重新进入世界记录');await ctx.editor?.persist(candidate.bodyRich);if(active!==ctx)return;ctx.state=S.save(localStorage,ctx.state.revision,candidate);ctx.selected=ctx.draft.id;ctx.draft={...ctx.state.records.find(r=>r.id===ctx.selected)};ctx.dirty=false;const scroll=main.scrollTop,view=ctx.editor?.viewState();renderFilters();renderList();renderMain();ctx.editor?.restoreView(view);main.scrollTop=scroll;notify('世界记录已保存')}catch(e){notify(e.message,'error')}finally{ctx.locked=false;ctx.saving=false;main.inert=false}},'aw-primary');
 button(bar,'取消',()=>change(()=>{ctx.selected=null;ctx.draft=null;ctx.dirty=false;renderMain();renderList()}),'aw-cancel');
 if(ctx.selected)button(bar,'删除',async()=>{if(ctx.locked||ctx.editor?.busy())return;ctx.locked=true;try{if(!await window.AstralMessage.confirm('确定删除该世界记录？此操作不会删除角色档案。',{title:'删除世界记录',ok:'删除'}))return;if(active!==ctx)return;ctx.state=S.remove(localStorage,ctx.state.revision,ctx.selected);ctx.selected=null;ctx.draft=null;ctx.dirty=false;renderFilters();renderList();renderMain();notify('世界记录已删除')}catch(e){notify(e.message,'error')}finally{ctx.locked=false}},'aw-delete');
 const status=el('p',main,ctx.dirty?'尚未保存':'已保存','aw-status'),fields=el('div',main,null,'aw-fields');function dirty(key,value){ctx.draft[key]=value;ctx.dirty=true;status.textContent='尚未保存'}
 const catLabel=el('label',fields,'记录分类');const sel=el('select',catLabel);for(const cat of S.categories)sel.add(new Option(cat,cat));sel.value=ctx.draft.category;sel.onchange=()=>dirty('category',sel.value);window.AstralSelect?.enhance(sel,'记录分类');
 for(const [key,title,wide,area] of [['number','记录编号',false,false],['title','记录名称（必填）',true,false],['tags','关键词',true,false],['summary','简述',true,true]]){const l=el('label',fields,title,wide?'aw-wide':null),x=el(area?'textarea':'input',l);if(key==='body')x.classList.add('aw-body');x.maxLength=S.limits[key];x.value=ctx.draft[key];const counter=area?el('span',l,x.value.length+' / '+S.limits[key].toLocaleString(),'aw-counter'):null;x.oninput=()=>{dirty(key,x.value);if(counter)counter.textContent=x.value.length+' / '+S.limits[key].toLocaleString()}}
 ctx.editor=window.AstralWorldRich.mount(fields,ctx.draft,()=>{ctx.dirty=true;status.textContent='尚未保存'});
 const meta=el('div',main,null,'aw-meta');meta.textContent='创建时间：'+(ctx.selected?new Date(ctx.draft.createdAt).toLocaleString():'—')+'　｜　修改时间：'+(ctx.selected?new Date(ctx.draft.updatedAt).toLocaleString():'—')+'　｜　内部 ID：'+ctx.draft.id;
 }
 renderFilters();renderList();renderMain();void loadItems();
}
function unmount(){active?.editor?.destroy();active=null}
window.AstralWorld=Object.freeze({mount,canLeave,unmount,back:()=>active?.editor?.back()===true});
})();
