/* Astral World local attachments. Binary data is never placed in localStorage or sent over the network. */
(function(){
'use strict';
const DB='astral_world_attachments_v1',STORE='images',MAX_BYTES=12*1024*1024,MAX_EDGE=8192,MAX_PIXELS=32*1024*1024;
function validRow(row){return !!row&&row.blob instanceof Blob&&row.blob.size>0&&row.blob.size<=MAX_BYTES&&['image/png','image/jpeg','image/webp'].includes(row.mime)&&row.blob.type===row.mime&&Number.isInteger(row.w)&&Number.isInteger(row.h)&&row.w>0&&row.h>0&&Math.max(row.w,row.h)<=MAX_EDGE&&row.w*row.h<=MAX_PIXELS}
function mimeFromBytes(a){
 const same=(offset,values)=>values.every((v,i)=>a[offset+i]===v);
 if(same(0,[137,80,78,71,13,10,26,10]))return 'image/png';
 if(same(0,[255,216,255]))return 'image/jpeg';
 if(same(0,[82,73,70,70])&&same(8,[87,69,66,80]))return 'image/webp';
 return '';
}
let dbPromise=null;
function db(){
 if(dbPromise)return dbPromise;
 dbPromise=new Promise((resolve,reject)=>{
  if(!window.indexedDB){reject(Error('当前设备不支持独立图片存储'));return}
  const req=window.indexedDB.open(DB,1);
  req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE,{keyPath:'id'})};
  req.onsuccess=()=>{const value=req.result;value.onversionchange=()=>{value.close();dbPromise=null};resolve(value)};
  req.onerror=()=>reject(req.error||Error('图片数据库无法打开'));
 }).catch(e=>{dbPromise=null;throw e});return dbPromise
}
async function get(id){const base=await db();return new Promise((resolve,reject)=>{const tx=base.transaction(STORE,'readonly'),q=tx.objectStore(STORE).get(id);let value; q.onsuccess=()=>{value=q.result};tx.oncomplete=()=>resolve(value);tx.onabort=()=>reject(tx.error||Error('图片读取失败'));tx.onerror=()=>{} })}
// Commit every referenced binary before writing the record. A failed record save may leave a
// recoverable orphan, but must never leave a record referring to an uncommitted binary.
async function persist(ids,pending){
 if(!ids.length)return;const base=await db();return new Promise((resolve,reject)=>{
  const tx=base.transaction(STORE,'readwrite'),store=tx.objectStore(STORE);let reason=null;
  tx.oncomplete=()=>resolve();tx.onabort=()=>reject(reason||tx.error||Error('图片保存失败，正文未写入'));tx.onerror=()=>{};
  for(const id of ids){const q=store.get(id);q.onsuccess=()=>{try{if(q.result){if(!validRow(q.result))throw Error('图片附件损坏：'+id);return}const row=pending.get(id);if(!validRow(row))throw Error('图片附件缺失或损坏，已保护原记录');store.add(row)}catch(e){reason=e;tx.abort()}}}
 })
}
async function inspect(file){
 if(!file||file.size<=0||file.size>MAX_BYTES)throw Error('请选择不超过 12 MiB 的图片');
 const mime=mimeFromBytes(new Uint8Array(await file.slice(0,12).arrayBuffer()));if(!mime)throw Error('仅支持 PNG、JPEG、WebP 图片');
 const blob=file.type===mime?file:new Blob([file],{type:mime});const url=URL.createObjectURL(blob);
 try{const dim=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve([img.naturalWidth,img.naturalHeight]);img.onerror=()=>reject(Error('图片无法解码'));img.src=url});
  const [w,h]=dim;if(!w||!h||Math.max(w,h)>MAX_EDGE||w*h>MAX_PIXELS)throw Error('图片尺寸超过 8192 像素或 33554432 像素限制');
  return {blob,w,h,mime}
 }finally{URL.revokeObjectURL(url)}
}
function session(){
 const pending=new Map(),urls=new Map(),loads=new Map();let disposed=false;
 async function stage(file){const data=await inspect(file);if(disposed)throw Error('编辑器已关闭');const id=crypto.randomUUID();pending.set(id,{id,...data});return {t:'image',id,width:75,alt:String(file.name||'插图').slice(0,120)}}
 function urlFor(id){if(disposed)return Promise.resolve(null);if(urls.has(id))return Promise.resolve(urls.get(id));if(loads.has(id))return loads.get(id);
  const task=Promise.resolve().then(()=>pending.get(id)||get(id)).then(row=>{if(disposed)return null;if(!validRow(row))throw Error('图片附件缺失或损坏');const url=URL.createObjectURL(row.blob);urls.set(id,url);return url}).finally(()=>loads.delete(id));loads.set(id,task);return task
 }
 return Object.freeze({stage,urlFor,persist:ids=>persist(ids,pending),destroy(){disposed=true;for(const url of urls.values())URL.revokeObjectURL(url);urls.clear();loads.clear();pending.clear()}})
}
window.AstralWorldImages=Object.freeze({session,mimeFromBytes,validRow,MAX_BYTES,MAX_EDGE,MAX_PIXELS});
})();
