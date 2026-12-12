(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;else root.AstralOfficialCatalog=api;
})(globalThis,function(){
 'use strict';
 const slots=['普攻','主力','衍生','绝招'];
 const artBase='https://caomei3323886539-dev.github.io/aiyer-character-editor/';
 const artPath=/^assets\/character\/official\/CHR-[0-9]{6}\/r[1-9][0-9]*\/(?:avatar|portrait|battle-portrait)\.png$/;
 function assetLocation(path,location){
  if(!artPath.test(path))throw Error('无效的官方资源位置');
  // APKs never need an update for a newly published asset. Web uses its own
  // release path (also allows the exact same code to run in isolated fixtures).
  return location?.hostname==='appassets.androidplatform.net'?new URL(path,artBase).href:path;
 }
 function filterRows(rows,{query='',element='',role=''}={}){
  const q=String(query).normalize('NFKC').trim().toLowerCase();
  return rows.filter(c=>(!element||c.element===element)&&(!role||c.role===role)&&
   (!q||[c.name,c.id,c.race,c.element].some(v=>v.normalize('NFKC').toLowerCase().includes(q))));
 }
 const elements=new Set(['火','水','风','雷','冰','草','地','光','暗','空数']);
 const roles=new Set(['输出','坦克','辅助','治疗','召唤']);
 const text=(s,n)=>typeof s==='string'?s.trim().slice(0,n):'';
 function readRows(input){
  if(!Array.isArray(input)||input.length>1000)throw Error('目录格式不兼容');
  const seen=new Set();
  return input.map(r=>{
   if(!r||r.schema_version!==1||!/^CHR-[0-9]{6}$/.test(r.character_id)||seen.has(r.character_id)||!Number.isSafeInteger(r.revision)||r.revision<1||!text(r.display_name,100)||!elements.has(r.element)||!roles.has(r.role))throw Error('目录角色版本不兼容');
   seen.add(r.character_id);
   const assets={},prefix='assets/character/official/'+r.character_id+'/r'+r.revision+'/';
   for(const a of Array.isArray(r.asset_manifest)?r.asset_manifest:[]){
    if(!a||!['portrait','battle-portrait','avatar'].includes(a.kind)||a.path!==prefix+a.kind+'.png'||!/^[a-f0-9]{64}$/.test(a.sha256)||!Number.isSafeInteger(a.bytes)||a.bytes<57||a.bytes>20*1024*1024||assets[a.kind])throw Error('目录美术清单无效');
    assets[a.kind]={path:a.path,sha256:a.sha256,bytes:a.bytes};
   }
   const raw=r.battle_config?.skills;
   const skills=Array.isArray(raw)&&raw.length===4?raw.map((s,i)=>({slot:slots[i],name:text(s?.name,100)})).filter(s=>s.name):[];
   return {id:r.character_id,name:text(r.display_name,100),revision:r.revision,element:r.element,role:r.role,race:text(r.profile?.race,60),description:text(r.profile?.description,4000),region:text(r.profile?.region,60),rarity:Number.isInteger(r.profile?.rarity)&&r.profile.rarity>=1&&r.profile.rarity<=5?r.profile.rarity:null,skills,assets};
  });
 }
 async function verifiedPortrait(asset,{fetcher=globalThis.fetch,cryptoApi=globalThis.crypto}={}){
  if(!asset)return null;
  if(!artPath.test(asset.path)||!Number.isSafeInteger(asset.bytes)||asset.bytes<57||asset.bytes>20*1024*1024)throw Error('立绘清单无效');
  const response=await fetcher(asset.path,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(12000)});
  if(!response.ok||!response.body)throw Error('立绘未同步');
  const bytes=new Uint8Array(asset.bytes),reader=response.body.getReader();
  let offset=0;
  try{
   for(;;){
    const {value,done}=await reader.read();if(done)break;
    if(offset+value.byteLength>bytes.length){void reader.cancel();throw Error('立绘大小不一致')}
    bytes.set(value,offset);offset+=value.byteLength;
   }
  }finally{reader.releaseLock()}
  if(offset!==asset.bytes)throw Error('立绘大小不一致');
  const signature=bytes.subarray(0,8);
  if(signature.join()!=='137,80,78,71,13,10,26,10')throw Error('立绘不是 PNG');
  const hash=Array.from(new Uint8Array(await cryptoApi.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
  if(hash!==asset.sha256)throw Error('立绘校验失败');
  return new Blob([bytes],{type:'image/png'});
 }
 function ownership(input){
  const levels=new Map();
  if(input?.state!=='ready'||!Array.isArray(input.rows)||input.rows.length>1000)
   return {state:input?.state==='guest'?'guest':'unavailable',levels};
  for(const r of input.rows){
   if(!r||!/^CHR-[0-9]{6}$/.test(r.character_id)||levels.has(r.character_id)||
     !Number.isInteger(r.level)||r.level<1||r.level>90)return {state:'unavailable',levels:new Map()};
   levels.set(r.character_id,r.level);
  }
  return {state:'ready',levels};
 }
 function mount(host,{load,loadArt=verifiedPortrait,loadOwned=async()=>({state:'guest'}),isolated=false,previewPortrait=null,subtitles={},topControls=null,onScreen=()=>{}}){
  const doc=host.ownerDocument,win=doc.defaultView;
  let epoch=0,list=[],openId=null,limit=12,owned=ownership(),observer=null,rememberId=null,closeListPopup=null;
  const urls=new Set();
  let levelDescending=true;
  const filter={query:'',element:'',role:'',ownership:'all'};
  const iconPath='assets/character-roster-v1/';
  const e=(tag,label,parent=host)=>{const el=doc.createElement(tag);if(label!=null)el.textContent=label;parent.append(el);return el};
  function btn(label,action,parent,cls){const b=e('button',label,parent);b.type='button';b.onclick=action;if(cls)b.className=cls;return b}
  function stopArt(){epoch++;observer?.disconnect();observer=null;for(const url of urls)URL.revokeObjectURL(url);urls.clear()}
  function clear(){stopArt();host.replaceChildren();topControls?.replaceChildren();closeListPopup=null}
  function flag(id){return owned.levels.has(id)?'已持有':owned.state==='unavailable'?'持有状态待同步':'未持有'}
  function route(id){
   const u=new URL(win.location.href);u.hash=id??'';
   if(u.href!==win.location.href)win.history.replaceState(win.history.state,'',u);
  }
  async function picture(box,asset,rev,{preview=false}={}){
   if(!asset&&!preview)return;
   try{
    let url=preview?previewPortrait:null;
    if(!url){
     const blob=await loadArt(asset);
     if(epoch!==rev||!blob||!box.isConnected)return;
     url=URL.createObjectURL(blob);urls.add(url);
    }
    if(epoch!==rev||!box.isConnected)return;
    const img=e('img',null,box);img.alt='';img.onload=()=>{box.classList.add('art-ready');if(box.classList.contains('card-portrait')&&img.naturalHeight>1.35*img.naturalWidth)box.classList.add('catalog-tall-avatar')};
    img.onerror=()=>{img.remove();if(urls.delete(url))URL.revokeObjectURL(url)};
    img.src=url;
   }catch{}
  }
  function go(id,navigation=null){
   const c=list.find(x=>x.id===id);if(!c)return false;
   if(!openId)rememberId=id;
   openId=id;
   clear();route(id);onScreen('detail');win.scrollTo(0,0);const rev=epoch;
   const section=e('article');section.className='character-detail';
   const visual=e('div',null,section);visual.className='detail-visual';
   const portrait=e('div',null,visual);portrait.className='detail-portrait';
   e('span','立绘暂不可用',portrait).className='art-empty';
   const sidebar=e('div',null,section);sidebar.className='detail-panel';
   const caption=e('div',null,sidebar);caption.className='detail-nameplate';
   const identity=e('div',null,caption);identity.className='catalog-identity';
   for(const [name,src] of [[c.race,''],[c.element,c.element?'assets/elements/'+encodeURIComponent(c.element)+'.webp':''],[c.role,''],[c.region,'']]){
    if(!name)continue;const tag=e('span',null,identity);
    if(src){const icon=e('img',null,tag);icon.src=src;icon.alt=''}
    e('span',name,tag);
   }
   if(c.rarity){const rank=e('span','★'.repeat(c.rarity),caption);rank.className='catalog-rank';rank.setAttribute('aria-label',c.rarity+'星');}
   const h=e('h2',c.name,caption);h.tabIndex=-1;h.focus({preventScroll:true});
   e('span',flag(c.id),caption).className='detail-owned';
   const toolbar=e('div',null,section);toolbar.className='detail-tabs clearblue-detail-nav';toolbar.setAttribute('role','tablist');toolbar.setAttribute('aria-label','角色资料');
   const basic=e('section',null,sidebar),bio=e('section',null,sidebar);basic.className=bio.className='detail-content';
   const skillPane=e('section',null,sidebar),talentPane=e('section',null,sidebar),gearPane=e('section',null,sidebar);
   const panes=[basic,skillPane,talentPane,gearPane];
   panes.forEach((pane,i)=>{pane.className='detail-content';pane.id='catalog-pane-'+i;pane.tabIndex=0});
   const metricHeader=e('div',null,basic);metricHeader.className='catalog-metrics-head';
   e('h3','基础属性',metricHeader);
   if(owned.levels.has(c.id))e('strong','Lv.'+owned.levels.get(c.id),metricHeader);

   const metrics=e('div',null,basic);metrics.className='catalog-metrics';
   for(const [n,art] of [['生命','hp'],['魔力','mp'],['攻击','attack'],['防御','defense'],['速度','speed']]){
    const v=e('div',null,metrics),i=e('img',null,v);i.src='assets/character-roster-v1/icon-'+art+'.png';i.alt='';e('small',n,v);e('strong','—',v);
   }
   const metricNote=e('p','该角色暂未公开战斗数值。',basic);metricNote.className='catalog-stat-note';metricNote.hidden=true;metricNote.setAttribute('role','status');
   const metricBtn=btn('详情',ev=>{metricNote.hidden=!metricNote.hidden;ev.currentTarget.setAttribute('aria-expanded',String(!metricNote.hidden))},metrics,'catalog-metrics-detail');
   metricBtn.setAttribute('aria-expanded','false');
   const metricIcon=e('img',null,metricBtn);metricIcon.src=iconPath+'icon-detail.png';metricIcon.alt='';metricBtn.prepend(metricIcon);

   e('h3','技能',skillPane).className='catalog-skill-section';
   if(c.skills.length){
    const skills=e('div',null,skillPane);skills.className='skill-grid';
    const overview=e('div',null,basic);overview.className='catalog-skill-overview';
    for(const s of c.skills){
     const tile=e('div',null,skills),glyph=e('div',null,tile);glyph.className='catalog-skill-emblem';
     const i=e('img',null,glyph);i.src=iconPath+({普攻:'icon-attack.png',主力:'icon-skill.png',衍生:'icon-talent.png',绝招:'icon-star.png'}[s.slot]||'icon-skill.png');i.alt='';
     e('small',s.slot,tile);e('strong',s.name,tile);
     const jump=btn(null,()=>{tab(1);buttons[1].focus()},overview,'catalog-skill-jump');jump.setAttribute('aria-label','查看技能：'+s.name);jump.append(glyph.cloneNode(true));
    }
   }else e('p','暂无公开技能。',skillPane);
   e('h3','天赋',talentPane);e('p','暂无公开天赋资料。',talentPane);
   e('h3','魔装',gearPane);e('p','暂无公开魔装资料。',gearPane);
   e('h3','角色档案',bio);e('p',c.description||'暂无公开角色介绍。',bio).className='detail-bio';
   const foot=e('div',null,sidebar);foot.className='detail-footer';
   e('span',isolated?(subtitles.trial||'隔离展示，不授予持有资格。'):owned.levels.has(c.id)?'Lv.'+owned.levels.get(c.id):flag(c.id),foot);
   if(!owned.levels.has(c.id)){
    const source=e('p','暂无公开获取途径。',foot);source.hidden=true;source.setAttribute('role','status');
    btn('获取途径',ev=>{source.hidden=!source.hidden;ev.currentTarget.setAttribute('aria-expanded',String(!source.hidden))},foot,'asu-action').setAttribute('aria-expanded','false');
   }
   const adjacent=navigation||filterRows(list,filter).map(x=>x.id);
   const idx=adjacent.indexOf(id);
   for(const [label,delta] of [['上一位',-1],['下一位',1]]){
    const next=idx>=0?adjacent[idx+delta]:null;
    const nav=btn(delta<0?'‹':'›',()=>go(next,adjacent),visual,'catalog-arrow '+(delta<0?'prev':'next'));nav.setAttribute('aria-label',label);nav.disabled=!next;
   }
   const buttons=[['详情','detail'],['技能','skill'],['天赋','talent'],['魔装','gear']].map(([label,icon],i)=>{
    const b=btn(null,()=>tab(i),toolbar);const img=e('img',null,b);img.src=iconPath+'icon-'+icon+'.png';img.alt='';e('span',label,b);return b
   });
   function tab(i){
    panes.forEach((pane,j)=>{pane.hidden=i!==j;buttons[j].setAttribute('aria-selected',String(i===j));buttons[j].tabIndex=i===j?0:-1});bio.hidden=i!==0;sidebar.scrollTop=0;
   }
   buttons.forEach((x,i)=>{
    x.id='catalog-detail-tab-'+i;x.setAttribute('role','tab');x.setAttribute('aria-controls',panes[i].id);
    panes[i].setAttribute('role','tabpanel');panes[i].setAttribute('aria-labelledby',x.id);
    x.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const n=buttons.length,j=e.key==='Home'?0:e.key==='End'?n-1:(i+(e.key==='ArrowLeft'?-1:1)+n)%n;tab(j);buttons[j].focus()};
   });
   tab(0);
   void picture(portrait,c.assets.portrait||c.assets['battle-portrait'],rev,{preview:isolated&&!!previewPortrait});
   return true;
  }
  function listState(title,copy,action){
   const panel=e('section',null);panel.className='catalog-state';panel.setAttribute('role','status');
   const image=e('img',null,panel);image.src='assets/suntrack-systems/atlas.png';image.alt='';
   e('h2',title,panel);if(copy)e('p',copy,panel);
   if(action)btn(action,refresh,panel,'asu-action');
  }
  function show(){
   openId=null;clear();route(null);onScreen('list');
   if(!list.length){listState('暂无已发布角色。','官方角色发布后会显示在图鉴；你的本地档案仍可使用。','重新同步');return}
   const toolbar=e('div',null,topControls||host);toolbar.className='catalog-tools';
   const ownBar=e('div',null,toolbar);ownBar.className='catalog-ownership';ownBar.setAttribute('aria-label','持有状态筛选');
   if(owned.state==='unavailable')filter.ownership='all';
   const ownButtons=[];
   for(const [mode,label] of [['all','全部'],['owned','已持有'],['unowned','未持有']]){
    const b=btn(label,()=>{filter.ownership=mode;limit=12;for(const [v,el] of ownButtons)el.setAttribute('aria-pressed',String(v===mode));paint()},ownBar);
    b.setAttribute('aria-pressed',String(mode===filter.ownership));b.disabled=mode!=='all'&&owned.state==='unavailable';
    ownButtons.push([mode,b])
   }
   const controls=e('div',null,toolbar);controls.className='catalog-shortcuts';
   const fly=e('div',null,toolbar);fly.className='catalog-flyout';fly.hidden=true;
   const tabs=e('div',null,fly);tabs.className='asu-tabs catalog-role-filters';tabs.setAttribute('aria-label','战斗定位');
   const roleButtons=[];
   for(const value of ['',...roles]){
    const b=btn(value||'全部',()=>{filter.role=value;limit=12;for(const [r,x] of roleButtons)x.setAttribute('aria-pressed',String(r===value));paint()},tabs,'asu-tab');
    b.setAttribute('aria-pressed',String(value===filter.role));roleButtons.push([value,b]);
   }

   let activeFly='';
   function shortcut(label,art,pane){
    const b=btn(null,()=>{
     if(pane==='search'){if(activeFly)filterToggle.click();search.focus();return;}
     activeFly=activeFly===pane?'':pane;
     fly.hidden=!activeFly;fly.dataset.mode=activeFly;
     filterToggle.setAttribute('aria-expanded',String(activeFly==='filters'));
     if(activeFly)tabs.querySelector('button[aria-pressed=true]')?.focus();
    },controls,'catalog-icon-button');
    b.setAttribute('aria-label',label);if(pane==='filters')b.setAttribute('aria-expanded','false');
    const i=e('img',null,b);i.src=iconPath+art;i.alt='';return b;
   }
   closeListPopup=()=>{
    if(!activeFly)return false;
    const origin=activeFly==='search'?searchToggle:filterToggle;
    origin.click();origin.focus({preventScroll:true});return true;
   };
   const searchToggle=shortcut('打开搜索','icon-search.png','search');
   const filterToggle=shortcut('打开元素筛选','icon-filter.png','filters');
   const search=e('input',null,controls);search.type='search';search.placeholder='搜索姓名、编号、种族';search.setAttribute('aria-label','搜索官方角色');search.value=filter.query;
   const filters=e('div',null,fly);filters.className='catalog-filter-options';
   const select=e('select',null,filters);select.setAttribute('aria-label','元素筛选');
   e('option','全部元素',select).value='';
   for(const v of elements)e('option',v,select).value=v;
   select.value=filter.element;select.onchange=()=>{filter.element=select.value;limit=12;paint()};
   btn('重新同步',refresh,filters);
   btn(levelDescending?'等级 ↓':'等级 ↑',ev=>{
    levelDescending=!levelDescending;ev.currentTarget.textContent=levelDescending?'等级 ↓':'等级 ↑';paint();
   },controls,'catalog-sort');
   const count=e('p');count.setAttribute('aria-live','polite');count.className='catalog-count';
   const layout=e('div');layout.className='clearblue-catalog-grid';
   const featured=e('aside',null,layout);featured.className='catalog-featured';
   const listing=e('div',null,layout);listing.className='catalog-listing';
   const groups=e('div',null,listing);groups.className='catalog-groups';
   const more=btn('显示更多',()=>{limit+=12;paint()},listing,'catalog-more');
   function paint(){
    stopArt();const rev=epoch;
    const matched=filterRows(list,filter),have=matched.filter(c=>owned.levels.has(c.id)).sort((a,b)=>(owned.levels.get(a.id)-owned.levels.get(b.id))*(levelDescending?-1:1)),rest=matched.filter(c=>!owned.levels.has(c.id)),all=filter.ownership==='owned'?have:filter.ownership==='unowned'?rest:have.concat(rest);
    const shown=all.slice(0,limit),shownIds=new Set(shown.map(c=>c.id)),navIds=all.map(c=>c.id);
    featured.replaceChildren();
    const primary=all.find(c=>c.id===rememberId)||all[0];
    featured.hidden=!primary;layout.classList.toggle('no-feature',!primary);
    if(primary){
     const imageBox=e('div',null,featured);imageBox.className='catalog-featured-art';
     const caption=e('div',null,featured);caption.className='catalog-featured-caption';
     e('h2',primary.name,caption);e('p',[primary.race,primary.element].filter(Boolean).join(' / '),caption);
     const mark=flag(primary.id);
     if(mark!=='已持有')e('span',mark,caption).className='detail-owned';
     if(mark!=='已持有')imageBox.classList.add('catalog-featured-dim');
     const source=primary.assets.portrait||primary.assets.avatar;
     if(source)void picture(imageBox,source,rev);
    }
    groups.replaceChildren();more.hidden=shown.length===all.length;
    count.textContent='已显示 '+shown.length+' / '+all.length+' 位角色'+(owned.state==='guest'?' · 游客浏览':owned.state==='unavailable'?' · 持有状态未同步':'');
    if(!all.length){
     const empty=e('section',null,groups);empty.className='catalog-state catalog-filter-state';empty.setAttribute('role','status');
     e('h2','没有符合条件的角色。',empty);
     btn('清除筛选',()=>{filter.query=filter.element=filter.role='';filter.ownership='all';show();topControls?.querySelector('input[type=search]')?.focus()},empty,'asu-action');
    }
    if(win.IntersectionObserver)observer=new win.IntersectionObserver(entries=>{for(const x of entries)if(x.isIntersecting){observer?.unobserve(x.target);const c=list.find(c=>c.id===x.target.dataset.characterId);if(c?.assets.avatar?.bytes<=4*1024*1024)void picture(x.target,c.assets.avatar,rev)}},{rootMargin:'100px'});
    for(const [label,source,unowned] of [['已持有',have,false],[owned.state==='unavailable'?'持有状态未同步':'未持有',rest,true]]){
     if(!source.some(c=>shownIds.has(c.id)))continue;
     const group=e('section',null,groups);group.className='catalog-group';
     e('h2',label+' '+String(source.length).padStart(2,'0'),group).className='asu-section';
     const cards=e('div',null,group);cards.className='cards';
     for(const c of source.filter(c=>shownIds.has(c.id))){
      const card=btn(null,()=>go(c.id,navIds),cards,'card'+(unowned?' card-dim':''));
      card.classList.toggle('catalog-featured-card',c.id===primary?.id);card.dataset.characterId=c.id;card.setAttribute('aria-label',c.name+'，'+flag(c.id));
      const cover=e('div',null,card);cover.className='card-portrait';cover.dataset.characterId=c.id;
      const badge=e('span',null,cover);badge.className='portrait-element';badge.title=c.element+'元素';
      const element=e('img',null,badge);element.src='assets/elements/'+encodeURIComponent(c.element)+'.webp';element.alt=c.element+'元素';
      e('span',unowned?flag(c.id):'Lv.'+owned.levels.get(c.id),cover).className='card-tag';
      e('strong',c.name,card);
      if(observer)observer.observe(cover);
      else if(c.assets.avatar?.bytes<=4*1024*1024)void picture(cover,c.assets.avatar,rev);
     }
    }
   }
   search.oninput=()=>{filter.query=search.value;limit=12;paint()};paint();
   if(rememberId){const card=groups.querySelector('button[data-character-id="'+rememberId+'"]');card?.focus({preventScroll:true});rememberId=null}
  }
  async function refresh(){
   clear();const rev=epoch;let requested=win.location.hash.slice(1);
   if(!/^CHR-[0-9]{6}$/.test(requested))requested=null;
   listState('正在同步角色图鉴…');
   try{
    const [rows,ownedRows]=await Promise.all([load(),Promise.resolve().then(loadOwned).catch(()=>({state:'unavailable'}))]);
    if(epoch!==rev)return;
    list=readRows(rows);owned=ownership(ownedRows);
    if(!(requested&&go(requested)))show();
   }catch(err){if(epoch===rev){list=[];owned=ownership();host.replaceChildren();listState(err?.status===404?'当前服务器尚未开放全服图鉴。':'暂时无法同步角色图鉴。','本地档案不受影响。','重试')}}
  }
  function back(){if(!openId)return closeListPopup?.()??false;show();return true}
  void refresh();
  return {refresh,back,destroy:clear};
 }
 return Object.freeze({readRows,filterRows,assetLocation,verifiedPortrait,ownership,mount});
});
