/* Android character display. Archive records are never modified by this view. */
(function(){
'use strict';
const ROOT='assets/character-roster-v1/', FAV='astral_character_roster_favorites_v1';
const TABS=[['detail','详情'],['skill','技能'],['talent','天赋'],['gear','魔装']];
const STATS=[['hp','生命'],['mp','魔力'],['attack','攻击'],['defense','防御'],['speed','速度']];
const ADV=[['critRate','暴击率'],['critDamage','暴击伤害'],['energyEfficiency','魔力获取效率'],['healingBonus','治疗加成'],['elementDamage','元素伤害加成'],['elementResistance','元素抗性']];
const SLOTS=[['attack','星锋魔装'],['defense','星御魔装'],['speed','星翼魔装']];
const SKILLS=['普通攻击','主力技能','衍生技能','绝招'];
const ELEMENTS=['火','水','风','雷','冰','草','地','光','暗','空数'];
const text=v=>(typeof v==='string'||typeof v==='number')?String(v).replace(/<br\s*\/?\s*>|<\/(p|div|li)>/gi,'\n').replace(/<[^>]*>/g,'').replace(/&nbsp;/gi,' ').trim():'';
const first=(...x)=>x.map(text).find(Boolean)||'';
const num=v=>typeof v==='boolean'||!text(v)||!Number.isFinite(Number(v))?null:Number(v);
const limited=(v,m)=>{const n=num(v);return Number.isInteger(n)&&n>0&&n<=m?n:null};
const nfmt=v=>v==null||v==='—'?'—':(num(v)??v).toLocaleString('zh-CN',{maximumFractionDigits:2});
function imageURL(...values){return values.find(s=>typeof s==='string'&&/^(data:image\/(?:png|jpeg|webp|gif);base64,|https?:\/\/)/i.test(s))||''}
function record(c){
 const comp=c?.characterType==='companion',p=comp?(c.companionProfile472||{}):c||{};
 const combat=c?.combat||{}, element=first(p.element,p.elementAttribute,p.elementType,p.attribute,c?.element,c?.elementAttribute,c?.elementType,c?.attribute).replace(/元素$/,'').replace(/^木$/,'草');
 const src=(p.astralPortraitRemoved||(!comp&&c?.astralPortraitRemoved))?'':imageURL(p.portrait,p.image,p.avatar,c?.astralPortraitRemoved?'':c?.portrait);
 const layout=p.astralEditorPortraitLayout||c?.astralEditorPortraitLayout||{},bound=(k,lo,hi,d)=>Math.min(hi,Math.max(lo,num(layout[k])??d));
 const pos={zoom:bound('zoom',50,300,100),x:bound('x',-100,100,0),y:bound('y',-100,100,0)};
 const stage=num(p.growth?.stage??c?.growth?.stage??combat.numericDesign?.previewStage);
 const role=(comp?first(p.position,combat.meta?.position,c?.role):first(combat.meta?.position,p.role)).replace(/^控制$/,'召唤');
 return {id:text(c?.id),name:first(p.name,c?.name)||'未命名角色',race:first(p.race,c?.race),region:first(p.region,p.affiliation,p.camp,c?.region,c?.affiliation,c?.camp),
 element,role,src,pos,level:limited(p.level??p.growth?.level??combat.level??c?.level??c?.growth?.level,90),stage:stage!==null&&stage>=0&&stage<=8?Math.floor(stage):null,
 stars:limited(p.rarity??c?.rarity,5),bio:first(p.description,p.story,p.details,c?.description,c?.story,c?.details),skills:Array.isArray(p.skills)?p.skills:[],talents:Array.isArray(combat.talents)?combat.talents:[],
 trait:{name:first(p.talentName,p.talentPreset),body:first(p.talentMode==='preset'?p.talentEffect:p.talentFree,p.talentEffect,p.talent)},
 gear:c?.equipment?.magicGear?.items||{},source:c,profile:p,comp};
}
function visible(records,{query='',race='',element='',role='',sort='level',desc=true,favOnly=false}={},fav=new Set()){
 const q=text(query).toLowerCase();
 return records.filter(c=>(!q||[c.name,c.region].some(v=>v.toLowerCase().includes(q)))&&(!race||c.race===race)&&(!element||c.element===element)&&(!role||c.role===role)&&(!favOnly||fav.has(c.id))).sort((a,b)=>{
  if(sort==='level'&&((a.level==null)!==(b.level==null)))return a.level==null?1:-1;
  const delta=sort==='name'?a.name.localeCompare(b.name,'zh-CN'):(a.level??0)-(b.level??0);
  return (desc?-delta:delta)||a.name.localeCompare(b.name,'zh-CN')||a.id.localeCompare(b.id);
 });
}
function gearInfo(c,key){
 const g=c.gear[key]||{},active=g.activeSlot330??0;
 const equipped=g.equipped!==false&&Number.isInteger(active)&&active>=0&&active<=3&&!!(first(g.name,g.mainValue)||g.slots330?.[active]?.affixes?.length||(active===0&&g.crestAffixes300?.length));
 const rows=equipped?(g.slots330?.[active]?.affixes??(active===0?g.crestAffixes300:[])??[]):[];
 return {equipped,name:first(g.name),main:first(g.mainValue),rows:Array.isArray(rows)?rows.filter(r=>r&&typeof r==='object'):[]};
}
function metric(c,k,settle){
 const own=c.profile?.numericDesign840?.stats?.[k]?.base, combat=c.source?.combat||{};
 if(c.comp&&num(own)!==null)return num(own);
 if(!settle)return num(combat.baseAttributes?.[k]?.total??combat[k]);
 return settle.display(c.source,k);
}
if(typeof module==='object'&&module.exports){module.exports={record,visible,gearInfo,metric,STATS,TABS};return}
const make=(tag,parent,cls,value)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(value!==undefined)x.textContent=value;if(parent)parent.append(x);return x};
function pic(parent,cls,src){const x=make('img',parent,cls);x.alt='';x.draggable=false;x.decoding='async';x.src=src;return x}
function icon(parent,key,cls='acr-icon'){return pic(parent,cls,ROOT+'icon-'+key+'.png')}
function button(parent,cls,label,handler,key){
 const b=make('button',parent,cls);b.type='button';b.setAttribute('aria-label',label);
 if(key)icon(b,key);b.onclick=handler;return b;
}
function pill(p,l,handler,key){const b=button(p,'acr-pill',l,handler,key);make('span',b,'',l);return b}
function toolbarPill(p,label,handler,key){
 const b=button(p,'acr-pill acr-tool-icon',label,handler);
 for(const state of ['default','active'])pic(b,'acr-icon acr-tool-'+state,ROOT+'toolbar-'+key+'-'+state+'.png');
 make('span',b,'',label);return b;
}
function space(p,l,v,k){const row=make('div',p,'acr-stat');if(k)icon(row,k);make('span',row,'',l);make('strong',row,'',v);return row}
function elem(p,k){if(ELEMENTS.includes(k))pic(p,'acr-element-img','assets/elements/'+encodeURIComponent(k)+'.webp');make('span',p,'',k);return p}
function caption(p,l,v){if(!text(v))return;make('h4',p,'',l);make('p',p,'',v)}
function panelTitle(p,t){return make('h3',p,'acr-section-ribbon',t)}
let state=null;
const historyID=()=>history.state?.workspace==='角色'?text(history.state.character):'';
function readFavorites(){try{const a=JSON.parse(localStorage.getItem(FAV)||'[]');return new Set(Array.isArray(a)?a.filter(s=>typeof s==='string'):[])}catch{return new Set()}}
function toggleFavorite(c){
 const s=state;if(s.fav.has(c.id))s.fav.delete(c.id);else s.fav.add(c.id);
 try{localStorage.setItem(FAV,JSON.stringify([...s.fav]))}catch{}
}
function listNow(){const seen=new Set();return state.api.read().map(record).filter(c=>c.id&&!seen.has(c.id)&&seen.add(c.id))}
function filterNow(){return visible(state.list,state.filters,state.fav)}
function title(parent,label,en){
 const head=make('div',parent,'acr-head');button(head,'acr-back astral-back-button','返回',()=>{if(!back())state.api.leave()});
 const rib=make('div',head,'acr-ribbon');make('strong',rib,'',label);make('small',rib,'',en);
}
function open(c,replace=false){
 if(!state)return;
 const next={workspace:'角色',character:c.id};
 history[replace?'replaceState':'pushState'](next,'','#'+encodeURIComponent('角色')+'/'+encodeURIComponent(c.id));
 state.tab='detail';state.sub=null;state.activeItem=0;render();
}
function renderList(root){
 const s=state;s.mode='list';title(root,'角色列表','CHARACTER ROSTER');
 const panel=make('div',root,'acr-roster-panel'),bar=make('div',panel,'acr-toolbar');
 const all=make('div',bar,'acr-count');make('strong',all,'','全部角色');const count=make('span',all,'');
 const tools=make('div',bar,'acr-tools');
 pill(tools,'返回角色图鉴',()=>window.AstralCatalogHost?.open());
 const searchLabel=make('label',tools,'acr-search');icon(searchLabel,'search');
 const search=make('input',searchLabel);search.type='search';search.placeholder='搜索角色';search.setAttribute('aria-label','搜索角色');search.autocomplete='off';search.value=s.filters.query||'';
 const favorite=toolbarPill(tools,'常用',()=>{s.filters.favOnly=!s.filters.favOnly;favorite.setAttribute('aria-pressed',String(s.filters.favOnly));cards(true)},'favorite');favorite.setAttribute('aria-pressed',String(s.filters.favOnly));
 const filter=toolbarPill(tools,'筛选',()=>{s.showFilters=!s.showFilters;controls.hidden=!s.showFilters;filter.setAttribute('aria-expanded',String(s.showFilters))},'filter');filter.setAttribute('aria-expanded',String(s.showFilters));
 const sort=pill(tools,'等级排序',()=>{s.filters.sort=s.filters.sort==='level'?'name':'level';syncSort();cards(true)});
 const sortLabel=sort.firstElementChild;
 const levelIcon=pic(sort,'acr-icon acr-sort-level',ROOT+'toolbar-level.png');
 sort.prepend(levelIcon);
 function syncSort(){const isLevel=s.filters.sort==='level';levelIcon.hidden=!isLevel;sortLabel.textContent=isLevel?'等级':'名称';sort.setAttribute('aria-label',sortLabel.textContent+'排序')}
 syncSort();
 const dir=pill(tools,s.filters.desc?'降序':'升序',()=>{s.filters.desc=!s.filters.desc;dir.lastElementChild.textContent=s.filters.desc?'↓':'↑';dir.setAttribute('aria-label',s.filters.desc?'降序':'升序');cards(true)},'sort');dir.lastElementChild.textContent=s.filters.desc?'↓':'↑';
 const controls=make('div',panel,'acr-filters');controls.hidden=!s.showFilters;
 for(const [key,label] of [['race','种族'],['element','元素'],['role','定位']]){
  const group=make('div',controls,'acr-filter-group');make('strong',group,'',label);
  const opts=[];
  for(const v of ['',...[...new Set(s.list.map(c=>c[key]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN'))]){
   const opt=pill(group,v||'全部',()=>{s.filters[key]=v;for(const [b,k] of opts)b.setAttribute('aria-pressed',String(k===v));cards(true)});
   opts.push([opt,v]);opt.setAttribute('aria-pressed',String(s.filters[key]===v));
  }
 }
 const grid=make('div',panel,'acr-grid');grid.setAttribute('aria-label','角色卡片');
 const foot=make('div',panel,'acr-list-foot');make('span',foot,'','点击角色卡片查看详情');const paging=make('div',foot,'acr-pagination');
 const prev=button(paging,'acr-page','上一页',()=>{s.page--;cards(false)},'back');const idx=make('span',paging);const next=button(paging,'acr-page','下一页',()=>{s.page++;cards(false)},'next');
 function cards(reset){
  if(reset)s.page=0;
  const rows=filterNow(), pages=Math.max(1,Math.ceil(rows.length/12));s.page=Math.max(0,Math.min(s.page,pages-1));
  count.textContent=String(rows.length);idx.textContent=String(s.page+1).padStart(2,'0')+' / '+String(pages).padStart(2,'0');
  prev.disabled=!s.page;next.disabled=s.page>=pages-1;
  grid.replaceChildren();grid.scrollTop=0;
  if(!rows.length){const empty=make('div',grid,'acr-empty',s.list.length?'没有符合条件的角色':'还没有角色档案');if(!s.list.length)pill(empty,'前往角色编辑',s.api.edit);return}
  for(const c of rows.slice(s.page*12,(s.page+1)*12)){
   const b=button(grid,'acr-card',c.name,()=>open(c));b.dataset.id=c.id;
   const layout=make('span',b,'acr-card-layout');
   const tags=make('span',layout,'acr-card-tags');
   if(c.element)elem(make('span',tags,'acr-card-element'),c.element);
   if(c.role)make('span',tags,'acr-card-role',c.role);
   if(s.fav.has(c.id))icon(tags,'favorite','acr-card-fav');
   const media=make('span',layout,'acr-card-media');
   if(c.src){
    const art=pic(media,'acr-card-art',c.src);art.loading='lazy';art.onerror=()=>art.remove();
   }
   const cap=make('span',layout,'acr-card-caption');if(c.level!==null)make('span',cap,'acr-card-level','Lv.'+c.level);make('strong',cap,'',c.name);
  }
 }
 search.oninput=()=>{s.filters.query=search.value;cards(true)};
 search.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing)search.blur()});
 cards(false);
}
function detail(c,root){
 const s=state;s.mode='detail';
 title(root,'角色详情','CHARACTER PROFILE');
 const head=root.querySelector('.acr-head');
 const resources=make('div',head,'acr-resources');
 const currency=[['inmana','因玛那'],['starstone','星石']].map(([key,label])=>{
  const b=button(resources,'acr-tile acr-currency',label,()=>window.AstralWallet?.open());
  pic(b,'acr-icon','assets/currency/'+key+'.png');
  return [key,make('span',b,'','—')];
 });
 s.walletUnsubscribe=window.AstralWallet?.subscribe(balances=>{
  for(const [key,value] of currency)value.textContent=nfmt(balances?.[key]);
 });
 const home=button(resources,'acr-tile acr-home','返回大厅',()=>s.api.home());
 pic(home,'acr-icon acr-home-icon','assets/suntrack-profile/home.png');
 const body=make('div',root,'acr-profile-body');
 const visual=make('div',body,'acr-profile-visual');
 const sheet=make('div',body,'acr-profile-sheet');
 if(c.src){const p=pic(visual,'acr-portrait',c.src);p.style.setProperty('--acr-x',c.pos.x+'%');p.style.setProperty('--acr-y',c.pos.y+'%');p.style.setProperty('--acr-zoom',String(c.pos.zoom/100));p.onerror=()=>p.remove();}
 const identity=make('div',visual,'acr-identity'),plate=make('div',identity,'acr-name-plate');
 if(c.stars){const stars=make('div',plate,'acr-stars');stars.setAttribute('aria-label',c.stars+'星');for(let i=0;i<c.stars;i++)icon(stars,'star')}
 make('h2',plate,'',c.name);
 const chips=make('div',identity,'acr-chips');
 if(c.race)make('span',chips,'acr-chip acr-tile',c.race);
 if(c.element)elem(make('span',chips,'acr-chip acr-tile acr-chip-element'),c.element);
 if(c.role)make('span',chips,'acr-chip acr-tile',c.role);
 if(c.region)make('span',chips,'acr-chip acr-tile',c.region);
 const group=make('div',sheet,'acr-tabs');group.setAttribute('role','tablist');group.setAttribute('aria-label','角色详情分类');
 const pane=make('div',sheet,'acr-detail-pane');pane.setAttribute('role','tabpanel');pane.id='acr-content';
 const actions=make('div',sheet,'acr-profile-actions');
 const favor=button(actions,'acr-tile acr-detail-fav','常用',()=>{toggleFavorite(c);favor.setAttribute('aria-pressed',String(s.fav.has(c.id)))});
 make('span',favor,'acr-favorite-heart','♡');favor.setAttribute('aria-pressed',String(s.fav.has(c.id)));
 const grow=button(actions,'acr-action acr-tile','前往养成',()=>{s.sub='growth';update()},'next');make('span',grow,'','前往养成');
 const settle=window.aiyerSettlement350;
 const tabs=[];
 const related=filterNow();const order=related.some(x=>x.id===c.id)?related:s.list;
 const index=order.findIndex(x=>x.id===c.id);
 const prev=button(visual,'acr-other acr-tile acr-prev','上一名角色',()=>open(order[index-1],true),'back');prev.disabled=index<=0;
 const next=button(visual,'acr-other acr-tile acr-next','下一名角色',()=>open(order[index+1],true),'next');next.disabled=index<0||index>=order.length-1;
 for(const [k,label] of TABS){
  const b=button(group,'acr-tab acr-tile',label,()=>{s.tab=k;s.sub=null;s.activeItem=0;update()});make('span',b,'',label);
  b.setAttribute('role','tab');b.setAttribute('aria-controls','acr-content');tabs.push([k,b]);
 }
 function choices(items,callback,iconName,images){
  const row=make('div',pane,'acr-choice-row');
  items.forEach((label,i)=>{
   const b=button(row,'acr-subchoice',label,()=>{s.activeItem=i;callback();pane.querySelectorAll('.acr-subchoice')[i]?.focus({preventScroll:true})},images?null:iconName);
   if(images)pic(b,'acr-gear-art','assets/astral-crystal/gear/'+images[i]+'.png');
   make('span',b,'',label);b.setAttribute('aria-pressed',String(s.activeItem===i));
  });
 }
 function update(){
  pane.replaceChildren();pane.scrollTop=0;
  grow.hidden=s.tab!=='detail'||Boolean(s.sub);
  sheet.classList.toggle('acr-overview',s.tab==='detail'&&!s.sub);
  for(const [k,b] of tabs)b.setAttribute('aria-selected',String(s.tab===k));
  if(s.tab==='detail'){
   if(s.sub==='advanced'||s.sub==='growth'){
    const heading=make('div',pane,'acr-pane-heading');panelTitle(heading,s.sub==='advanced'?'进阶属性':'角色养成');button(heading,'acr-sub-back astral-back-button','返回',()=>{s.sub=null;update()});
    if(s.sub==='advanced')for(const [k,l] of ADV)space(pane,l,settle?nfmt(settle.advanced({...c.source,element:c.element},k,c.element).total)+'%':'—');
    if(s.sub==='advanced'&&c.bio)caption(pane,'档案简介',c.bio);
    if(s.sub==='growth'){space(pane,'角色等级',c.level===null?'—':c.level+' / 90','rank');space(pane,'突破次数',c.stage===null?'—':c.stage+' / 8','rank')}
    return;
   }
   const progress=make('div',pane,'acr-progress');
   const level=make('div',progress,'acr-level-line');make('b',level,'',c.level===null?'Lv. —':'Lv.'+c.level);make('span',level,'','/ 90');
   const track=make('div',progress,'acr-level-track');track.setAttribute('role','progressbar');track.setAttribute('aria-label','等级进度');track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','90');if(c.level!==null)track.setAttribute('aria-valuenow',String(c.level));make('span',track).style.width=(c.level===null?0:c.level/90*100)+'%';
   if(c.stage!==null){const ranks=make('span',level,'acr-ranks');ranks.setAttribute('aria-label','已突破 '+c.stage+' 次');for(let i=0;i<8;i++){const img=icon(ranks,'rank');if(i>=c.stage)img.classList.add('acr-rank-empty')}}
   const header=make('div',pane,'acr-pane-heading');panelTitle(header,c.comp&&c.profile.numericDesign840?.stats?'基础属性 · Lv.1':'基础属性');
   pill(header,'进阶属性',()=>{s.sub='advanced';update()});
   const stats=make('div',pane,'acr-stat-grid');
   for(const [k,l] of STATS)space(stats,l,nfmt(metric(c,k,settle)),k);

  }else if(s.tab==='skill'){
   panelTitle(pane,'角色技能');choices(SKILLS,update,'skill');
   const skill=c.skills[s.activeItem]||{};
   if(!first(skill.name,skill.description,skill.effect,skill.cost,skill.cooldown)){make('p',pane,'acr-panel-empty','该技能尚未填写');return}
   make('h4',pane,'',first(skill.name,SKILLS[s.activeItem]));
   if(first(skill.cost))space(pane,'魔力消耗',text(skill.cost),'mp');
   if(first(skill.cooldown))space(pane,'冷却回合',text(skill.cooldown));
   const skillTotal=settle?.skill({...c.source,skills:c.skills},s.activeItem).total??num(skill.level);
   if(num(skill.level)!==null||skillTotal>1){
    const v=skillTotal;
    if(v!==null)space(pane,'技能等级',nfmt(v));
   }
   caption(pane,'技能描述',text(skill.description));caption(pane,'技能效果',text(skill.effect));
  }else if(s.tab==='talent'){
   panelTitle(pane,'角色天赋');choices(['Ⅰ','Ⅱ','Ⅲ','Ⅳ'],update,'talent');
   const t=c.talents[s.activeItem]||{};
   if(first(t.name,t.effect,t.bonus)){make('h4',pane,'',first(t.name,'天赋 '+(s.activeItem+1)));space(pane,'状态',t.active===true?'已激活':'未激活');caption(pane,'属性加成',text(t.bonus));caption(pane,'天赋效果',text(t.effect))}
   else make('p',pane,'acr-panel-empty','该天赋尚未填写');
   if(c.trait.name||c.trait.body)caption(pane,c.trait.name||'种族天赋',c.trait.body||'暂无效果说明');
  }else{
   panelTitle(pane,'角色魔装');choices(SLOTS.map(([,n])=>n),update,'gear',SLOTS.map(([k])=>k));
   const [k,slot]=SLOTS[s.activeItem],g=gearInfo(c,k);
   const entry=make('button',pane,'ael-entry','独立魔装库');entry.type='button';entry.onclick=()=>window.AstralEquipmentGallery.open(entry,{type:'gear',characterId:c.id,slot:k,onChange:()=>{if(state)render()}});
   make('h4',pane,'',g.name||slot);const src=c.gear[k]?.artwork;if(typeof src==='string'&&/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(src))pic(pane,'acr-gear-art',src);
   if(!g.equipped){make('p',pane,'acr-panel-empty','未装备');return}
   if(g.main)space(pane,'主属性',g.main);
   if(!g.rows.length)make('p',pane,'acr-panel-empty','暂无附加词条');
   const aff={hp:'生命',mp:'魔力',attack:'攻击',defense:'防御',speed:'速度',critRate:'暴击率',critDamage:'暴击伤害',energyEfficiency:'魔力获取效率',healingBonus:'治疗加成',elementDamage:'元素伤害加成',elementResistance:'元素抗性',elementPen:'元素穿透',neutralResistance:'无视元素抗性',skillLevel0:'普攻等级',skillLevel1:'主力技能等级',skillLevel2:'衍生技能等级',skillLevel3:'绝招等级'};
   for(const r of g.rows){const row=space(pane,first(r.label,(text(r.element)+first(aff[r.key],r.key)),'词条'),num(r.value)===null?'—':'+'+nfmt(r.value)+text(r.unit));if(['legend','legendary','传说'].includes(first(r.rarity,r.quality,r.grade)))row.classList.add('acr-legend');}
  }
 }
 update();
}
function render(){
 if(!state)return;
 const s=state;s.walletUnsubscribe?.();s.walletUnsubscribe=null;s.list=listNow();const c=s.list.find(r=>r.id===historyID());s.host.replaceChildren();
 const root=make('div',s.host,'acr-stage '+(c?'acr-profile':'acr-roster'));
 if(c)detail(c,root);else renderList(root);
}
function sync(){if(!state)return;state.tab='detail';state.sub=null;state.activeItem=0;render()}
function back(native=false){
 if(!state)return false;
 if(state.mode==='detail'){
  if(state.sub){state.sub=null;render();return true}
  history.back();return true;
 }
 if(state.showFilters){state.showFilters=false;render();return true}
 if(native){state.api.leave();return true}
 return false;
}
window.AstralCharacterRoster=Object.freeze({
 mount(host,api){host.classList.add('acr-workspace');state={host,api,page:0,showFilters:false,filters:{query:'',favOnly:false,sort:'level',desc:true},fav:readFavorites(),tab:'detail',activeItem:0};render()},
 unmount(){state?.walletUnsubscribe?.();state=null},sync,back
});
})();
