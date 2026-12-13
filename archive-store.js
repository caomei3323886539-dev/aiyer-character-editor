/* Read-only Alpha 1 adapter. No independent archive writes. */
window.AstralArchiveStore=Object.freeze({read(){try{const bridge=window.parent!==window?window.parent.aiyerProfileBridge:null;if(bridge)return {list:bridge.getAll(),active:bridge.getCurrent()?.id};const data=JSON.parse(localStorage.getItem('aiyer_character_editor_v2')||'null');return {list:Array.isArray(data?.list)?data.list.map(c=>window.AstralPortraitVault.cached(c)):[],active:data?.active}}catch{return {list:[],active:null}}}});
/* Keep image bytes outside the synchronous archive. Only replace the archive
   after the image transaction has committed. Legacy inline portraits still load. */
window.AstralPortraitVault=(()=>{
 const prefix='astral-idb:v1:', cache=new Map();
 const slots=c=>[c,c?.companionProfile472].filter(x=>x&&typeof x==='object');
 const refs=c=>slots(c).filter(x=>typeof x.portrait==='string'&&x.portrait.startsWith(prefix));
 function transact(mode,run){
  return new Promise((resolve,reject)=>{
   const req=indexedDB.open('astral-editor-art-v1',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('images');
   req.onerror=()=>reject(req.error);
   req.onblocked=()=>reject(Error('立绘库被占用，请关闭其他编辑窗口'));
   req.onsuccess=()=>{
    const db=req.result;
    try{
     const tx=db.transaction('images',mode);
     tx.onabort=()=>reject(tx.error||Error('立绘读写中断'));
     tx.oncomplete=()=>resolve();
     run(tx.objectStore('images'));
    }catch(e){reject(e)}finally{db.close()}
   };
  });
 }
 function cached(c){
  for(const x of refs(c))if(cache.has(x.portrait))x.portrait=cache.get(x.portrait);
  return c;
 }
 async function restore(c){
  const missing=refs(c).map(x=>x.portrait).filter(k=>!cache.has(k));
  if(missing.length){
   const reads=[];
   await transact('readonly',s=>missing.forEach(k=>reads.push([k,s.get(k)])));
   for(const [k,r] of reads){
    if(typeof r.result!=='string')throw Error('找不到本机立绘，请保留原档案并检查备份');
    cache.set(k,r.result);
   }
  }
  return cached(c);
 }
 async function stage(list){
  const pending=new Map();
  for(const c of list)for(const x of slots(c)){
   const v=x.portrait;
   if(typeof v!=='string'||!/^data:image\/(png|jpeg|gif|webp);base64,/i.test(v))continue;
   const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v));
   const key=prefix+Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
   pending.set(key,v);x.portrait=key;
  }
  if(pending.size)await transact('readwrite',s=>pending.forEach((v,k)=>s.put(v,k)));
  return ()=>pending.forEach((v,k)=>cache.set(k,v));
 }
 function warm(){
  try{
   const d=JSON.parse(localStorage.getItem('aiyer_character_editor_v2')||'null');
   const records=d?.list?.filter(c=>refs(c).length)||[];
   if(records.length)Promise.allSettled(records.map(restore)).then(()=>{window.invalidateWorkspace?.();window.refreshBoard?.()});
  }catch{}
 }
 warm();
 return Object.freeze({restore,stage,cached,has:c=>refs(c).length>0});
})();
