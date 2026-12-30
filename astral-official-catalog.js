(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;else root.AstralOfficialCatalog=api;
})(globalThis,function(){
 'use strict';
const SlaytiaR1=(()=>{
 const id='CHR-900001',keys=['hp','mp','attack','defense','speed']
 const initial=[677,726,720,36,126],step=[68,12,30,5,2]
 function stats(level){
 if(!Number.isInteger(level)||level<1||level>90)throw RangeError('等级必须在 1 到 90 之间')
 return Object.fromEntries(keys.map((k,i)=>[k,initial[i]+step[i]*(level-1)]))}
 const skills=[
 ['空之镰·裁断',100,0,0,'恢复最大魔力的 5%'],
 ['空域魔枪',325,15,3,'五段，每段 65%'],
 ['虚空置换',180,5,2,'下次行动攻击提高 18%，不叠加'],
 ['神羽天击',1021,50,8,'消耗最大魔力的一半']
 ].map(([name,percent,costPct,cooldown,effect],i)=>({name,percent,costPct,cooldown,effect,slot:['普攻','主力','衍生','绝招'][i]}))
 const talents=[['星间回响','置换后的攻击加成由 18% 提高至 25%'],['天羽谐律','每次行动结束恢复 10 点基础魔力，受获取效率影响'],['空枢行迹','魔枪的魔力消耗降低 15%'],['裂界神辉','神羽天击伤害额外提高 20%']].map(([name,effect])=>({name,effect}))
 function matches(c,revision=1){return c?.id===id&&c.revision===revision&&c.name==='斯蕾缇娅'&&c.element==='空数'&&c.race==='天翼族'&&c.role==='输出'&&['913421b7f6854193502189125a90e5625e82dec369e764dc8a94806e9379111a','a6e8400eafa9c01a56d5c7c0b53935d83dad99dbe89f81fd3463952caa0f7864'].includes(c.assets?.portrait?.sha256)&&skills.every((s,i)=>c.skills?.[i]?.name===s.name)}
 function start(level,unlocked=[]){
 if(!Array.isArray(unlocked)||unlocked.some(n=>!Number.isInteger(n)||n<1||n>4))throw RangeError('天赋槽无效')
 const base=stats(level);return {level,mp:base.mp,turn:1,ready:[1,1,1,1],unlocked:[...new Set(unlocked)],bonus:0}}
 function cast(s,i){
 const a=skills[i],base=stats(s.level),has=x=>s.unlocked.includes(x)
 if(!Number.isInteger(i)||!a||s.turn<s.ready[i])throw Error('技能冷却中')
 const cost=Math.round(base.mp*a.costPct*(i===1&&has(3)?85:100)/10000)
 if(s.mp<cost)throw Error('魔力不足')
 const pct=Math.round(a.percent*(100+s.bonus)*(i===3&&has(4)?120:100)/100)/100
 const hits=i===1?5:1
 const ready=s.ready.slice();ready[i]=s.turn+Math.max(1,a.cooldown)
 const regen=(i===0?Math.round(base.mp*.05):0)+(has(2)?12:0)
 return {...s,turn:s.turn+1,mp:Math.min(base.mp,s.mp-cost+regen),ready,bonus:i===2?(has(1)?25:18):0,
 last:{name:a.name,cost,pct,hits,preMitigation:Math.round(base.attack*pct/100)}}}
 return {id,initial,step,stats,skills,talents,matches,start,cast}
})()

function feliciaR1(r,assets){
 const b=r.battle_config,g=b?.progression,keys=['hp','mp','attack','defense','speed'];
 const start=[612,864,648,24,118],step=[62,15,27,3,2];
 if(r.character_id!=='CHR-900002'||r.revision!==1||r.display_name!=='菲莉娅'||r.element!=='暗'||r.role!=='辅助'||r.profile?.race!=='天翼族'||
 b?.engine!=='APB-extension/1'||b.candidateSha256!=='6fa086aec2556c9bd5ed15394bc10e7a72f4586fba2d83f811da54d281aed775'||
 b.engineSha256!=='024678bf0a54f5dcf4b9e630276e34a62fab6c249c504f82a5bc17c77b898b09'||assets.avatar?.sha256!=='a264af852a5507a1570db3abf1fb809768a4457fc0e47a92c9ab55a2b5d62455'||
 g?.levelCap!==90||g?.breakthroughEvery!==10||!keys.every((k,i)=>g.base?.[k]===start[i]&&g.increments?.[k]===step[i])||
 ![b.skills,b.talentDisplay].every(rows=>Array.isArray(rows)&&rows.length===4&&rows.every(x=>text(x?.name,100)&&text(x?.effect,1000))))return null;
 return {stats(level){
  if(!Number.isInteger(level)||level<1||level>90)throw RangeError('等级必须在 1 到 90 之间');
  return Object.fromEntries(keys.map((k,i)=>[k,start[i]+(level-1)*step[i]]));
 },skills:b.skills.map((s,i)=>({name:text(s.name,100),effect:text(s.effect,1000),slot:slots[i]})),
 talents:b.talentDisplay.map(t=>({name:text(t.name,100),effect:text(t.effect,1000)}))};
}
 const slots=['普攻','主力','衍生','绝招'];
 const artBase='https://caomei3323886539-dev.github.io/aiyer-character-editor/';
 const artRepo='caomei3323886539-dev/aiyer-character-editor@main/';
 const artCacheName='astral-official-art-v1';
 const artPath=/^assets\/character\/official\/CHR-[0-9]{6}\/r[1-9][0-9]*\/(?:avatar|portrait|battle-portrait)\.png$/;
 function artRepoPath(path){
  // The signed R2 art is distributed under 295 V2, not copied to root assets.
  return path.startsWith('assets/character/official/CHR-900001/r2/')?'resource-updates/295/2/'+path:path;
 }
 function assetLocation(path,location){
  if(!artPath.test(path))throw Error('无效的官方资源位置');
  // APKs never need an update for a newly published asset. Web uses its own
  // release path (also allows the exact same code to run in isolated fixtures).
  // The signed R2 art is distributed under 295 V2, not copied to root assets.
  // The renderer still verifies each hash against the official catalog.
  if(path.startsWith('assets/character/official/CHR-900001/r2/'))return new URL('resource-updates/295/2/'+path,artBase).href;
  return location?.hostname==='appassets.androidplatform.net'?new URL(path,artBase).href:path;
 }
 function assetLocations(path,location){
  if(!artPath.test(path))throw Error('无效的官方资源位置');
  const repoPath=artRepoPath(path),urls=[];
  if(location?.hostname==='appassets.androidplatform.net')urls.push(path);
  urls.push(
   'https://fastly.jsdelivr.net/gh/'+artRepo+repoPath,
   'https://cdn.jsdelivr.net/gh/'+artRepo+repoPath,
   'https://caomei3323886539-dev.github.io/aiyer-character-editor/'+repoPath
  );
  return urls;
 }
 function filterRows(rows,{query='',element='',role=''}={}){
  const q=String(query).normalize('NFKC').trim().toLowerCase();
  return rows.filter(c=>(!element||c.element===element)&&(!role||c.role===role)&&
   (!q||[c.name,c.id,c.race,c.element].some(v=>v.normalize('NFKC').toLowerCase().includes(q))));
 }
 const elements=new Set(['火','水','风','雷','冰','草','地','光','暗','空数']);
 const SlaytiaR2=Object.freeze({...SlaytiaR1,skills:Object.freeze([
  [120,'对指定敌方单体造成 120% 空数伤害，命中后施加 1 层空域裂痕并恢复最大魔力的 5%。出手前已有 5 层时追加 30% 空数伤害。'],
  [375,'指定敌方单体，五段各 75% 空数伤害，结算后施加 2 层裂痕。出手前至少 3 层时追加一段 75%。'],
  [180,'对指定敌方单体造成 180% 空数伤害，施加 1 层空域裂痕；获得空域共鸣：下次攻击力 +18%、空数伤害加成 +10 个百分点。再次置换先消耗旧共鸣，再获得新共鸣。'],
  [1021,'对指定敌方单体造成 1021% 空数伤害。引爆并清除裂痕，每层追加 40% 空数伤害；引爆 5 层再追加 100%。满层倍率 1321%。']
 ].map(([percent,effect],i)=>Object.freeze({...SlaytiaR1.skills[i],percent,effect:effect+' 裂痕最多 5 层，持续目标 3 次行动；每层仅使斯蕾缇娅对该目标的空数伤害提高 3%，再次施加刷新。'})))});
 const slaytiaR2Art=Object.freeze({
  avatar:'dff27df8c37627140e515d6b077cf8bb92db356db8dd27e0903121e4672106c5',
  'battle-portrait':'6494912e66fd4f0d659a62d96420f87d4c28344ea3eb82957775cf17b757623f',
  portrait:'a6e8400eafa9c01a56d5c7c0b53935d83dad99dbe89f81fd3463952caa0f7864'
 });
 function slaytiaRelease(c){return SlaytiaR1.matches(c,1)?SlaytiaR1:
  SlaytiaR1.matches(c,2)&&Object.entries(slaytiaR2Art).every(([kind,hash])=>c.assets?.[kind]?.sha256===hash)?SlaytiaR2:null}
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
   const raw=r.battle_config?.skills,felicia=feliciaR1(r,assets);
   const skills=Array.isArray(raw)&&raw.length===4?raw.map((s,i)=>({slot:slots[i],name:text(s?.name,100)})).filter(s=>s.name):[];
   return {id:r.character_id,name:text(r.display_name,100),revision:r.revision,element:r.element,role:r.role,race:text(r.profile?.race,60),description:text(r.profile?.description,4000),region:text(r.profile?.region,60),rarity:Number.isInteger(r.profile?.rarity)&&r.profile.rarity>=1&&r.profile.rarity<=5?r.profile.rarity:(r.character_id===SlaytiaR1.id&&(r.revision===1||slaytiaRelease({id:r.character_id,revision:r.revision,name:r.display_name,element:r.element,role:r.role,race:r.profile?.race,skills,assets}))?5:null),skills:felicia?.skills??skills,assets,felicia};
  });
 }
 async function readPortraitBytes(response,asset){
  if(!response?.ok||!response.body)throw Error('立绘未同步');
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
  return bytes;
 }
 async function verifyPortraitBytes(bytes,asset,cryptoApi){
  if(!(bytes instanceof Uint8Array)||bytes.byteLength!==asset.bytes)throw Error('立绘大小不一致');
  const signature=bytes.subarray(0,8);
  if(signature.join()!=='137,80,78,71,13,10,26,10')throw Error('立绘不是 PNG');
  const hash=Array.from(new Uint8Array(await cryptoApi.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
  if(hash!==asset.sha256)throw Error('立绘校验失败');
  return new Blob([bytes],{type:'image/png'});
 }
 function artCacheRequest(asset){
  return 'https://astral-official-art.local/'+asset.path+'?sha256='+asset.sha256+'&bytes='+asset.bytes;
 }
 async function openArtCache(cachesApi){
  try{
   if(!cachesApi||typeof cachesApi.open!=='function')return null;
   return await cachesApi.open(artCacheName);
  }catch{return null}
 }
 async function readCachedPortrait(asset,cryptoApi,cachesApi){
  const cache=await openArtCache(cachesApi);if(!cache)return null;
  try{
   const hit=await cache.match(artCacheRequest(asset));
   if(!hit)return null;
   const bytes=await readPortraitBytes(hit,asset);
   return await verifyPortraitBytes(bytes,asset,cryptoApi);
  }catch{
   try{await cache.delete(artCacheRequest(asset))}catch{}
   return null;
  }
 }
 async function writeCachedPortrait(asset,blob,cachesApi){
  const cache=await openArtCache(cachesApi);if(!cache||!blob)return;
  try{await cache.put(artCacheRequest(asset),new Response(blob,{headers:{'Content-Type':'image/png'}}))}catch{}
 }
 async function fetchVerifiedPortrait(url,asset,fetcher,cryptoApi,timeout){
  const response=await fetcher(url,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(timeout)});
  return verifyPortraitBytes(await readPortraitBytes(response,asset),asset,cryptoApi);
 }
 async function verifiedPortrait(asset,{fetcher,cryptoApi=globalThis.crypto,location=globalThis.location,caches:cachesApi=globalThis.caches,timeout}={}){
  if(!asset)return null;
  if(!artPath.test(asset.path)||!Number.isSafeInteger(asset.bytes)||asset.bytes<57||asset.bytes>20*1024*1024)throw Error('立绘清单无效');
  const cached=await readCachedPortrait(asset,cryptoApi,cachesApi);
  if(cached)return cached;
  // Existing tests and live acceptance pass a fetcher that still receives the
  // catalog path. Production callers omit fetcher and walk every mirror.
  if(typeof fetcher==='function'){
   const blob=await fetchVerifiedPortrait(asset.path,asset,fetcher,cryptoApi,timeout??12000);
   await writeCachedPortrait(asset,blob,cachesApi);
   return blob;
  }
  const load=globalThis.fetch;
  let last=Error('立绘未同步');
  for(const url of assetLocations(asset.path,location)){
   try{
    const blob=await fetchVerifiedPortrait(url,asset,load,cryptoApi,timeout??18000);
    await writeCachedPortrait(asset,blob,cachesApi);
    return blob;
   }catch(error){last=error}
  }
  throw last;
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
 function mount(host,{load,loadArt=verifiedPortrait,loadOwned=async()=>({state:'guest'}),isolated=false,previewPortrait=null,subtitles={},topControls=null,onScreen=()=>{},growth=null,dimensions=null,actor=null,onGrowth=()=>{}}){
  const doc=host.ownerDocument,win=doc.defaultView;
  let epoch=0,list=[],openId=null,limit=12,owned=ownership(),observer=null,rememberId=null,closeListPopup=null;
  const urls=new Set();
  let levelDescending=true, favoritesOnly=false;
  const favorites=new Set();
  const atlas='assets/character-atlas/';
  const elementIcon=value=>atlas+'elements/'+encodeURIComponent(value)+'.png';
  const filter={query:'',element:'',role:'',ownership:'all'};
  const iconPath='assets/character-roster-v1/';
  const e=(tag,label,parent=host)=>{const el=doc.createElement(tag);if(label!=null)el.textContent=label;parent.append(el);return el};
  function btn(label,action,parent,cls){const b=e('button',label,parent);b.type='button';b.onclick=action;if(cls)b.className=cls;return b}
  function rating(value,parent,extra=''){
   if(!value)return;
   const rank=e('span',null,parent);rank.className='astral-star-rating '+extra;
   rank.setAttribute('role','img');rank.setAttribute('aria-label',value+'星');
   for(let i=0;i<value;i++){const img=e('img',null,rank);img.src='assets/recruitment/startrack/rating-star.png';img.alt=''}
  }
  function stopArt(){epoch++;observer?.disconnect();observer=null;for(const url of urls)URL.revokeObjectURL(url);urls.clear()}
  function clear(){stopArt();host.replaceChildren();topControls?.replaceChildren();closeListPopup=null}
  function flag(id){return owned.levels.has(id)?'已持有':owned.state==='unavailable'?'持有状态待同步':'未持有'}
  function route(id){
   const u=new URL(win.location.href);u.hash=id??'';
   if(u.href!==win.location.href)win.history.replaceState(win.history.state,'',u);
  }
  async function picture(box,asset,rev,{preview=false}={}){
   if(!asset&&!preview)return false;
   let url=preview?previewPortrait:null;
   try{
    if(!url){
     const blob=await loadArt(asset);
     if(epoch!==rev||!blob||!box.isConnected)return false;
     url=URL.createObjectURL(blob);urls.add(url);
    }
    const img=doc.createElement('img');img.alt='';
    img.src=url;
    await img.decode();
    if(epoch!==rev||!box.isConnected)return false;
    if(box.classList.contains('card-portrait')){
     img.className='atlas-portrait-art';
     box.classList.toggle('catalog-tall-avatar',img.naturalHeight>1.35*img.naturalWidth);
    }
    box.prepend(img);
    box.classList.add('art-ready');
    return true;
   }catch{
    if(urls.delete(url))URL.revokeObjectURL(url);
    return false;
   }
  }
  function go(id,navigation=null){
   const c=list.find(x=>x.id===id);if(!c)return false;
   if(!openId)rememberId=id;
   openId=id;
   clear();route(id);onScreen('detail');win.scrollTo(0,0);const rev=epoch;
   const section=e('article');section.className='character-detail'+(!isolated&&win.AstralCharacterPlayer?' cp-wide':'');
   const rail=e('aside',null,section);rail.className='aum-catalog-rail';rail.setAttribute('aria-label','角色列表');
   const railHead=e('div',null,rail);railHead.className='sec';e('strong','角色列表',railHead);
   const railCount=e('span',String(list.length).padStart(2,'0'),railHead);railCount.className='aum-catalog-count';
   for(const row of list){
    const item=btn(null,()=>go(row.id,navigation||list.map(x=>x.id)),rail,'aum-catalog-item');
    item.setAttribute('aria-current',String(row.id===c.id));
    const face=e('span',null,item);face.className='aum-catalog-face';
    const fallback=row.id==='CHR-900002'?'assets/character/official/CHR-900002/r1/avatar.png':row.id==='CHR-900001'?'resource-updates/295/2/assets/character/official/CHR-900001/r2/avatar.png':'';
    const paintFallback=()=>{if(!fallback||face.querySelector('img'))return;const img=doc.createElement('img');img.alt='';img.src=fallback;face.prepend(img)};
    if(row.assets.avatar)void picture(face,row.assets.avatar,rev).then(ok=>{if(!ok)paintFallback()});
    else paintFallback();
    const meta=e('span',null,item);meta.className='aum-catalog-meta';
    e('strong',row.name,meta);
    const line=e('span',null,meta);line.className='aum-catalog-line';
    rating(row.rarity,line);
    if(owned.levels.has(row.id))e('b','Lv.'+owned.levels.get(row.id),line);
    else e('small',[row.element,row.role].filter(Boolean).join(' · '),line);
   }
   const visual=e('div',null,section);visual.className='detail-visual';
   const portrait=e('div',null,visual);portrait.className='detail-portrait';
   e('span','立绘暂不可用',portrait).className='art-empty';
   const sidebar=e('div',null,section);sidebar.className='detail-panel';
   const fav=btn('♡',()=>{
    if(favorites.has(c.id))favorites.delete(c.id);else favorites.add(c.id);
    paintHeart()
   },sidebar,'glass-heart');
   function paintHeart(){const pin=favorites.has(c.id);fav.textContent=pin?'♥':'♡';fav.setAttribute('aria-label',pin?'取消常用':'设为常用');fav.setAttribute('aria-pressed',String(pin))}
   paintHeart()
   const caption=e('div',null,sidebar);caption.className='detail-nameplate';
   const levelBox=e('div',null,sidebar);levelBox.className='aum-level-box';
   e('small','Lv.',levelBox);
   const levelValue=e('b',String(owned.levels.get(c.id)||1),levelBox);
   e('span','/ 90',levelBox);
   const identity=e('div',null,caption);identity.className='catalog-identity';
   for(const [name,src] of [[c.element,c.element?elementIcon(c.element):''],[c.role,''],[c.race,''],[c.region,'']]){
    if(!name)continue;const tag=e('span',null,identity);
    if(src){const icon=e('img',null,tag);icon.src=src;icon.alt=''}
    e('span',name,tag);
   }
   rating(c.rarity,caption,'catalog-rank');
   const h=e('h2',c.name,caption);h.tabIndex=-1;h.focus({preventScroll:true});
   const levelLabel=e('span',owned.levels.has(c.id)?'Lv.'+owned.levels.get(c.id):flag(c.id),caption);levelLabel.className='detail-owned';
   const toolbar=e('div',null,sidebar);toolbar.className='detail-tabs clearblue-detail-nav';toolbar.setAttribute('role','tablist');toolbar.setAttribute('aria-label','角色资料');
   const basic=e('section',null,sidebar),bio=e('section',null,sidebar);basic.className=bio.className='detail-content';
   const skillPane=e('section',null,sidebar),talentPane=e('section',null,sidebar),gearPane=e('section',null,sidebar);
   const player=!isolated&&win.AstralCharacterPlayer;
   const growthPane=player?e('section',null,sidebar):null;
   const bondPane=player?e('section',null,sidebar):null;
   const panes=[basic,skillPane,talentPane,gearPane];if(bondPane)panes.push(bondPane);if(player)panes.splice(1,0,growthPane);
   panes.forEach((pane,i)=>{pane.className='detail-content';pane.id='catalog-pane-'+i;pane.tabIndex=0});
   const metricHeader=e('div',null,basic);metricHeader.className='catalog-metrics-head';
   e('h3','核心属性',metricHeader);
   const metricLevel=owned.levels.has(c.id)?e('strong','Lv.'+owned.levels.get(c.id),metricHeader):null;

   const sl=slaytiaRelease(c),lv=owned.levels.get(c.id)||1,progress=sl||c.felicia;
   const base=progress?.stats(lv)??null;
   const metrics=e('div',null,basic);metrics.className='catalog-metrics';
   const statFields={};
   const caps=progress?.stats(90)??null;
   for(const [n,art] of [['生命','hp'],['魔力','mp'],['攻击','attack'],['防御','defense'],['速度','speed']]){
    const v=e('div',null,metrics);e('small',n,v);
    const track=e('i',null,v);track.className='aum-stat-bar';
    const fill=e('b',null,track);
    const value=base?base[art]:null, cap=caps?caps[art]:null;
    fill.style.width=(value!=null&&cap?Math.max(8,Math.min(100,value/cap*100)):0)+'%';
    statFields[art]=e('strong',base?String(base[art]):'—',v);
    statFields[art].dataset.cap=cap??'';
   }
   const metricNote=e('p',sl?'Lv.'+lv+' · 裸装基础值　暴击率 25%　暴击伤害 180%　魔力获取效率 120%　治疗加成 0%　元素伤害与抗性 15%':progress?'Lv.'+lv+' · 裸装基础值':'该角色暂未公开战斗数值。',basic);metricNote.className='catalog-stat-note';metricNote.hidden=true;metricNote.setAttribute('role','status');
   const metricBtn=btn('进阶属性',ev=>{metricNote.hidden=!metricNote.hidden;ev.currentTarget.setAttribute('aria-expanded',String(!metricNote.hidden))},metrics,'catalog-metrics-detail');
   metricBtn.setAttribute('aria-expanded','false');
   const detailText=e('p',c.description||'暂无公开角色介绍。',metricNote);detailText.className='glass-story'

   if(!player){
   e('h3','技能',skillPane).className='catalog-skill-section';
   if(c.skills.length){
    const skills=e('div',null,skillPane);skills.className='skill-grid';
    const overview=e('div',null,basic);overview.className='catalog-skill-overview';
    for(const s of c.skills){
     const tile=e('div',null,skills),glyph=e('div',null,tile);glyph.className='catalog-skill-emblem';
     const i=e('img',null,glyph);i.src=iconPath+({普攻:'icon-attack.png',主力:'icon-skill.png',衍生:'icon-talent.png',绝招:'icon-star.png'}[s.slot]||'icon-skill.png');i.alt='';
     e('small',s.slot,tile);e('strong',s.name,tile);
     if(sl){const k=sl.skills.find(k=>k.name===s.name);tile.title=k.effect;
       tile.style.height='auto';tile.style.minHeight='6em';const info=e('small',k.percent+'% · 耗魔 '+k.costPct+'% · 冷却 '+k.cooldown+' 回合　'+k.effect,tile);
       info.style.cssText='grid-column:1/-1;white-space:normal;line-height:1.45;font-size:clamp(11px,1.45vw,18px)';}
     else if(s.effect)e('small',s.effect,tile);
     const jump=btn(null,()=>{tab(1);buttons[1].focus()},overview,'catalog-skill-jump');jump.setAttribute('aria-label','查看技能：'+s.name);jump.append(glyph.cloneNode(true));
    }
   }else e('p','暂无公开技能。',skillPane);
   e('h3','天赋',talentPane);if(progress){for(const t of progress.talents){e('strong',t.name,talentPane);e('p',t.effect,talentPane)}}else e('p','暂无公开天赋资料。',talentPane);
   e('h3','魔装',gearPane);e('p','暂无公开魔装资料。',gearPane);
   }
   e('h3','角色档案',bio);e('p',c.description||'暂无公开角色介绍。',bio).className='detail-bio';
   caption.append(bio);
   const foot=e('div',null,sidebar);foot.className='detail-footer';
   e('span',isolated?(subtitles.trial||'隔离展示，不授予持有资格。'):owned.levels.has(c.id)?'Lv.'+owned.levels.get(c.id):flag(c.id),foot);
   btn('设为看板',()=>{
    try{localStorage.setItem('astral_official_lobby_board_v1',c.id)}catch{}
    const host=win.parent!==win?win.parent:win;
    try{host.localStorage?.setItem('astral_official_lobby_board_v1',c.id)}catch{}
    host.AstralLobbyTopbar?.refresh?.();
    (win.AstralMessage||host.AstralMessage)?.notify?.('已设为看板');
   },foot,'aum-board');
   if(sl&&!isolated&&owned.levels.has(c.id)&&win.parent!==win){
    btn('记忆大厅',async()=>{const host=win.parent.AstralCatalogHost;
      if(!host?.openSlaytia||!await host.openSlaytia()){const ui=win.AstralMessage||win.parent?.AstralMessage;if(ui)void ui.notice('请检查持有状态，并确认已下载《夜航灯下》纯插画包。')}},foot,'asu-action')
   }
   if(!owned.levels.has(c.id)){
    const source=e('p','暂无公开获取途径。',foot);source.hidden=true;source.setAttribute('role','status');
    btn('获取途径',ev=>{source.hidden=!source.hidden;ev.currentTarget.setAttribute('aria-expanded',String(!source.hidden))},foot,'asu-action').setAttribute('aria-expanded','false');
   }
   if(player){
    const model={...c,owned:owned.levels.has(c.id),level:owned.levels.get(c.id),skills:progress?.skills??c.skills,talents:progress?.talents??[]};
    const drawPanes=[];
     let bondMounted=false;
     sidebar.mountBond=()=>{if(!bondMounted){bondMounted=true;drawPanes[4]()}};
    ['growth','skill','talent','gear','bond'].forEach((page,n)=>{
     let selected=0;
     function draw(i=selected){selected=i;player.show(panes[n+1],model,page,i,draw)}
     drawPanes.push(draw);if(page!=='bond')draw();
    });
    if(progress&&model.owned&&growth){
     let pending=null,busy=false;
     const owner=actor?.();
     const current=()=>epoch===rev&&(!actor||!!owner&&actor()===owner);
     function redraw(){for(const draw of drawPanes.slice(0,4))draw();}
     const update=state=>{
      if(epoch!==rev)return;
      model.accountGrowth=state;
      model.level=state.level;model.stage=state.stage;
      model.skills=progress.skills.map((skill,i)=>({...skill,level:state.skills?.[i]??1}));
      model.talents=progress.talents.map((talent,i)=>({...talent,active:state.talents?.includes(i+1)}));
      owned.levels.set(c.id,state.level);
      for(const field of [levelLabel,metricLevel])if(field)field.textContent='Lv.'+state.level;
      const stats=progress.stats(state.level);
      for(const [key,field] of Object.entries(statFields)){
       field.textContent=String(stats[key]);
       const fill=field.parentElement?.querySelector('.aum-stat-bar b');
       const cap=Number(field.dataset.cap)||progress.stats(90)[key];
       if(fill&&cap)fill.style.width=Math.max(8,Math.min(100,stats[key]/cap*100))+'%';
      }
      if(levelValue)levelValue.textContent=String(state.level);
     };
     model.syncGrowth=async(action='read',payload={})=>{
      if(busy||!current())return;
      if(action!=='read'&&!pending){
       if(!model.accountGrowth)return;
       const isDimension=!['train','ascend'].includes(action);
       if(isDimension&&!model.dimensions)return;
       pending={action,isDimension,payload:{...payload,p_request:crypto.randomUUID(),...(isDimension?
        {p_expected:model.dimensions.revision}:{p_level:model.accountGrowth.level,p_stage:model.accountGrowth.stage})}};
      }
      const request=pending||{action:'read',payload:{}};
      busy=true;model.growthBusy=true;model.growthNotice='正在同步账号养成…';redraw();
      try{
       if(request.isDimension){
        const state=await dimensions(c.id,request.action,request.payload);
        if(!current())return;
        model.dimensions=state;update(state.growth);pending=null;
       }else{
        const result=await growth(c.id,request.action,request.payload);
        if(!current())return;
        update(result);pending=null;
        model.dimensions=null;
        if(dimensions){
         try{
          const state=await dimensions(c.id);
          if(!current())return;
          model.dimensions=state;update(state.growth);
         }catch{/* V1 data remains usable if the separate magic gear service is unavailable. */}
        }
       }
       if(!current())return;
       model.growthNotice=request.action==='read'?'已同步账号养成':'养成已保存至账号';
       if(request.action!=='read')onGrowth();
      }catch(e){
       const errors={GROWTH_LEVEL_CAP:'已达当前等级上限。',GROWTH_ASCENSION_LOCKED:'达到等级上限后才能突破。',
        GROWTH_STALE:'角色进度已变化，请重新同步。',AMI_INSUFFICIENT_MATERIALS:'账号材料不足。',
        WALLET_INSUFFICIENT_BALANCE:'因玛那不足。',DIM_STALE:'账号养成已变化，请重新同步。',
        DIM_RULE_NOT_OPEN:'对应的正式规则尚未开放。',DIM_INSUFFICIENT_STONES:'角色心魂石不足。',
        DIM_SKILL_CAP:'已达当前技能等级上限。',DIM_ALREADY_ACTIVATED:'该天赋已激活，请重新同步。',
        DIM_GEAR_EXISTS:'此槽位已构筑，请重新同步。',DIM_GEAR_MISSING:'请先构筑该槽位。',
        DIM_MAX_LOCKS:'最多锁定两个词条。',DIM_INVALID:'该操作不可用，请重新同步。',
        DIM_REQUEST_CONFLICT:'提交已失效，请重新同步。'};
       if(Object.hasOwn(errors,e.code))pending=null;
       if(!pending||request.isDimension)model.dimensions=null;
       if(!pending||request.isDimension)model.accountGrowth=null;
       model.growthNotice=errors[e.code]||'暂时无法同步，请重试。';
      }finally{
       busy=false;model.growthBusy=false;model.growthRetry=!!pending;
       if(current())redraw();
      }
     };
     void model.syncGrowth();
    }
    if(model.owned)btn('前往养成',()=>tab(1),foot,'glass-grow');
    if(progress&&model.owned){
     const next=progress.stats(Math.min(90,lv+1));
     const line=e('small',lv===90?'已满级':'下一级　生命 '+next.hp+'　攻击 '+next.attack+'　防御 '+next.defense,growthPane);
     line.className='cp-next';
    }
   }else if(owned.levels.has(c.id)&&!isolated){
    const growth=e('section',null,sidebar);sidebar.insertBefore(growth,foot);growth.hidden=true;growth.className='glass-growth'
    e('h3','角色养成',growth)
    e('p','角色等级　Lv.'+lv+' / 90',growth)
    if(progress){
     const values=progress.stats(Math.min(90,lv+1))
     for(const [k,l] of [['hp','生命值'],['mp','魔力值'],['attack','攻击力'],['defense','防御力'],['speed','速度']])
      e('div',l+'　'+base[k]+(lv<90?'　→　'+values[k]:''),growth)
     e('small',lv<90?'下一等级裸装属性预览':'已达最高等级',growth)
    }
    const grow=btn('前往养成',()=>{growth.hidden=!growth.hidden;basic.hidden=!growth.hidden;bio.hidden=!growth.hidden;grow.textContent=growth.hidden?'前往养成':'返回详情';sidebar.scrollTop=0},foot,'glass-grow')
    sidebar.resetGrowth=i=>{growth.hidden=true;grow.hidden=i!==0;grow.textContent='前往养成'}
   }
   const adjacent=navigation||filterRows(list,filter).map(x=>x.id);
   const idx=adjacent.indexOf(id);
   for(const [label,delta] of [['上一位',-1],['下一位',1]]){
    const next=idx>=0?adjacent[idx+delta]:null;
    const nav=btn(delta<0?'‹':'›',()=>go(next,adjacent),visual,'catalog-arrow '+(delta<0?'prev':'next'));nav.setAttribute('aria-label',label);nav.disabled=!next;
   }
   const buttons=[['详情','detail'],...(player?[[ '养成','rank']]:[]),['技能','skill'],['天赋','talent'],['魔装','gear'],...(player?[['羁绊','talent']]:[])].map(([label,icon],i)=>{
    const b=btn(null,()=>tab(i),toolbar);b.setAttribute('aria-label',label);e('span',label,b);return b
   });
   function tab(i){
    sidebar.resetGrowth?.(i);if(player){foot.hidden=i!==0;if(i===5)sidebar.mountBond?.()}
    panes.forEach((pane,j)=>{pane.hidden=i!==j;buttons[j].setAttribute('aria-selected',String(i===j));buttons[j].tabIndex=i===j?0:-1});bio.hidden=i!==0;sidebar.scrollTop=0;
   }
   buttons.forEach((x,i)=>{
    x.id='catalog-detail-tab-'+i;x.setAttribute('role','tab');x.setAttribute('aria-controls',panes[i].id);
    panes[i].setAttribute('role','tabpanel');panes[i].setAttribute('aria-labelledby',x.id);
    x.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const n=buttons.length,j=e.key==='Home'?0:e.key==='End'?n-1:(i+(e.key==='ArrowLeft'?-1:1)+n)%n;tab(j);buttons[j].focus()};
   });
   tab(0);
   void (async()=>{
    if(isolated&&previewPortrait){await picture(portrait,null,rev,{preview:true});return}
    for(const art of [c.assets.portrait,c.assets['battle-portrait'],c.assets.avatar]){
     if(epoch!==rev||!portrait.isConnected||await picture(portrait,art,rev))return;
    }
   })();
   return true;
  }
  function listState(title,copy,action){
   const panel=e('section',null);panel.className='catalog-state';panel.setAttribute('role','status');
   const image=e('img',null,panel);image.src=atlas+'toolbar/atlas-emblem.png';image.alt='';
   e('h2',title,panel);if(copy)e('p',copy,panel);
   if(action)btn(action,refresh,panel,'asu-action');
  }
  let pageIndex=0,selectedId='';
  function glassList(){
   const node=(parent,cls,text,tag='div')=>{const x=e(tag,text,parent);x.className=cls;return x};
   const action=(parent,cls,label,fn)=>{
    const b=btn(null,fn,parent,cls);b.setAttribute('aria-label',label);return b
   };
   const root=node(host,'rg'),left=node(root,'rg-left'),panel=node(root,'rg-panel');
   node(panel,'rg-total',owned.state==='unavailable'?'持有状态待同步':owned.state==='guest'?'游客浏览 · '+list.length:'已持有　'+list.filter(c=>owned.levels.has(c.id)).length+' / '+list.length);
   const tools=node(panel,'rg-tools'),search=node(tools,'rg-search',null,'input');
   search.type='search';search.placeholder='搜索角色';search.value=filter.query;search.setAttribute('aria-label','搜索官方角色');
   function reset(){pageIndex=0;selectedId='';paint()}
   search.oninput=()=>{filter.query=search.value;reset()};
   const fav=action(tools,'rg-fav','常用角色',()=>{favoritesOnly=!favoritesOnly;reset()});
   const toggle=action(tools,'rg-filter','筛选',()=>{popup.hidden=!popup.hidden;toggle.setAttribute('aria-expanded',String(!popup.hidden))});
   const sort=action(tools,'rg-sort','等级排序',()=>{levelDescending=!levelDescending;reset()});
   const popup=node(panel,'rg-popup');popup.hidden=true;
   closeListPopup=()=>{if(popup.hidden)return false;toggle.click();return true};
   if(owned.state==='unavailable')filter.ownership='all';
   for(const [key,title,values] of [['role','全部定位',roles],['element','全部元素',elements],['ownership','全部角色',['owned','unowned']]]){
    const sel=node(popup,'',null,'select');sel.setAttribute('aria-label',title);
    e('option',title,sel).value='';
    for(const v of values)e('option',({owned:'已持有',unowned:'未持有'})[v]||v,sel).value=v;
    sel.value=filter[key]==='all'?'':filter[key];sel.disabled=key==='ownership'&&owned.state==='unavailable';
    sel.onchange=()=>{filter[key]=sel.value||(key==='ownership'?'all':'');reset();closeListPopup()}
   }
   btn('重新同步',refresh,popup);btn('收起',closeListPopup,popup);
   const grid=node(panel,'rg-grid'),pager=node(panel,'rg-pager');
   const prev=action(pager,'rg-prev','上一页',()=>{pageIndex--;paint()});
   const position=node(pager,'rg-page');position.setAttribute('aria-live','polite');
   const next=action(pager,'rg-next','下一页',()=>{pageIndex++;paint()});
   function paint(){
    stopArt();const rev=epoch;
    grid.replaceChildren();left.replaceChildren();
    fav.setAttribute('aria-pressed',String(favoritesOnly));sort.setAttribute('aria-pressed',String(!levelDescending));
    sort.setAttribute('aria-label',levelDescending?'等级降序':'等级升序');
    toggle.classList.toggle('filtered',!!filter.role||!!filter.element||filter.ownership!=='all');
    const level=c=>owned.levels.get(c.id)||0;
    const rows=filterRows(list,filter).filter(c=>(!favoritesOnly||favorites.has(c.id))&&(filter.ownership==='all'||!!level(c)===(filter.ownership==='owned')))
     .sort((a,b)=>Number(!!level(b))-Number(!!level(a))||(level(b)-level(a))*(levelDescending?1:-1));
    const pages=Math.ceil(rows.length/8);
    pageIndex=Math.max(0,Math.min(pages-1,pageIndex));
    prev.disabled=!pageIndex;next.disabled=pageIndex+1>=pages;
    position.textContent=(pages?pageIndex+1:0)+' / '+pages;
    if(!pages){
     btn('没有符合条件的角色 · 清除筛选',()=>{filter.query=filter.role=filter.element=search.value='';filter.ownership='all';favoritesOnly=false;show()},grid,'rg-empty');return
    }
    const visible=rows.slice(pageIndex*8,pageIndex*8+8);
    const ids=rows.map(c=>c.id);
    function select(c){
     selectedId=c.id;closeListPopup();
     for(const card of grid.querySelectorAll('.rg-card'))card.setAttribute('aria-pressed',String(card.dataset.id===c.id));
     for(const old of left.querySelectorAll('img[src^="blob:"]'))if(urls.delete(old.src))URL.revokeObjectURL(old.src);
     left.replaceChildren();
     const hero=node(left,'rg-hero');
     if(c.assets.portrait)void picture(hero,c.assets.portrait,rev).then(ok=>{
      if(!ok&&hero.isConnected)node(hero,'rg-pending','立绘暂不可用')
     });
     const plate=node(left,'rg-plate');node(plate,'rg-name',c.name);rating(c.rarity,plate);
     node(plate,'rg-meta',[c.race,c.role].filter(Boolean).join('　/　'));
     action(left,'rg-details','查看详情',()=>go(c.id,ids)).textContent='查看详情';
    }
    for(const c of visible){
     const tile=node(grid,'rg-tile');
     const card=action(tile,'rg-card',c.name+'，'+flag(c.id),()=>selectedId===c.id?go(c.id,ids):select(c));card.dataset.id=c.id;
     const cover=node(card,'rg-cover');
     if(c.assets.avatar)void picture(cover,c.assets.avatar,rev);
     if(!level(c))node(card,owned.state==='unavailable'?'rg-pending':'rg-lock',owned.state==='unavailable'?'待同步':null);
     else node(card,'rg-level','Lv.'+level(c));
     const el=node(card,'rg-element',null,'img');el.src=elementIcon(c.element);el.alt=c.element;
     node(card,'rg-caption',c.name);rating(c.rarity,card);
     const pin=action(tile,'rg-pin','常用',()=>{
      if(favorites.has(c.id))favorites.delete(c.id);else favorites.add(c.id);
      if(favoritesOnly)paint();else mark()
     });
     function mark(){const pinned=favorites.has(c.id);pin.setAttribute('aria-pressed',String(pinned));pin.setAttribute('aria-label',(pinned?'取消常用：':'设为常用：')+c.name)}
     mark()
    }
    select(visible.find(c=>c.id===rememberId)||visible.find(c=>c.id===selectedId)||visible[0]);rememberId=null
   }
   paint()
  }
  function show(){
   openId=null;clear();route(null);onScreen('list');
   if(!list.length){listState('暂无已发布角色。','官方角色发布后会显示在图鉴；你的本地档案仍可使用。','重新同步');return}
   if(topControls&&!isolated)return glassList();
   const toolbar=e('div',null,topControls||host);toolbar.className='catalog-tools';
   const brand=e('div',null,toolbar);brand.className='atlas-brand';
   const book=e('img',null,brand);book.src=atlas+'toolbar/atlas-emblem.png';book.alt='';
   e('span','角色图鉴',brand);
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
     if(pane==='search'&&activeFly==='search'){activeFly='';fly.hidden=true;b.setAttribute('aria-expanded','false');return;}
     activeFly=activeFly===pane?'':pane;
     fly.hidden=!activeFly;fly.dataset.mode=activeFly;
     filterToggle.setAttribute('aria-expanded',String(activeFly==='filters'));
     searchToggle.setAttribute('aria-expanded',String(activeFly==='search'));
     if(activeFly==='search')search.focus();
     else if(activeFly)tabs.querySelector('button[aria-pressed=true]')?.focus();
    },controls,'catalog-icon-button');
    b.setAttribute('aria-label',label);b.setAttribute('aria-expanded','false');
    const i=e('img',null,b);i.src=atlas+'toolbar/'+art;i.alt='';e('span',pane==='search'?'搜索':'筛选',b);return b;
   }
   closeListPopup=()=>{
    if(!activeFly)return false;
    const origin=activeFly==='search'?searchToggle:filterToggle;
    origin.click();origin.focus({preventScroll:true});return true;
   };
   const searchToggle=shortcut('打开搜索','search.png','search');
   const filterToggle=shortcut('打开元素筛选','filter.png','filters');
   const search=e('input',null,fly);search.type='search';search.placeholder='搜索姓名、编号、种族';search.setAttribute('aria-label','搜索官方角色');search.value=filter.query;
   const filters=e('div',null,fly);filters.className='catalog-filter-options';
   const select=e('select',null,filters);select.setAttribute('aria-label','元素筛选');
   e('option','全部元素',select).value='';
   for(const v of elements)e('option',v,select).value=v;
   select.value=filter.element;select.onchange=()=>{filter.element=select.value;limit=12;paint()};
   btn('重新同步',refresh,filters);
   const favoriteToggle=btn(null,()=>{
    favoritesOnly=!favoritesOnly;limit=12;favoriteToggle.setAttribute('aria-pressed',String(favoritesOnly));paint();
   },controls,'catalog-icon-button atlas-favorites');
   favoriteToggle.setAttribute('aria-pressed',String(favoritesOnly));
   favoriteToggle.setAttribute('aria-label','常用角色');
   const fav=e('img',null,favoriteToggle);fav.src=atlas+'toolbar/favorite.png';fav.alt='';e('span','常用',favoriteToggle);
   const sort=btn(null,()=>{
    levelDescending=!levelDescending;sort.dataset.order=levelDescending?'desc':'asc';sort.setAttribute('aria-label',levelDescending?'等级降序':'等级升序');paint();
   },controls,'catalog-sort');
   sort.dataset.order=levelDescending?'desc':'asc';sort.setAttribute('aria-label',levelDescending?'等级降序':'等级升序');
   e('span','等级',sort);const arrow=e('img',null,sort);arrow.src=atlas+'toolbar/sort-down.png';arrow.alt='';
   const count=e('p');count.setAttribute('aria-live','polite');count.className='catalog-count atlas-sr-only';
   const listing=e('div');listing.className='catalog-listing';
   const groups=e('div',null,listing);groups.className='catalog-groups';
   const more=btn('显示更多',()=>{limit+=12;paint()},listing,'catalog-more');
   function paint(){
    stopArt();const rev=epoch;
    const matched=filterRows(list,filter).filter(c=>!favoritesOnly||favorites.has(c.id)),have=matched.filter(c=>owned.levels.has(c.id)).sort((a,b)=>(owned.levels.get(a.id)-owned.levels.get(b.id))*(levelDescending?-1:1)),rest=matched.filter(c=>!owned.levels.has(c.id)),all=filter.ownership==='owned'?have:filter.ownership==='unowned'?rest:have.concat(rest);
    const shown=all.slice(0,limit),shownIds=new Set(shown.map(c=>c.id)),navIds=all.map(c=>c.id);
    groups.replaceChildren();more.hidden=shown.length===all.length;
    count.textContent='已显示 '+shown.length+' / '+all.length+' 位角色'+(owned.state==='guest'?' · 游客浏览':owned.state==='unavailable'?' · 持有状态未同步':'');
    if(!all.length){
     const empty=e('section',null,groups);empty.className='catalog-state catalog-filter-state';empty.setAttribute('role','status');
     e('h2','没有符合条件的角色。',empty);
     btn('清除筛选',()=>{filter.query=filter.element=filter.role='';filter.ownership='all';favoritesOnly=false;show();topControls?.querySelector('input[type=search]')?.focus()},empty,'asu-action');
    }
    async function loadCardArt(box,c){
     if(!c)return;
     // Use the published thumbnail where available. Keep the full-size
     // portrait for detail, falling back to it only when the thumbnail fails.
     for(const asset of [c.assets.avatar,c.assets.portrait,c.assets['battle-portrait']]){
      if(epoch!==rev||!box.isConnected)return;
      if(asset?.bytes<=4*1024*1024&&await picture(box,asset,rev))return;
     }
     if(epoch===rev&&box.isConnected)e('span','立绘暂不可用',box).className='atlas-art-empty';
    }
    if(win.IntersectionObserver)observer=new win.IntersectionObserver(entries=>{
     for(const x of entries)if(x.isIntersecting){
      observer?.unobserve(x.target);
      void loadCardArt(x.target,shown.find(c=>c.id===x.target.dataset.characterId));
     }
    },{root:host,rootMargin:'100px'});
    for(const [label,source,unowned] of [['已持有',have,false],[owned.state==='unavailable'?'持有状态未同步':'未持有',rest,true]]){
     if(!source.some(c=>shownIds.has(c.id)))continue;
     const group=e('section',null,groups);group.className='catalog-group';
     e('h2',label+' '+String(source.length).padStart(2,'0'),group).className='atlas-sr-only';
     const cards=e('div',null,group);cards.className='cards';
     for(const c of source.filter(c=>shownIds.has(c.id))){
      const tile=e('div',null,cards);tile.className='atlas-tile';
      const card=btn(null,()=>go(c.id,navIds),tile,'card'+(unowned?' card-dim':''));
      card.classList.toggle('catalog-featured-card',c.id===rememberId);card.dataset.characterId=c.id;
      card.setAttribute('aria-label',[c.name,flag(c.id),c.rarity?c.rarity+'星':''].filter(Boolean).join('，'));
      const cover=e('div',null,card);cover.className='card-portrait';cover.dataset.characterId=c.id;
      const badge=e('span',null,cover);badge.className='portrait-element';badge.title=c.element+'元素';
      const element=e('img',null,badge);element.src=elementIcon(c.element);element.alt=c.element+'元素';
      if(unowned)e('span',flag(c.id),cover).className='atlas-unowned';
      const foot=e('div',null,cover);foot.className='atlas-card-footer';
      rating(c.rarity,foot);
      if(!unowned)e('span','Lv. '+owned.levels.get(c.id),foot).className='atlas-level';
      e('strong',c.name,card);
      const pin=btn(null,()=>{
       if(favorites.has(c.id))favorites.delete(c.id);else favorites.add(c.id);
       if(favoritesOnly){paint();favoriteToggle.focus()}else markPin()
      },tile,'atlas-pin');
      const pinImage=e('img',null,pin);pinImage.src=atlas+'toolbar/pin.png';pinImage.alt='';
      function markPin(){
       const pinned=favorites.has(c.id);pin.setAttribute('aria-pressed',String(pinned));
       pin.setAttribute('aria-label',(pinned?'取消常用：':'设为常用：')+c.name)
      }
      markPin();
      if(observer)observer.observe(cover);
      else void loadCardArt(cover,c);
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
   }catch(err){if(epoch===rev){list=[];owned=ownership();host.replaceChildren();listState(err?.status===404?'当前服务器尚未开放全服图鉴。':'暂时无法同步角色图鉴。','请检查网络后重试。','重试')}}
  }
  function back(){if(!openId)return closeListPopup?.()??false;show();return true}
  void refresh();
  return {refresh,back,destroy:clear};
 }
 function matchesSlaytiaArchive(c){
  if(!c)return false;
  const profile=c.characterType==='companion'?c.companionProfile472||{}:c;
  if([c.id,c.character_id,profile.id,profile.character_id].includes(SlaytiaR1.id))return true;
  const clean=value=>String(value??'').normalize('NFKC').replace(/[\s\u200b-\u200d\ufeff]/g,'');
  const identity=clean(profile.name||c.name);
  const element=clean(profile.element||c.element||c.attribute).replace(/(?:元素|属性)$/,'');
  if(identity!=='斯蕾缇娅'||element!=='空数')return false;
  const key=value=>clean(value).replace(/[·・•‧∙⋅.。:：]/g,'');
  const saved=profile.skills??c.skills;
  return [['空置换','空传送','空魔枪','空天击'],SlaytiaR1.skills.map(k=>k.name)]
   .some(names=>names.every((name,i)=>key(saved?.[i]?.name??saved?.[i])===key(name)));
 }
 return Object.freeze({matchesSlaytiaArchive,validateSlaytiaRelease:c=>!!slaytiaRelease(c),slaytiaR2Skills:SlaytiaR2.skills,slaytiaR2Art,slaytiaStats:SlaytiaR1.stats,slaytiaTalents:Object.freeze(SlaytiaR1.talents.map(t=>Object.freeze({...t}))),slaytiaSkills:Object.freeze(SlaytiaR1.skills.map(skill=>Object.freeze({...skill}))),readRows,filterRows,assetLocation,assetLocations,verifiedPortrait,ownership,mount});
});

