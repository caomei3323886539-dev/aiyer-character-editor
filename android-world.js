(function(){
'use strict';
const S=window.AstralWorldStore;let active=null;
function el(tag,parent,text,cls){const x=document.createElement(tag);if(cls)x.className=cls;if(text!=null)x.textContent=text;parent.append(x);return x}
function button(parent,text,fn,cls){const b=el('button',parent,text,cls);b.type='button';b.onclick=fn;return b}
function notify(message,kind='info'){window.AstralMessage.notify(message,kind)}
async function canLeave(){const ctx=active;if(!ctx||!ctx.dirty)return true;return window.AstralMessage.confirm('当前世界记录尚未保存，是否放弃本次修改？',{title:'未保存的世界记录',ok:'放弃修改'})}
function mount(root){
 const ctx={root,dirty:false,category:'',q:'',selected:null,draft:null,state:null,locked:false};active=ctx;root.classList.add('aw-world');
 const side=el('aside',root,null,'aw-sidebar'),main=el('article',root,null,'aw-main');el('h2',side,'世界记录');
 try{ctx.state=S.open(localStorage)}catch(e){el('p',main,e.message,'aw-error');el('p',main,'原有数据已保留。本页面不会自动清空或覆盖不兼容记录。');return}
 const newBtn=button(side,'＋ 新建记录',()=>change(()=>{const now=Date.now();ctx.selected=null;ctx.draft={id:crypto.randomUUID(),category:ctx.category||S.categories[0],number:'',title:'',summary:'',body:'',tags:'',createdAt:now,updatedAt:now};ctx.dirty=true;renderMain();renderList()}),'aw-primary');
 const label=el('label',side,'搜索记录');const search=el('input',label);search.type='search';search.placeholder='名称、编号、关键词';search.oninput=()=>{ctx.q=search.value;renderList()};
 const filters=el('div',side,null,'aw-filter'),list=el('div',side,null,'aw-list');
 function renderFilters(){filters.replaceChildren();for(const cat of ['',...S.categories]){const n=ctx.state.records.filter(r=>!cat||r.category===cat).length;const b=button(filters,(cat||'全部记录')+' · '+n,()=>{ctx.category=cat;renderFilters();renderList()});b.setAttribute('aria-current',String(ctx.category===cat))}}
 function renderList(){list.replaceChildren();const rows=S.search(ctx.state.records,ctx.category,ctx.q);if(!rows.length)el('p',list,'暂无符合条件的记录','aw-status');for(const r of rows){const b=button(list,(r.number?r.number+' · ':'')+r.title,()=>change(()=>{ctx.selected=r.id;ctx.draft={...r};ctx.dirty=false;renderMain();renderList()}));b.setAttribute('aria-current',String(ctx.selected===r.id));}}
 async function change(fn){if(ctx.locked)return;ctx.locked=true;try{if(ctx.dirty&&!await canLeave())return;if(active===ctx)fn()}finally{ctx.locked=false}}
 function renderMain(){
 main.replaceChildren();if(!ctx.draft){el('h2',main,'Astral World · 世界记录');el('p',main,'选择左侧记录，或新建独立的世界观资料。','aw-empty');el('p',main,'世界记录与角色档案独立保存。本地内容不会自动上传或同步。','aw-status');return}
 const bar=el('div',main,null,'aw-toolbar');el('h2',bar,ctx.selected?'编辑记录':'新建记录');const save=button(bar,'保存',()=>{if(ctx.locked)return;try{ctx.state=S.save(localStorage,ctx.state.revision,{...ctx.draft,updatedAt:Date.now()});ctx.selected=ctx.draft.id;ctx.draft={...ctx.state.records.find(r=>r.id===ctx.selected)};ctx.dirty=false;renderFilters();renderList();renderMain();notify('世界记录已保存')}catch(e){notify(e.message,'error')}},'aw-primary');
 if(ctx.selected)button(bar,'删除',async()=>{if(ctx.locked)return;ctx.locked=true;try{if(!await window.AstralMessage.confirm('确定删除该世界记录？此操作不会删除角色档案。',{title:'删除世界记录',ok:'删除'}))return;if(active!==ctx)return;ctx.state=S.remove(localStorage,ctx.state.revision,ctx.selected);ctx.selected=null;ctx.draft=null;ctx.dirty=false;renderFilters();renderList();renderMain();notify('世界记录已删除')}catch(e){notify(e.message,'error')}finally{ctx.locked=false}});
 const status=el('p',main,ctx.dirty?'尚未保存':'已保存','aw-status'),fields=el('div',main,null,'aw-fields');function dirty(key,value){ctx.draft[key]=value;ctx.dirty=true;status.textContent='尚未保存'}
 const catLabel=el('label',fields,'记录分类');const sel=el('select',catLabel);for(const cat of S.categories)sel.add(new Option(cat,cat));sel.value=ctx.draft.category;sel.onchange=()=>dirty('category',sel.value);window.AstralSelect?.enhance(sel,'记录分类');
 for(const [key,title,wide,area] of [['number','记录编号',false,false],['title','记录名称（必填）',true,false],['tags','关键词',true,false],['summary','简述',true,true],['body','详细记录',true,true]]){const l=el('label',fields,title,wide?'aw-wide':null),x=el(area?'textarea':'input',l);if(key==='body')x.classList.add('aw-body');x.maxLength=S.limits[key];x.value=ctx.draft[key];x.oninput=()=>dirty(key,x.value)}
 }
 renderFilters();renderList();renderMain();
}
window.AstralWorld=Object.freeze({mount,canLeave});
})();
