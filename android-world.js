(function(){
'use strict';
const S=window.AstralWorldStore;let active=null;
const artBase='assets/world-v1/',categoryArt=['all','astral','geography','race','history','organization','phenomenon','item','other'];
function categoryIcon(parent,cat){const img=el('img',parent,null,'aw-category-icon');img.alt='';img.src=artBase+'category-'+categoryArt[cat?S.categories.indexOf(cat)+1:0]+'.png';img.onerror=()=>img.remove();return img}
function el(tag,parent,text,cls){const x=document.createElement(tag);if(cls)x.className=cls;if(text!=null)x.textContent=text;parent.append(x);return x}
function button(parent,text,fn,cls){const b=el('button',parent,text,cls);b.type='button';b.onclick=fn;return b}
function mount(root){
 unmount();const ctx={root,category:'地理记录',q:'',selected:null,draft:null};active=ctx;root.classList.add('aw-world');root.classList.remove('aw-art-panels');
 const side=el('div',root,null,'aw-sidebar'),main=el('article',root,null,'aw-main');
 const tools=el('div',side,null,'aw-searchbar');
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
 const valley={id:'region:valley',category:'地理记录',number:'',title:'神之谷',summary:'星桥训练区',
  body:'沿着云海上的长桥向前，就能看见神之谷。城中的观星台与各座浮岛相连。每当晨光照亮桥面，第一批试炼者便会踏上星桥。',
  tags:'地理 档案',updatedAt:0};
 const records=()=>[valley,...builtins];
 async function loadItems(){
  try{
   const materials=await window.AstralMaterials.loadWorld();
   if(active!==ctx)return;
   builtins=materials.map(m=>({id:'material:'+m.id,category:'物品记录',number:m.id,title:m.name,
    summary:m.effect,body:m.description,tags:m.quality+' '+m.source+' '+(m.category||''),updatedAt:0,material:m}));
   renderFilters();renderList();
  }catch{
   if(active===ctx)button(tools,'图鉴加载失败，重试',e=>{e.currentTarget.remove();loadItems()});
  }
 }
 function renderFilters(){
  filters.replaceChildren();
  const compact=ctx.category==='地理记录';
  const categories=compact?['地理记录','种族记录','历史记录','组织记录','事象记录','物品记录']:['',...S.categories];
  for(const cat of categories){
   const n=records().filter(r=>!cat||r.category===cat).length;
   const b=button(filters,'',()=>{
    ctx.category=cat;ctx.q=search.value='';
    list.scrollTop=0;renderFilters();renderList();
   });
   const label=cat||'全部记录';
   categoryIcon(b,cat);
   el('span',b,compact?(cat==='事象记录'?'现象':cat.replace(/记录$/,'')):label,'aw-category-name');
   const badge=el('span',b,String(n),'aw-count');badge.title=String(n);
   b.setAttribute('aria-label',label+'，'+n+' 条记录');
   b.setAttribute('aria-current',String(ctx.category===cat));
  }
 }
 function renderList(){
  const scroll=list.scrollTop,rows=S.search(records(),ctx.category,ctx.q);
  root.classList.toggle('aw-geography',ctx.category==='地理记录');
  search.placeholder=ctx.category==='地理记录'?'搜索记录':'搜索名称、编号或关键词';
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
 main.replaceChildren();main.scrollTop=0;
 if(ctx.draft===valley){
  const page=el('section',main,null,'aw-region');
  el('h3',page,'地理档案');
  const illustration=el('div',page,null,'aw-region-art');
  illustration.setAttribute('role','img');illustration.setAttribute('aria-label','神之谷浮岛地图');
  const heading=el('div',page,null,'aw-region-heading');
  el('h2',heading,valley.title);el('span',heading,valley.summary);
  el('p',page,valley.body);
  const nav=el('footer',page);
  const rows=S.search(records(),ctx.category,ctx.q);
  for(const [label,delta] of [['上一条',-1],['下一条',1]]){
   const next=rows[rows.indexOf(valley)+delta];
   const b=button(nav,label,()=>{ctx.selected=next.id;ctx.draft=next;renderList();renderMain()});
   b.disabled=!next;
  }
  return;
 }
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
 if(!ctx.draft){const decoration=el('img',main,null,'aw-empty-art');decoration.src=artBase+'decor-star.png';decoration.alt='';decoration.onerror=()=>decoration.remove();el('h2',main,'Astral World · 世界记录');el('p',main,'选择左侧条目查看世界资料。','aw-empty');return}

 }
 renderFilters();renderList();renderMain();void loadItems();
}
function unmount(){active?.root.classList.remove('aw-geography');active=null}
window.AstralWorld=Object.freeze({mount,canLeave:()=>true,unmount,back:()=>false});
})();
