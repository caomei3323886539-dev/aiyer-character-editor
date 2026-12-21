/* Astral Character Selector V2: local board preferences only; never writes archive records. */
(function(){
'use strict';
const LIMIT=10, KEY='astral_official_board_selector_v1', BASE='assets/character-selector-v1/';
// Share the approved raster states with the separate role roster.
const LEVEL_ART='assets/character-roster-v1/toolbar-level.png';
const FILTER_ART=Object.freeze({
 default:'assets/character-roster-v1/toolbar-filter-default.png',
 active:'assets/character-roster-v1/toolbar-filter-active.png'
});
const ART=['dialog-panel.png','card-normal.png','card-selected.png','name-plate.png','button-cancel.png','button-confirm.png','toolbar-button.png','search-icon.png','filter-icon.png','sort-icon.png','close-icon.png','selection-badge.png','search-field.png','filter-panel.png','option-selected.png'];
const text=v=>typeof v==='string'?v.trim():'';
function record(c){
 const cp=c?.characterType==='companion'?c.companionProfile472||{}:{};
 const portrait=cp.astralPortraitRemoved?'':(cp.portrait||cp.image||cp.avatar||(c?.astralPortraitRemoved?'':c?.portrait)||'');
 const src=typeof portrait==='string'&&/^(data:image\/(png|jpeg|webp|gif);|https?:\/\/)/i.test(portrait)?portrait:'';
 const lv=cp.level??c?.level??c?.growth?.level;const level=lv!==''&&lv!=null&&Number.isFinite(Number(lv))&&Number(lv)>0?Number(lv):null;
 const rare=cp.rarity??c?.rarity;const rarity=rare!==''&&rare!=null&&Number.isInteger(Number(rare))&&Number(rare)>0&&Number(rare)<=5?Number(rare):null;
 const element=text(cp.element||cp.attribute||cp.elementType||c?.element||c?.elementAttribute||c?.elementType||c?.attribute).replace(/元素$/,'').replace(/^木$/,'草');
 return {id:String(c?.id??''),name:text(cp.name||c?.name)||'未命名角色',race:text(cp.race||c?.race),element,type:c?.characterType==='companion'?'伴生器':'通用',src,level,rarity};
}
function records(list){const seen=new Set();return (Array.isArray(list)?list:[]).map(record).filter(c=>c.id&&c.src&&!seen.has(c.id)&&seen.add(c.id))}
function sanitize(ids,list){const valid=new Set(list.map(c=>c.id));return [...new Set(Array.isArray(ids)?ids.filter(x=>typeof x==='string'&&valid.has(x)):[])].slice(0,LIMIT)}
function toggle(ids,id){if(ids.includes(id))return ids.filter(x=>x!==id);return ids.length<LIMIT?[...ids,id]:ids.slice()}
function visible(list,{query='',race='',element='',type='',sort='level',desc=true}={}){
 const q=text(query).toLocaleLowerCase();
 return list.filter(c=>(!q||c.name.toLocaleLowerCase().includes(q))&&(!race||c.race===race)&&(!element||c.element===element)&&(!type||c.type===type)).sort((a,b)=>{
 if(sort==='level'&&((a.level==null)!==(b.level==null)))return a.level==null?1:-1;
 const n=sort==='name'?a.name.localeCompare(b.name,'zh-CN'):(a.level??0)-(b.level??0);
 return (desc?-n:n)||a.name.localeCompare(b.name,'zh-CN')||a.id.localeCompare(b.id)
 })
}
function pick(ids,random,rng=Math.random){return ids.length?(random?ids[Math.min(ids.length-1,Math.max(0,Math.floor(rng()*ids.length)))]:ids[0]):null}
if(typeof module!=='undefined'&&module.exports){module.exports={LIMIT,ART,FILTER_ART,LEVEL_ART,record,records,sanitize,toggle,visible,pick};return}
let dialog=null,state=null,bridge=null,ready=false,loading=null;
function prepare(){if(ready)return Promise.resolve(true);if(loading)return loading;for(const src of Object.values(FILTER_ART)){const img=new Image();img.src=src}loading=Promise.all(ART.map(n=>new Promise(resolve=>{const i=new Image();i.onload=()=>resolve(true);i.onerror=()=>resolve(false);i.src=BASE+n}))).then(v=>{ready=v.every(Boolean);return ready}).finally(()=>{loading=null});return loading}
function make(tag,parent,cls,content){const e=document.createElement(tag);if(cls)e.className=cls;if(content!==undefined)e.textContent=content;if(parent)parent.append(e);return e}
function button(p,cls,label,fn,icon){const b=make('button',p,cls,icon?undefined:label);b.type='button';b.setAttribute('aria-label',label);if(icon){const i=make('img',b);i.src=BASE+icon;i.alt=''}b.onclick=fn;return b}
function dismiss(){if(!dialog?.open)return false;dialog.close();dialog.remove();dialog=null;state=null;return true}
function back(){const expanded=dialog?.querySelector('button[aria-expanded=true]');if(!expanded)return dismiss();expanded.click();expanded.focus();return true}
function render(reset=false){if(!state||!dialog)return;const s=state;const old=dialog.querySelector('.asc-grid');if(reset)old.scrollTop=0;const pos=old.scrollTop;old.replaceChildren();const list=visible(s.list,s.filters);dialog.querySelector('.asc-count').textContent='已选 '+s.ids.length+' / '+LIMIT;dialog.querySelector('.asc-confirm').disabled=!s.ids.length;
 dialog.querySelector('.asc-random').setAttribute('aria-pressed',String(s.random));dialog.querySelector('.asc-random-state').textContent=s.random?'开启':'关闭';
 const order=dialog.querySelector('.asc-order');order.replaceChildren();
 const byId=new Map(s.list.map(c=>[c.id,c]));
 const preview=dialog.querySelector('.board-art');
 const hero=byId.get(s.ids[0])||list[0];
 preview.hidden=!hero;
 if(hero){
  const book=hero.id==='CHR-900001';
  preview.classList.toggle('book',book);
  preview.src=book?'assets/lobby-suntrack/slaytia.png':hero.src;
 }else preview.removeAttribute('src');
 s.ids.forEach((id,i)=>{const chip=make('span',order,'asc-chip');make('span',chip,'asc-chip-rank',String(i+1));make('span',chip,'asc-chip-name',byId.get(id).name)});
 dialog.querySelector('.asc-hint').textContent=s.random?'大厅将随机展示一名已选角色。':'关闭随机展示时，大厅将显示第一顺位角色。';
 if(!list.length)make('p',old,'asc-empty',s.list.length?'没有符合条件的角色':'暂无可切换的官方立绘');
 for(const c of list){const index=s.ids.indexOf(c.id),b=button(old,'asc-card',c.name,()=>{if(!state)return;if(!state.ids.includes(c.id)&&state.ids.length>=LIMIT){dialog.querySelector('.asc-status').textContent='最多选择十名角色';return}state.ids=toggle(state.ids,c.id);dialog.querySelector('.asc-status').textContent='';render()});b.textContent='';b.dataset.id=c.id;b.setAttribute('aria-pressed',String(index>=0));const pic=make('div',b,'asc-avatar');const img=make('img',pic);img.alt='';img.loading='lazy';img.decoding='async';img.src=c.src;img.onerror=()=>{img.hidden=true;pic.classList.add('asc-image-error')};if(c.level!==null)make('span',pic,'asc-level','Lv.'+c.level);if(c.rarity!==null)make('span',pic,'asc-rarity','★'+c.rarity);if(c.element)make('span',pic,'asc-element',c.element);if(index>=0)make('span',b,'asc-badge',String(index+1));make('span',b,'asc-name',c.name)}
 old.scrollTop=reset?0:pos;
}
function open(api){
 if(!ready||dialog?.open)return false;
 bridge=api;const list=records(api.list());let saved={};try{saved=JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch{}
 const current=String(api.current()||'');let ids=sanitize(saved.ids,list);if(current&&list.some(c=>c.id===current)&&!ids.includes(current))ids=[current];
 const preset=typeof api.preselect==='string'&&list.some(c=>c.id===api.preselect);
 state={list,ids:preset?[api.preselect]:ids,random:preset?false:!!saved.random,filters:{sort:'level',desc:true}};
 dialog=make('dialog',document.body,'asc-dialog');dialog.id='astralCharacterSelector';dialog.setAttribute('aria-label','切换角色');dialog.addEventListener('cancel',e=>{e.preventDefault();back()});
 const header=make('header',dialog,'asc-header');make('h2',header,'asc-title','切换角色');
 const helpButton=button(header,'asc-help-button','?',()=>togglePanel('help'));helpButton.setAttribute('aria-label','选角说明');
 button(header,'asc-close','关闭',dismiss,'close-icon.png').autofocus=true;
 make('img',dialog,'board-art').alt='';
 const bar=make('div',dialog,'asc-toolbar');make('span',bar,'asc-count');
 const randomButton=button(bar,'asc-random','随机',()=>{state.random=!state.random;render()});randomButton.setAttribute('aria-label','随机展示');make('span',randomButton,'asc-random-state');
 function disclosure(key,label,icon,cls=''){return button(bar,'asc-tool '+cls,label,()=>togglePanel(key),icon)}
 const searchButton=disclosure('search','搜索','search-icon.png','asc-search-toggle');
 const filterButton=disclosure('filter','筛选','filter-icon.png','asc-filter-toggle');
 const filterIcon=filterButton.querySelector('img');
 filterIcon.onerror=()=>{if(filterIcon.getAttribute('src')!==BASE+'filter-icon.png')filterIcon.src=BASE+'filter-icon.png'};
 const syncFilterIcon=expanded=>{const src=FILTER_ART[expanded?'active':'default'];if(filterIcon.getAttribute('src')!==src)filterIcon.src=src};
 syncFilterIcon(false);
 make('span',filterButton,'asc-tool-label','筛选');const filterCount=make('span',filterButton,'asc-filter-count');
 const sortButton=disclosure('sort','排序字段',null,'asc-sort-field');sortButton.textContent='';const levelIcon=make('img',sortButton,'asc-sort-level');levelIcon.alt='';levelIcon.draggable=false;levelIcon.src=LEVEL_ART;const sortLabel=make('span',sortButton,'','等级');make('span',sortButton,'asc-chevron').setAttribute('aria-hidden','true');
 const direction=button(bar,'asc-tool asc-direction','切换排序方向',()=>{state.filters.desc=!state.filters.desc;updateDirection();render(true)},'sort-icon.png');const arrow=make('span',direction,'','↓');
 function updateDirection(){arrow.textContent=state.filters.desc?'↓':'↑';direction.setAttribute('aria-label',state.filters.desc?'切换为升序':'切换为降序')}
 updateDirection();
 const options=make('div',dialog,'asc-options');
 const help=make('section',options,'asc-help');make('span',help,'asc-hint');make('div',help,'asc-order').setAttribute('aria-label','选择顺序');
 const searchWrap=make('div',options,'asc-search-wrap');const searchIcon=make('img',searchWrap,'asc-search-icon');searchIcon.src=BASE+'search-icon.png';searchIcon.alt='';
 const search=make('input',searchWrap,'asc-search');search.type='search';search.enterKeyHint='search';search.autocomplete='off';search.placeholder='搜索角色名称';search.setAttribute('aria-label','搜索角色名称');
 const clear=button(searchWrap,'asc-clear','清除搜索',()=>{search.value='';updateSearch();search.focus()},'close-icon.png');
 function updateSearch(){state.filters.query=search.value;clear.hidden=!search.value;searchButton.classList.toggle('asc-has-value',!!text(search.value));render(true)}
 clear.hidden=true;search.oninput=updateSearch;search.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();search.blur()}});
 const filters=make('section',options,'asc-filters');filters.setAttribute('aria-label','筛选角色');
 const filterHeader=make('div',filters,'asc-panel-title');make('strong',filterHeader,'','筛选角色');
 const filterButtons=[];
 function syncFilters(){let count=0;for(const [key,b,value] of filterButtons)b.setAttribute('aria-pressed',String(state.filters[key]===value));for(const key of ['race','element','type'])if(state.filters[key])count++;filterCount.textContent=String(count);filterCount.hidden=!count}
 button(filterHeader,'asc-reset','重置',()=>{for(const key of ['race','element','type'])state.filters[key]='';syncFilters();render(true)});
 for(const [key,label] of [['race','种族'],['element','元素']]){
  const row=make('div',filters,'asc-filter-row');make('strong',row,'asc-filter-label',label);const group=make('div',row,'asc-filter-choices');group.setAttribute('role','group');group.setAttribute('aria-label',label);
  for(const value of ['',...[...new Set(list.map(c=>c[key]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN'))]){
   const b=button(group,'asc-choice',value||'全部',()=>{state.filters[key]=value;syncFilters();render(true)});filterButtons.push([key,b,value])
  }
 }
 syncFilters();
 const ordering=make('section',options,'asc-ordering');ordering.setAttribute('aria-label','排序字段');make('strong',ordering,'asc-panel-title','排序字段');
 const orderChoices=make('div',ordering,'asc-order-choices');const sortButtons=[];
 for(const [value,label] of [['level','等级'],['name','名称']]){
  const b=button(orderChoices,'asc-choice',label,()=>{state.filters.sort=value;levelIcon.hidden=value!=='level';sortLabel.textContent=label;sortButton.setAttribute('aria-label','排序字段：'+label);for(const [key,node] of sortButtons)node.setAttribute('aria-pressed',String(key===value));render(true);togglePanel('sort');sortButton.focus()});b.setAttribute('aria-pressed',String(value===state.filters.sort));sortButtons.push([value,b])
 }
 sortButton.setAttribute('aria-label','排序字段：等级');
 const panels=[['help',help,helpButton],['search',searchWrap,searchButton],['filter',filters,filterButton],['sort',ordering,sortButton]];
 for(const [key,panel,control] of panels){panel.id='asc-panel-'+key;panel.hidden=true;control.setAttribute('aria-controls',panel.id);control.setAttribute('aria-expanded','false')}
 function togglePanel(name){for(const [key,panel,control] of panels){panel.hidden=key!==name||!panel.hidden;control.setAttribute('aria-expanded',String(!panel.hidden));if(key==='filter')syncFilterIcon(!panel.hidden)}options.hidden=panels.every(([,panel])=>panel.hidden);options.scrollTop=0;if(!searchWrap.hidden)search.focus()}
 options.hidden=true;
 make('div',dialog,'asc-grid');const foot=make('footer',dialog,'asc-footer');make('span',foot,'asc-status').setAttribute('role','status');if(typeof bridge.hidePortrait==='function')button(foot,'asc-cancel','仅显示背景',()=>{bridge.hidePortrait();dismiss()});button(foot,'asc-cancel','取消',dismiss);button(foot,'asc-confirm','确定',()=>{const latest=records(bridge.list());const ids=sanitize(state.ids,latest);const id=pick(ids,state.random);if(!id){dialog.querySelector('.asc-status').textContent='所选角色已变更，请重新选择';return}try{bridge.choose(id);localStorage.setItem(KEY,JSON.stringify({ids,random:state.random}));dismiss()}catch{dialog.querySelector('.asc-status').textContent='保存失败，请重试'}});
 dialog.showModal();render(true);return true
}
window.AstralCharacterSelector=Object.freeze({open,back,prepare,isReady:()=>ready,clear(){try{localStorage.removeItem(KEY)}catch{}}});
prepare();
})();
