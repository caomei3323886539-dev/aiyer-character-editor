/* V5.2.1–2: safe structured world rich text; no user HTML is ever assigned to innerHTML. */
(function(){
'use strict';
const S=window.AstralWorldStore;
const tags={B:'b',STRONG:'b',I:'i',EM:'i',U:'u',S:'s',STRIKE:'s',DEL:'s',P:'p',DIV:'div',BR:'br',UL:'ul',OL:'ol',LI:'li',SPAN:'span',FONT:'span',H1:'h1',H2:'h2',H3:'h3'};
const blocked=new Set(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','SVG','MATH','IMG','VIDEO','AUDIO','INPUT','BUTTON','FORM','LINK','META','TEMPLATE']);
const blocks=new Set(['p','div','ul','ol','li','h1','h2','h3']);
function normalizedColor(value){
 const text=String(value||'').trim().toLowerCase();if(S.colors.includes(text))return text;
 const match=text.match(/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/);
 if(!match||match.slice(1).some(v=>Number(v)>255))return '';
 const hex='#'+match.slice(1).map(v=>Number(v).toString(16).padStart(2,'0')).join('');return S.colors.includes(hex)?hex:''
}
function nodeStyle(node,t){
 const a={},style=node.style||{};
 const legacy=node.tagName==='FONT'?node.getAttribute('size'):null;
 if(legacy&&/^[1-7]$/.test(legacy))a.size=S.fontSizes[Number(legacy)-1];
 const px=String(style.fontSize||'').match(/^(\d+)px$/);
 const keywords=['x-small','small','medium','large','x-large','xx-large','xxx-large'];
 const keyword=keywords.indexOf(style.fontSize);
 if(px&&S.fontSizes.includes(Number(px[1])))a.size=Number(px[1]);else if(keyword>=0)a.size=S.fontSizes[keyword];
 const color=normalizedColor(style.color||node.getAttribute('color'));if(color)a.color=color;
 const align=String(style.textAlign||node.getAttribute('align')||'').toLowerCase();if(blocks.has(t)&&S.alignments.includes(align))a.align=align;
 return a
}
function readNodes(root){
 let seen=0;
 function walk(parent,depth){
  if(depth>40)throw Error('正文格式层级过深，请简化格式');
  const result=[];
  for(const node of parent.childNodes){
   if(++seen>20000)throw Error('正文格式节点过多');
   if(node.nodeType===3){if(node.data)result.push({t:'text',v:node.data});continue}
   if(node.nodeType!==1)continue;
   if(node.tagName==='IMG'&&node.dataset?.worldImage){result.push({t:'image',id:node.dataset.worldImage,width:Number(node.dataset.worldWidth),alt:node.getAttribute('alt')||''});continue}
   if(blocked.has(node.tagName))continue;
   const t=tags[node.tagName],children=t==='br'?[]:walk(node,depth+1);
   if(t==='br'){result.push({t,c:[]});continue}
   const style=node.style||{};let inline=children;
   const weight=style.fontWeight;if(t!=='b'&&(weight==='bold'||Number(weight)>=600))inline=[{t:'b',c:inline}];
   if(t!=='i'&&style.fontStyle==='italic')inline=[{t:'i',c:inline}];
   const decoration=style.textDecorationLine||style.textDecoration||'';
   if(t!=='u'&&decoration.includes('underline'))inline=[{t:'u',c:inline}];
   if(t!=='s'&&decoration.includes('line-through'))inline=[{t:'s',c:inline}];
   const a=nodeStyle(node,t||'span');
   if(t&&t!=='span'||Object.keys(a).length){const n={t:t||'span',c:inline};if(Object.keys(a).length)n.a=a;result.push(n)}else result.push(...inline)
  }return result
 }
 const nodes=walk(root,0),a=nodeStyle(root,'div');return S.validateRich(Object.keys(a).length?[{t:'div',c:nodes,a}]:nodes)
}
function imageNode(n,images){const img=document.createElement('img');img.className='aw-document-image';img.dataset.worldImage=n.id;img.dataset.worldWidth=String(n.width);img.alt=n.alt;img.style.width=n.width+'%';img.contentEditable='false';img.draggable=false;img.decoding='async';if(images)images.urlFor(n.id).then(url=>{if(url)img.src=url}).catch(()=>{img.classList.add('aw-image-missing');img.title='本地图片附件缺失，原记录已保留'});return img}
function renderNodes(parent,nodes,images){
 for(const n of nodes){if(n.t==='image'){parent.append(imageNode(n,images));continue}if(n.t==='text'){parent.append(document.createTextNode(n.v));continue}const e=document.createElement(n.t);if(n.a){if(n.a.size!==undefined)e.style.fontSize=n.a.size+'px';if(n.a.color)e.style.color=n.a.color;if(n.a.align)e.style.textAlign=n.a.align}renderNodes(e,n.c,images);parent.append(e)}
}
function append(parent,tag,text,cls){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;parent.append(e);return e}
function mount(parent,record,onChange){
 const box=append(parent,'div',null,'aw-rich aw-wide'),label=append(box,'div','详细记录','aw-rich-label');
 const toolbar=append(box,'div',null,'aw-rich-toolbar');toolbar.setAttribute('role','toolbar');toolbar.setAttribute('aria-label','正文格式');
 const ed=append(box,'div',null,'aw-rich-body');ed.contentEditable='true';ed.setAttribute('role','textbox');ed.setAttribute('aria-label','详细记录');ed.setAttribute('aria-multiline','true');ed.spellcheck=false;
 const images=window.AstralWorldImages.session();
 if(record.bodyRich!==undefined)renderNodes(ed,S.validateRich(record.bodyRich),images);else ed.textContent=record.body;
 const foot=append(box,'div',null,'aw-rich-foot'),hint=append(foot,'span','选中文字后应用格式','aw-rich-hint'),counter=append(foot,'span','','aw-counter');
 let range=null,changed=false,disposed=false,composing=false,imageBusy=false,selectedImage=null;
 const commandButtons=[];
 function remember(){const sel=window.getSelection();if(sel?.rangeCount){const r=sel.getRangeAt(0);if(ed.contains(r.commonAncestorContainer))range=r.cloneRange()}}
 function restore(){ed.focus({preventScroll:true});const sel=window.getSelection();if(!sel)return false;if(range&&ed.contains(range.commonAncestorContainer)){sel.removeAllRanges();sel.addRange(range)}else if(!sel.rangeCount||!ed.contains(sel.getRangeAt(0).commonAncestorContainer)){const r=document.createRange();r.selectNodeContents(ed);r.collapse(false);sel.removeAllRanges();sel.addRange(r)}return true}
 function updateButtons(){const sel=window.getSelection();if(!sel?.rangeCount||!ed.contains(sel.getRangeAt(0).commonAncestorContainer))return;for(const [b,cmd] of commandButtons){if(['bold','italic','underline','strikeThrough','insertUnorderedList','insertOrderedList'].includes(cmd)){try{b.setAttribute('aria-pressed',String(document.queryCommandState(cmd)))}catch{}}}}
 function execute(cmd,value=null){if(composing||disposed||!restore())return;try{document.execCommand('styleWithCSS',false,false);if(document.execCommand(cmd,false,value))modified();else updateButtons()}catch{window.AstralMessage.notify('当前编辑器不支持该操作','error')}}
 function measure(){try{const nodes=readNodes(ed),text=S.plainRich(nodes);counter.textContent=text.length.toLocaleString()+' / '+S.limits.body.toLocaleString();hint.textContent='选中文字后应用格式';box.classList.remove('aw-rich-error')}catch(e){hint.textContent=e.message;counter.textContent='超出限制';box.classList.add('aw-rich-error')}}
 function modified(){changed=true;onChange();if(!composing)measure();remember();updateButtons()}
 function selection(){if(disposed)return;remember();updateButtons()}
 document.addEventListener('selectionchange',selection);
 ed.addEventListener('input',modified);
 ed.addEventListener('compositionstart',()=>{composing=true});
 ed.addEventListener('compositionend',()=>{composing=false;modified()});
 ed.addEventListener('paste',e=>{e.preventDefault();const plain=e.clipboardData?.getData('text/plain')||'';remember();if(!restore())return;if(!document.execCommand('insertText',false,plain)){const sel=window.getSelection();if(sel?.rangeCount&&ed.contains(sel.getRangeAt(0).commonAncestorContainer)){const r=sel.getRangeAt(0),n=document.createTextNode(plain);r.deleteContents();r.insertNode(n);r.setStartAfter(n);r.collapse(true);sel.removeAllRanges();sel.addRange(r)}}modified()});
 ed.addEventListener('drop',e=>e.preventDefault());
 const pickerInput=append(box,'input');pickerInput.type='file';pickerInput.accept='image/png,image/jpeg,image/webp';pickerInput.hidden=true;pickerInput.setAttribute('aria-label','选择正文图片');
 const imageTools=append(box,'div',null,'aw-image-tools');imageTools.hidden=true;
 function chooseImage(img){if(selectedImage)selectedImage.classList.remove('aw-image-selected');selectedImage=img&&ed.contains(img)?img:null;if(selectedImage)selectedImage.classList.add('aw-image-selected');imageTools.hidden=!selectedImage}
 ed.addEventListener('click',e=>chooseImage(e.target.matches?.('img[data-world-image]')?e.target:null));
 function imageButton(parent,text,fn){const b=append(parent,'button',text);b.type='button';b.addEventListener('pointerdown',e=>{remember();e.preventDefault()});b.onclick=fn;return b}
 append(imageTools,'span','图片大小');
 for(const width of S.imageWidths)imageButton(imageTools,width+'%',()=>{if(!selectedImage||!ed.contains(selectedImage)||imageBusy)return;selectedImage.dataset.worldWidth=String(width);selectedImage.style.width=width+'%';modified()});
 imageButton(imageTools,'移除图片',async()=>{const target=selectedImage;if(!target||!ed.contains(target)||imageBusy)return;if(!await window.AstralMessage.confirm('从正文移除这张图片？保存后才会更新记录。',{title:'移除插图',ok:'移除'}))return;if(disposed||!ed.contains(target))return;target.remove();chooseImage(null);modified()});
 const insert=imageButton(toolbar,'插入图片',()=>{if(imageBusy||composing||disposed)return;remember();pickerInput.value='';pickerInput.click()});
 pickerInput.onchange=async()=>{const file=pickerInput.files?.[0];if(!file||imageBusy||disposed)return;const savedRange=range?.cloneRange();imageBusy=true;insert.disabled=true;
  try{const n=await images.stage(file);if(disposed)return;const sel=window.getSelection();if(!sel)throw Error('无法定位插入位置');if(savedRange&&ed.contains(savedRange.commonAncestorContainer))range=savedRange;else range=null;
   if(!restore()||!sel.rangeCount)throw Error('无法定位插入位置');
   const r=sel.getRangeAt(0);if(!ed.contains(r.commonAncestorContainer))throw Error('无法定位插入位置');
   // Validate the image count before mutating the editor.
   let count=0;function scan(x){if(x.t==='image')count++;else if(x.c)x.c.forEach(scan)}readNodes(ed).forEach(scan);if(count>=S.imageLimit)throw Error('每份记录最多 64 张插图');
   r.collapse(false);const img=imageNode(n,images);r.insertNode(img);r.setStartAfter(img);r.collapse(true);sel.removeAllRanges();sel.addRange(r);chooseImage(img);modified()
  }catch(e){if(!disposed)window.AstralMessage.notify(e.message||'图片插入失败','error')}finally{imageBusy=false;insert.disabled=false;pickerInput.value=''}
 };

 for(const [cmd,text,name,cls] of [['bold','B','加粗','aw-bold'],['italic','I','斜体','aw-italic'],['underline','U','下划线','aw-underline'],['strikeThrough','S','删除线','aw-strike'],['insertUnorderedList','项目列表','无序列表',''],['insertOrderedList','编号列表','有序列表',''],['justifyLeft','左对齐','左对齐',''],['justifyCenter','居中','居中对齐',''],['justifyRight','右对齐','右对齐',''],['justifyFull','两端对齐','两端对齐',''],['removeFormat','清除格式','清除格式',''],['undo','撤销','撤销',''],['redo','重做','重做','']]){
  const b=append(toolbar,'button',text,cls);b.type='button';b.title=name;b.setAttribute('aria-label',name);
  b.addEventListener('pointerdown',e=>{remember();e.preventDefault()});
  b.onclick=()=>execute(cmd);
  commandButtons.push([b,cmd])
 }
 function picker(title,options,cmd){
  const select=append(toolbar,'select');select.setAttribute('aria-label',title);select.add(new Option(title,''));
  for(const [value,label] of options)select.add(new Option(label,String(value)));
  const trigger=window.AstralSelect?.enhance(select,title);
  (trigger||select).addEventListener('pointerdown',remember);
  select.onchange=()=>{const value=select.value;select.value='';window.AstralSelect?.sync(select);if(value)execute(cmd,value)};
 }
 picker('字号',S.fontSizes.map((px,i)=>[i+1,px+' px']),'fontSize');
 picker('颜色',S.colors.map((hex,i)=>[hex,['星界深蓝','墨黑','冰蓝','青绿','紫色','琥珀','绯红','灰蓝'][i]]),'foreColor');
 picker('段落',['p','h1','h2','h3'].map((v,i)=>[v,['正文','一级标题','二级标题','三级标题'][i]]),'formatBlock');
 measure();
 return Object.freeze({snapshot(){if(imageBusy)throw Error('图片尚在读取，请稍后保存');if(composing)throw Error('请先完成当前输入');if(!changed)return {};const bodyRich=readNodes(ed);return {bodyRich,body:S.plainRich(bodyRich)}},persist(nodes){return images.persist(S.imageRefs(nodes))},busy(){return imageBusy},destroy(){disposed=true;document.removeEventListener('selectionchange',selection);range=null;images.destroy()}})
}
window.AstralWorldRich=Object.freeze({mount,readNodes,renderNodes});
})();
