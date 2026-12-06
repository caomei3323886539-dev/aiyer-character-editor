/* Astral Character Selector V2: local board preferences only; never writes archive records. */
(function(){
'use strict';
const LIMIT=10, KEY='astral_board_candidates_v1', BASE='assets/character-selector-v1/';
const ART=['dialog-panel.png','card-normal.png','card-selected.png','name-plate.png','button-cancel.png','button-confirm.png','toolbar-button.png','search-icon.png','filter-icon.png','sort-icon.png','close-icon.png','selection-badge.png'];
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
if(typeof module!=='undefined'&&module.exports){module.exports={LIMIT,ART,record,records,sanitize,toggle,visible,pick};return}
let dialog=null,state=null,bridge=null,ready=false,loading=null;
function prepare(){if(ready)return Promise.resolve(true);if(loading)return loading;loading=Promise.all(ART.map(n=>new Promise(resolve=>{const i=new Image();i.onload=()=>resolve(true);i.onerror=()=>resolve(false);i.src=BASE+n}))).then(v=>{ready=v.every(Boolean);return ready}).finally(()=>{loading=null});return loading}
function make(tag,parent,cls,content){const e=document.createElement(tag);if(cls)e.className=cls;if(content!==undefined)e.textContent=content;if(parent)parent.append(e);return e}
function button(p,cls,label,fn,icon){const b=make('button',p,cls,icon?undefined:label);b.type='button';b.setAttribute('aria-label',label);if(icon){const i=make('img',b);i.src=BASE+icon;i.alt=''}b.onclick=fn;return b}
function select(p,label,options,fn){const l=make('label',p,'asc-filter');const s=make('select',l);s.setAttribute('aria-label',label);s.add(new Option(label,''));for(const v of options)s.add(new Option(v,v));s.onchange=()=>fn(s.value);return s}
function dismiss(){if(!dialog?.open)return false;dialog.close();dialog.remove();dialog=null;state=null;return true}
function render(reset=false){if(!state||!dialog)return;const s=state;const old=dialog.querySelector('.asc-grid');if(reset)old.scrollTop=0;const pos=old.scrollTop;old.replaceChildren();const list=visible(s.list,s.filters);dialog.querySelector('.asc-count').textContent='已选 '+s.ids.length+' / '+LIMIT;dialog.querySelector('.asc-confirm').disabled=!s.ids.length;
 dialog.querySelector('.asc-random').setAttribute('aria-pressed',String(s.random));
 const order=dialog.querySelector('.asc-order');order.replaceChildren();
 const byId=new Map(s.list.map(c=>[c.id,c]));
 s.ids.forEach((id,i)=>{const chip=make('span',order,'asc-chip');make('span',chip,'asc-chip-rank',String(i+1));make('span',chip,'asc-chip-name',byId.get(id).name)});
 dialog.querySelector('.asc-hint').textContent=s.random?'大厅将随机展示一名已选角色。':'关闭随机展示时，大厅将显示第一顺位角色。';
 if(!list.length)make('p',old,'asc-empty',s.list.length?'没有符合条件的角色':'尚无可用立绘，请先在档案中设置立绘');
 for(const c of list){const index=s.ids.indexOf(c.id),b=button(old,'asc-card',c.name,()=>{if(!state)return;if(!state.ids.includes(c.id)&&state.ids.length>=LIMIT){dialog.querySelector('.asc-status').textContent='最多选择十名角色';return}state.ids=toggle(state.ids,c.id);dialog.querySelector('.asc-status').textContent='';render()});b.textContent='';b.dataset.id=c.id;b.setAttribute('aria-pressed',String(index>=0));const pic=make('div',b,'asc-avatar');const img=make('img',pic);img.alt='';img.loading='lazy';img.decoding='async';img.src=c.src;img.onerror=()=>{img.hidden=true;pic.classList.add('asc-image-error')};if(c.rarity!==null)make('span',pic,'asc-rarity','★'+c.rarity);if(c.element)make('span',pic,'asc-element',c.element);if(index>=0)make('span',b,'asc-badge',String(index+1));make('span',b,'asc-name',c.name);if(c.level!==null)make('span',b,'asc-level','Lv. '+c.level)}
 old.scrollTop=reset?0:pos;
}
function open(api){
 if(!ready||dialog?.open)return false;
 bridge=api;const list=records(api.list());let saved={};try{saved=JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch{}
 const current=String(api.current()||'');let ids=sanitize(saved.ids,list);if(current&&list.some(c=>c.id===current)&&!ids.includes(current))ids=[current];if(!ids.length){const def=list.find(c=>c.name.includes('斯蕾缇娅'));if(def)ids=[def.id]}
 state={list,ids,random:!!saved.random,filters:{sort:'level',desc:true}};
 dialog=make('dialog',document.body,'asc-dialog');dialog.id='astralCharacterSelector';dialog.setAttribute('aria-label','切换角色');dialog.addEventListener('cancel',e=>{e.preventDefault();dismiss()});
 const header=make('header',dialog,'asc-header');const title=make('div',header,'asc-title');make('h2',title,'','切换角色');make('small',title,'','ASTRAL ARCHIVE / LOBBY');
 const bar=make('div',header,'asc-toolbar');button(bar,'asc-random','随机展示',()=>{state.random=!state.random;render()});
 const searchWrap=make('label',bar,'asc-search-wrap');const searchIcon=make('img',searchWrap);searchIcon.src=BASE+'search-icon.png';searchIcon.alt='';
 const search=make('input',searchWrap,'asc-search');search.type='search';search.placeholder='搜索角色';search.setAttribute('aria-label','搜索角色名称');search.oninput=()=>{state.filters.query=search.value;render(true)};
 function disclosure(cls,label,icon,fn){const b=button(bar,'asc-tool '+cls,label,fn,icon);make('span',b,'',label);b.setAttribute('aria-expanded','false');return b}
 function togglePanel(name){for(const [key,panel,control] of [['filter',filters,filterButton],['sort',sorting,sortButton]]){panel.hidden=key!==name||!panel.hidden;control.setAttribute('aria-expanded',String(!panel.hidden))}}
 const filterButton=disclosure('asc-filter-toggle','筛选','filter-icon.png',()=>togglePanel('filter'));
 const sortButton=disclosure('asc-sort-toggle','排序','sort-icon.png',()=>togglePanel('sort'));
 button(header,'asc-close','关闭',dismiss,'close-icon.png').autofocus=true;
 const filterRow=make('div',dialog,'asc-options');const filters=make('div',filterRow,'asc-filters');filters.hidden=true;for(const [key,label] of [['race','全部种族'],['element','全部元素'],['type','全部档案类型']])select(filters,label,[...new Set(list.map(c=>c[key]).filter(Boolean))].sort(),v=>{state.filters[key]=v;render(true)});
 const sorting=make('div',filterRow,'asc-sorting');sorting.hidden=true;
 const sort=select(sorting,'排序字段',['等级','名称'],v=>{state.filters.sort=v==='名称'?'name':'level';render(true)});sort.options[0].disabled=true;sort.value='等级';
 const direction=select(sorting,'排序方向',['降序','升序'],v=>{state.filters.desc=v!=='升序';render(true)});direction.options[0].disabled=true;direction.value='降序';
 const body=make('div',dialog,'asc-body');const caption=make('div',body,'asc-caption');make('strong',caption,'','看板候选角色');make('span',caption,'asc-count');
 make('div',body,'asc-grid');const tray=make('div',body,'asc-tray');make('span',tray,'asc-order-label','已选顺序');make('div',tray,'asc-order');make('p',body,'asc-hint');
 const foot=make('footer',dialog,'asc-footer');make('span',foot,'asc-status').setAttribute('role','status');button(foot,'asc-cancel','取消',dismiss);button(foot,'asc-confirm','确定',()=>{const latest=records(bridge.list());const ids=sanitize(state.ids,latest);const id=pick(ids,state.random);if(!id){dialog.querySelector('.asc-status').textContent='所选角色已变更，请重新选择';return}try{bridge.choose(id);localStorage.setItem(KEY,JSON.stringify({ids,random:state.random}));dismiss()}catch{dialog.querySelector('.asc-status').textContent='保存失败，请重试'}});
 dialog.showModal();render(true);return true
}
window.AstralCharacterSelector=Object.freeze({open,back:dismiss,prepare,isReady:()=>ready,clear(){try{localStorage.removeItem(KEY)}catch{}}});
prepare();
})();
