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
   return {id:r.character_id,name:text(r.display_name,100),revision:r.revision,element:r.element,role:r.role,race:text(r.profile?.race,60),description:text(r.profile?.description,4000),skills,assets};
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
 function mount(host,{load,loadArt=verifiedPortrait,isolated=false,previewPortrait=null,subtitles={}}){
  const doc=host.ownerDocument;
  let epoch=0,objectUrl=null;
  const filter={query:'',element:'',role:''};
  const pageSize=12;
  let limit=pageSize;
  function e(tag,label,parent=host){
   const el=doc.createElement(tag);if(label!=null)el.textContent=label;parent.append(el);return el;
  }
  function btn(label,action,parent){const b=e('button',label,parent);b.type='button';b.onclick=action;return b}
  function clear(){epoch++;if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=null;host.replaceChildren()}
  async function detail(c,rows){
   clear();const rev=epoch;
   btn('返回图鉴',()=>show(rows));
   const section=e('section');section.className='character';
   const visual=e('div',null,section);visual.className='visual';
   const desc=e('div',null,section);
   e('h2',c.name,desc);e('p',[c.race,c.element,c.role].filter(Boolean).join(' ・ '),desc);
   if(c.description)e('p',c.description,desc);
   if(c.skills.length){e('h3',isolated?'技能资料 · 原档展示':'技能资料',desc);
    const list=e('dl',null,desc);for(const s of c.skills){e('dt',s.slot,list);e('dd',s.name,list)}
   }
   e('p',isolated?(subtitles.trial||'隔离展示，不授予持有资格。'):'图鉴可查看，不代表已持有。',desc).className='notice';
   const msg=e('p','正在读取立绘…',visual);
   const showImage=url=>{if(epoch!==rev)return;const img=e('img',null,visual);img.alt=c.name+'立绘';img.src=url;img.onerror=()=>{img.remove();msg.hidden=false;msg.textContent='立绘暂不可用。'};msg.hidden=true};
   try{
    if(isolated&&previewPortrait){showImage(previewPortrait);return}
    const blob=await loadArt(c.assets.portrait);
    if(epoch!==rev)return;if(!blob){msg.textContent='暂无立绘。';return}
    objectUrl=URL.createObjectURL(blob);showImage(objectUrl);
   }catch{if(epoch===rev)msg.textContent='立绘暂不可用。'}
  }
  function show(rows){
   clear();
   if(!rows.length){e('p','暂无已发布角色。');btn('重新同步',refresh);return}
   const toolbar=e('div');toolbar.className='catalog-tools';
   const search=e('input',null,toolbar);search.type='search';search.placeholder='按角色名、编号或种族搜索';search.setAttribute('aria-label','搜索官方角色');search.value=filter.query;
   function selector(key,label,values){
    const select=e('select',null,toolbar);select.setAttribute('aria-label',label);
    e('option',label,select).value='';
    for(const v of values)e('option',v,select).value=v;
    select.value=filter[key];select.onchange=()=>{filter[key]=select.value;limit=pageSize;paint()};
   }
   selector('element','全部元素',elements);selector('role','全部定位',roles);
   btn('重新同步',refresh,toolbar);
   const count=e('p');count.setAttribute('aria-live','polite');count.className='catalog-count';
   const grid=e('div');grid.className='cards';
   const more=btn('显示更多',()=>{limit+=pageSize;paint()});
   function paint(){
    const matches=filterRows(rows,filter);const shown=matches.slice(0,limit);
    count.textContent='已显示 '+shown.length+' / '+matches.length+' 位角色';
    grid.replaceChildren();more.hidden=shown.length===matches.length;
    if(!shown.length)e('p','没有符合条件的角色。',grid);
    for(const c of shown){
     const card=btn(null,()=>void detail(c,rows),grid);card.className='card';
     e('span',c.element,card).className='element';e('strong',c.name,card);e('small',[c.race,c.role].filter(Boolean).join(' ・ '),card);
    }
   }
   search.oninput=()=>{filter.query=search.value;limit=pageSize;paint()};paint();
  }
  async function refresh(){
   clear();const rev=epoch;
   const status=e('p','正在同步角色图鉴…');status.setAttribute('role','status');
   try{const rows=readRows(await load());if(epoch===rev)show(rows)}
   catch(e){if(epoch===rev){status.textContent=e?.status===404?'当前服务器尚未开放全服图鉴。':'暂时无法同步角色图鉴。私人档案不受影响。';btn('重试',refresh)}}
  }
  void refresh();
  return {refresh,destroy:clear};
 }
 return Object.freeze({readRows,filterRows,assetLocation,verifiedPortrait,mount});
});
