/* Independent world records; never writes the character archive key. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AstralWorldStore=api})(typeof window==='object'?window:globalThis,function(){
'use strict';
const KEY='astral_world_records_v1',SCHEMA=1;
const categories=Object.freeze(['星界记录','地理记录','种族记录','历史记录','组织记录','事象记录','物品记录','其他记录']);
const limits={number:40,title:120,summary:1200,body:100000,tags:300};
function clean(value,key){if(typeof value!=='string'||value.length>limits[key])throw Error('字段格式或长度无效：'+key);return value.trim()}
const richTags=new Set(['b','i','u','s','p','div','br','ul','ol','li','span','h1','h2','h3','blockquote','a','table','thead','tbody','tr','td','th']);
const richBlocks=new Set(['p','div','ul','ol','li','h1','h2','h3','blockquote','table','thead','tbody','tr','td','th']);
function safeLink(value){if(typeof value!=='string'||value.length>2048||!/^https?:\/\//i.test(value)||/[\u0000-\u0020\u007f\\]/.test(value))return '';try{const u=new URL(value);return u.hostname&&!u.username&&!u.password&&['http:','https:'].includes(u.protocol)?u.href:''}catch{return ''}}
const fontSizes=Object.freeze([12,14,16,18,24,32,48]);
const colors=Object.freeze(['#173e70','#172033','#3279bd','#168176','#7854b0','#b36b20','#b33849','#64748b']);
const alignments=Object.freeze(['left','center','right','justify']);
const imageWidths=Object.freeze([25,50,75,100]),imageLimit=64;
const imageId=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function imageRefs(nodes){const ids=new Set();function visit(n){if(n.t==='image')ids.add(n.id);else if(Array.isArray(n.c))n.c.forEach(visit)};(nodes||[]).forEach(visit);return [...ids]}
function richStyle(style,t){
 if(!style||typeof style!=='object'||Array.isArray(style)||Object.keys(style).some(k=>!['size','color','align'].includes(k)))throw Error('正文排版属性无效');
 const out={};
 if(Object.prototype.hasOwnProperty.call(style,'size')){if(!fontSizes.includes(style.size))throw Error('不支持的字号');out.size=style.size}
 if(Object.prototype.hasOwnProperty.call(style,'color')){if(!colors.includes(style.color))throw Error('不支持的文字颜色');out.color=style.color}
 if(Object.prototype.hasOwnProperty.call(style,'align')){if(!richBlocks.has(t)||!alignments.includes(style.align))throw Error('不支持的段落对齐');out.align=style.align}
 return out
}
function validateRich(value){
 if(!Array.isArray(value))throw Error('富文本结构无效');
 let count=0,chars=0,images=0;
 function walk(nodes,depth,parent=''){
  if(depth>40||!Array.isArray(nodes))throw Error('富文本层级无效');
  return nodes.map(n=>{
   if(++count>20000||!n||typeof n!=='object'||Array.isArray(n))throw Error('富文本节点无效或过多');
   if(['table','thead','tbody','tr'].includes(parent)&&!({table:['thead','tbody','tr'],thead:['tr'],tbody:['tr'],tr:['td','th']}[parent].includes(n.t)))throw Error('表格结构无效');
   if(['thead','tbody','tr','td','th'].includes(n.t)&&!({thead:['table'],tbody:['table'],tr:['table','thead','tbody'],td:['tr'],th:['tr']}[n.t].includes(parent)))throw Error('表格节点位置无效');
   if(n.t==='text'){if(typeof n.v!=='string'||Object.keys(n).some(k=>!['t','v'].includes(k)))throw Error('富文本字符无效');chars+=n.v.length;if(chars>limits.body)throw Error('正文超过长度上限');return {t:'text',v:n.v}}
   if(n.t==='image'){if(++images>imageLimit||typeof n.id!=='string'||!imageId.test(n.id)||!imageWidths.includes(n.width)||typeof n.alt!=='string'||n.alt.length>120||Object.keys(n).some(k=>!['t','id','width','alt'].includes(k)))throw Error('图片引用或数量无效');return {t:'image',id:n.id,width:n.width,alt:n.alt}}
   if(!richTags.has(n.t)||Object.keys(n).some(k=>!['t','c','a',...(n.t==='a'?['href']:[])].includes(k)))throw Error('不支持的富文本格式');
   if(n.t==='br'){if(n.a!==undefined||(n.c!==undefined&&(!Array.isArray(n.c)||n.c.length)))throw Error('换行节点无效');return {t:'br',c:[]}}
   const result={t:n.t,c:walk(n.c,depth+1,n.t)};if(n.t==='a'){const href=safeLink(n.href);if(!href)throw Error('仅支持有效的 HTTP/HTTPS 链接');result.href=href}if(Object.prototype.hasOwnProperty.call(n,'a')){const a=richStyle(n.a,n.t);if(Object.keys(a).length)result.a=a}return result
  })
 }
 const clean=walk(value,0);if(JSON.stringify(clean).length>1200000)throw Error('富文本数据过大');if(plainRich(clean).length>limits.body)throw Error('正文超过长度上限');return clean
}
function plainRich(nodes){
 let out='';
 function line(){if(out&&!out.endsWith('\n'))out+='\n'}
 function visit(n){if(n.t==='text'){out+=n.v;return}if(n.t==='br'){out+='\n';return}if(n.t==='image'){out+='[图片'+(n.alt?'：'+n.alt:'')+']';return}const block=richBlocks.has(n.t);if(block)line();for(const child of n.c)visit(child);if(block)line()}
 for(const n of nodes)visit(n);return out.trim()
}
// Bounded snapshot history stores structured nodes only, never image binary data.
function createHistory(initial,{maxEntries=30,maxChars=4000000}={}){
 const encode=nodes=>JSON.stringify(validateRich(nodes));
 let entries=[encode(initial)],cursor=0,total=entries[0].length;
 function push(nodes){
  const raw=encode(nodes);if(raw===entries[cursor])return false;
  for(const x of entries.splice(cursor+1))total-=x.length;
  entries.push(raw);total+=raw.length;cursor=entries.length-1;
  while(entries.length>1&&(entries.length>maxEntries||total>maxChars)){total-=entries.shift().length;cursor--}
  return true
 }
 function current(){return JSON.parse(entries[cursor])}
 return Object.freeze({push,current,undo(){if(cursor===0)return null;cursor--;return current()},redo(){if(cursor===entries.length-1)return null;cursor++;return current()},canUndo:()=>cursor>0,canRedo:()=>cursor<entries.length-1})
}
function validateRecord(r){
 if(!r||typeof r!=='object'||typeof r.id!=='string'||!r.id||r.id.length>100||!categories.includes(r.category))throw Error('记录结构无效');
 const out={id:r.id,category:r.category};for(const k of Object.keys(limits))out[k]=clean(r[k],k);
 if(!out.title)throw Error('请输入记录名称');
 if(Object.prototype.hasOwnProperty.call(r,'bodyRich')){out.bodyRich=validateRich(r.bodyRich);if(plainRich(out.bodyRich)!==out.body)throw Error('富文本与正文索引不一致')}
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
return Object.freeze({KEY,SCHEMA,categories,limits:Object.freeze(limits),open,save,remove,search,decode,validateRich,plainRich,fontSizes,colors,alignments,imageWidths,imageLimit,imageRefs,safeLink,createHistory,validateRecord});
});
