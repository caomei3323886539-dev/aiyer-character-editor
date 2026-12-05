/* Independent world records; never writes the character archive key. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AstralWorldStore=api})(typeof window==='object'?window:globalThis,function(){
'use strict';
const KEY='astral_world_records_v1',SCHEMA=1;
const categories=Object.freeze(['星界记录','地理记录','种族记录','历史记录','组织记录','事象记录','物品记录','其他记录']);
const limits={number:40,title:120,summary:1200,body:100000,tags:300};
function clean(value,key){if(typeof value!=='string'||value.length>limits[key])throw Error('字段格式或长度无效：'+key);return value.trim()}
function validateRecord(r){
 if(!r||typeof r!=='object'||typeof r.id!=='string'||!r.id||r.id.length>100||!categories.includes(r.category))throw Error('记录结构无效');
 const out={id:r.id,category:r.category};for(const k of Object.keys(limits))out[k]=clean(r[k],k);
 if(!out.title)throw Error('请输入记录名称');
 for(const k of ['createdAt','updatedAt']){if(!Number.isSafeInteger(r[k])||r[k]<0)throw Error('记录时间无效');out[k]=r[k]}
 return out
}
function decode(raw){if(raw===null)return {schema:SCHEMA,revision:0,records:[]};let x;try{x=JSON.parse(raw)}catch{throw Error('世界记录数据无法解析，已禁止写入以保护原始数据')}
 if(!x||x.schema!==SCHEMA||!Number.isSafeInteger(x.revision)||x.revision<0||!Array.isArray(x.records))throw Error('世界记录版本或结构不兼容');
 const records=x.records.map(validateRecord);if(new Set(records.map(r=>r.id)).size!==records.length)throw Error('世界记录编号冲突');return {schema:SCHEMA,revision:x.revision,records}
}
function open(storage){return decode(storage.getItem(KEY))}
function commit(storage,expected,records){const current=open(storage);if(current.revision!==expected)throw Error('记录已在其他页面更新，请重新进入世界记录');if(current.revision>=Number.MAX_SAFE_INTEGER)throw Error('记录版本达到上限');const next=decode(JSON.stringify({schema:SCHEMA,revision:current.revision+1,records}));storage.setItem(KEY,JSON.stringify(next));return next}
function save(storage,expected,record){const current=open(storage);if(current.revision!==expected)throw Error('记录已在其他页面更新，请重新进入世界记录');const next=validateRecord(record),old=current.records.find(r=>r.id===next.id);if(old)next.createdAt=old.createdAt;const rows=old?current.records.map(r=>r.id===next.id?next:r):[...current.records,next];return commit(storage,expected,rows)}
function remove(storage,expected,id){const current=open(storage);if(!current.records.some(r=>r.id===id))throw Error('记录不存在');return commit(storage,expected,current.records.filter(r=>r.id!==id))}
function search(records,category,q){const needle=String(q||'').trim().toLocaleLowerCase();return records.filter(r=>(!category||r.category===category)&&(!needle||[r.number,r.title,r.summary,r.body,r.tags].some(s=>s.toLocaleLowerCase().includes(needle)))).sort((a,b)=>b.updatedAt-a.updatedAt||a.id.localeCompare(b.id))}
return Object.freeze({KEY,SCHEMA,categories,limits:Object.freeze(limits),open,save,remove,search,decode});
});
