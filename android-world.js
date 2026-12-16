(function(){
'use strict';
const S=window.AstralWorldStore;let active=null;
const artBase='assets/world-v1/',categoryArt=['all','astral','geography','race','history','organization','phenomenon','item','other'];
function categoryIcon(parent,cat){const img=el('img',parent,null,'aw-category-icon');img.alt='';img.src=artBase+'category-'+categoryArt[cat?S.categories.indexOf(cat)+1:0]+'.png';img.onerror=()=>img.remove();return img}
function el(tag,parent,text,cls){const x=document.createElement(tag);if(cls)x.className=cls;if(text!=null)x.textContent=text;parent.append(x);return x}
function button(parent,text,fn,cls){const b=el('button',parent,text,cls);b.type='button';b.onclick=fn;return b}
// The player codex renders validated local snapshots without editing them.
function renderRecord(parent,nodes,images){
 for(const n of nodes){
  if(n.t==='text'){parent.append(document.createTextNode(n.v));continue}
  if(n.t==='image'){
   const image=el('img',parent,null,'aw-document-image');image.alt=n.alt;image.style.width=n.width+'%';image.decoding='async';
   images?.urlFor(n.id).then(url=>{if(url&&image.isConnected)image.src=url}).catch(()=>{image.title='本地图片附件无法读取';image.classList.add('aw-image-missing')});
   continue
  }
  const item=el(n.t==='a'?'span':n.t,parent);
  if(n.t==='a')item.title=n.href;
  if(n.a?.size)item.style.fontSize=n.a.size+'px';
  if(n.a?.color)item.style.color=n.a.color;
  if(n.a?.align)item.style.textAlign=n.a.align;
  renderRecord(item,n.c,images);
 }
}
function mount(root){
 unmount();const ctx={root,category:'',q:'',selected:null,draft:null,state:null,images:null};active=ctx;root.classList.add('aw-world');root.classList.remove('aw-art-panels');
 const side=el('div',root,null,'aw-sidebar'),main=el('article',root,null,'aw-main');
 const tools=el('div',side,null,'aw-searchbar');
 try{ctx.state=S.open(localStorage)}catch(e){el('p',main,e.message,'aw-error');el('p',main,'原有数据已保留。本页面不会自动清空或覆盖不兼容记录。');return}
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
  if(!rows.some(r=>r.id===ctx.selected)){
   const next=rows[0];
   ctx.selected=next?.id||null;ctx.draft=next||null;renderMain();
  }
  if(!rows.length)el('p',list,'暂无符合条件的记录','aw-status');
  for(const r of rows){
   const b=button(list,null,()=>{
    ctx.selected=r.id;ctx.draft=r;renderMain();renderList();
   });
   if(r.material){const img=el('img',b);img.alt='';img.src=r.material.icon}
   else categoryIcon(b,r.category);
   const text=el('span',b);
   el('strong',text,r.title);
   el('small',text,r.number?'编号　'+r.number:r.category);
   b.setAttribute('aria-current',String(ctx.selected===r.id&&ctx.draft?.material===r.material));
  }
  list.scrollTop=scroll;
 }
 function renderMain(){
 ctx.images?.destroy();ctx.images=null;main.replaceChildren();main.scrollTop=0;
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
 if(!ctx.draft){const decoration=el('img',main,null,'aw-empty-art');decoration.src=artBase+'decor-star.png';decoration.alt='';decoration.onerror=()=>decoration.remove();el('h2',main,'Astral World · 世界记录');el('p',main,'选择左侧条目查看世界资料。','aw-empty');el('p',main,'已有本地记录仍可阅读，不会自动上传或改写。','aw-status');return}
 const record=ctx.draft,page=el('section',main,null,'aw-item-record');
 el('small',page,[record.category,record.number].filter(Boolean).join('　/　'));
 el('h2',page,record.title);
 if(record.summary)el('p',page,record.summary,'aw-local-summary');
 if(record.tags)el('small',page,'关键词：'+record.tags);
 const body=el('div',page,null,'aw-rich-body aw-readonly-body');
 if(record.bodyRich){
  ctx.images=window.AstralWorldImages?.session();
  renderRecord(body,record.bodyRich,ctx.images);
 }else body.textContent=record.body;

 }
 renderFilters();renderList();renderMain();void loadItems();
}
function unmount(){active?.images?.destroy();active=null}
window.AstralWorld=Object.freeze({mount,canLeave:()=>true,unmount,back:()=>false});
})();
