/* V5.2.1–2: safe structured world rich text; no user HTML is ever assigned to innerHTML. */
(function(){
'use strict';
const S=window.AstralWorldStore;
const tags={B:'b',STRONG:'b',I:'i',EM:'i',U:'u',S:'s',STRIKE:'s',DEL:'s',P:'p',DIV:'div',BR:'br',UL:'ul',OL:'ol',LI:'li',SPAN:'span',FONT:'span',H1:'h1',H2:'h2',H3:'h3',BLOCKQUOTE:'blockquote',A:'a',TABLE:'table',THEAD:'thead',TBODY:'tbody',TR:'tr',TD:'td',TH:'th'};
const blocked=new Set(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','SVG','MATH','IMG','VIDEO','AUDIO','INPUT','BUTTON','FORM','LINK','META','TEMPLATE']);
const blocks=new Set(['p','div','ul','ol','li','h1','h2','h3','blockquote','table','thead','tbody','tr','td','th']);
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
   let t=tags[node.tagName];const children=t==='br'?[]:walk(node,depth+1);const href=t==='a'?S.safeLink(node.getAttribute('href')||node.dataset?.worldHref):'';if(t==='a'&&!href)t='span';
   if(t==='br'){result.push({t,c:[]});continue}
   const style=node.style||{};let inline=children;const structural=['table','thead','tbody','tr'].includes(t);
   const weight=style.fontWeight;if(!structural&&t!=='b'&&(weight==='bold'||Number(weight)>=600))inline=[{t:'b',c:inline}];
   if(!structural&&t!=='i'&&style.fontStyle==='italic')inline=[{t:'i',c:inline}];
   const decoration=style.textDecorationLine||style.textDecoration||'';
   if(!structural&&t!=='u'&&decoration.includes('underline'))inline=[{t:'u',c:inline}];
   if(!structural&&t!=='s'&&decoration.includes('line-through'))inline=[{t:'s',c:inline}];
   const a=nodeStyle(node,t||'span');
   if(t&&t!=='span'||Object.keys(a).length){const n={t:t||'span',c:inline};if(t==='a')n.href=href;if(Object.keys(a).length)n.a=a;result.push(n)}else result.push(...inline)
  }return result
 }
 const nodes=walk(root,0),a=nodeStyle(root,'div');return S.validateRich(Object.keys(a).length?[{t:'div',c:nodes,a}]:nodes)
}
function imageNode(n,images){const img=document.createElement('img');img.className='aw-document-image';img.dataset.worldImage=n.id;img.dataset.worldWidth=String(n.width);img.alt=n.alt;img.style.width=n.width+'%';img.contentEditable='false';img.draggable=false;img.decoding='async';img.loading='lazy';if(images)images.urlFor(n.id).then(url=>{if(url)img.src=url}).catch(()=>{img.classList.add('aw-image-missing');img.title='本地图片附件缺失，原记录已保留'});return img}
function renderNodes(parent,nodes,images){
 for(const n of nodes){if(n.t==='image'){parent.append(imageNode(n,images));continue}if(n.t==='text'){parent.append(document.createTextNode(n.v));continue}const e=document.createElement(n.t);if(n.t==='a'){e.dataset.worldHref=n.href;e.setAttribute('role','link');e.tabIndex=0;e.title=n.href}if(n.a){if(n.a.size!==undefined)e.style.fontSize=n.a.size+'px';if(n.a.color)e.style.color=n.a.color;if(n.a.align)e.style.textAlign=n.a.align}renderNodes(e,n.c,images);parent.append(e)}
}
function append(parent,tag,text,cls){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;parent.append(e);return e}
function mount(parent,record,onChange){
 const box=append(parent,'div',null,'aw-rich aw-wide'),label=append(box,'div','详细记录','aw-rich-label');
 const toolbar=append(box,'div',null,'aw-rich-toolbar');toolbar.setAttribute('role','toolbar');toolbar.setAttribute('aria-label','正文格式');
 const ed=append(box,'div',null,'aw-rich-body');ed.contentEditable='true';ed.setAttribute('role','textbox');ed.setAttribute('aria-label','详细记录');ed.setAttribute('aria-multiline','true');ed.spellcheck=false;
 const images=window.AstralWorldImages.session();
 if(record.bodyRich!==undefined)renderNodes(ed,S.validateRich(record.bodyRich),images);else ed.textContent=record.body;
 const foot=append(box,'div',null,'aw-rich-foot'),hint=append(foot,'span','选中文字后应用格式','aw-rich-hint'),counter=append(foot,'span','','aw-counter');
 let range=null,changed=false,disposed=false,composing=false,imageBusy=false,selectedImage=null,selectedLink=null,selectedTable=null,fullscreen=false;
 const commandButtons=[];const history=S.createHistory(readNodes(ed));let measureTimer=null,invalid=false;
 function updateHistoryButtons(){for(const [b,cmd] of commandButtons){if(cmd==='undo')b.disabled=!invalid&&!history.canUndo();if(cmd==='redo')b.disabled=invalid||!history.canRedo()}}
 function remember(){const sel=window.getSelection();if(sel?.rangeCount){const r=sel.getRangeAt(0);if(ed.contains(r.commonAncestorContainer))range=r.cloneRange()}}
 function restore(){ed.focus({preventScroll:true});const sel=window.getSelection();if(!sel)return false;if(range&&ed.contains(range.commonAncestorContainer)){sel.removeAllRanges();sel.addRange(range)}else if(!sel.rangeCount||!ed.contains(sel.getRangeAt(0).commonAncestorContainer)){const r=document.createRange();r.selectNodeContents(ed);r.collapse(false);sel.removeAllRanges();sel.addRange(r)}return true}
 function updateButtons(){const sel=window.getSelection();if(!sel?.rangeCount||!ed.contains(sel.getRangeAt(0).commonAncestorContainer))return;for(const [b,cmd] of commandButtons){if(['bold','italic','underline','strikeThrough','insertUnorderedList','insertOrderedList'].includes(cmd)){try{b.setAttribute('aria-pressed',String(document.queryCommandState(cmd)))}catch{}}}}
 function execute(cmd,value=null){if(composing||disposed||imageBusy)return;if(cmd==='undo'||cmd==='redo'){historyStep(cmd);return}capture();if(!restore())return;try{document.execCommand('styleWithCSS',false,false);if(document.execCommand(cmd,false,value)){modified();capture()}else updateButtons()}catch{window.AstralMessage.notify('当前编辑器不支持该操作','error')}}
 function capture(){if(measureTimer!==null){clearTimeout(measureTimer);measureTimer=null}if(disposed||composing)return false;try{const nodes=readNodes(ed),text=S.plainRich(nodes);history.push(nodes);invalid=false;counter.textContent=text.length.toLocaleString()+' / '+S.limits.body.toLocaleString();hint.textContent='选中文字后应用格式';box.classList.remove('aw-rich-error');updateHistoryButtons();return true}catch(e){invalid=true;hint.textContent=e.message+'；可撤销至最近有效状态';counter.textContent='超出限制';box.classList.add('aw-rich-error');updateHistoryButtons();return false}}
 function modified(){changed=true;onChange();if(!composing){if(measureTimer!==null)clearTimeout(measureTimer);measureTimer=setTimeout(capture,250)}remember();updateButtons()}
 function historyStep(cmd){if(disposed||composing||imageBusy)return;const valid=capture();if(!valid&&cmd==='redo')return;const nodes=!valid?history.current():history[cmd]();if(!nodes)return;
  const scroll=ed.scrollTop;chooseImage(null);selectedLink=null;selectedTable=null;closeTools();ed.replaceChildren();ed.removeAttribute('style');renderNodes(ed,nodes,images);range=null;restore();ed.scrollTop=scroll;changed=true;onChange();capture();updateButtons()
 }
 ed.addEventListener('beforeinput',e=>{if(e.inputType==='historyUndo'||e.inputType==='historyRedo'){e.preventDefault();historyStep(e.inputType==='historyUndo'?'undo':'redo')}});
 ed.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&!e.altKey&&['z','y'].includes(e.key.toLowerCase())){e.preventDefault();historyStep(e.key.toLowerCase()==='y'||e.shiftKey?'redo':'undo')}});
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
 function imageButton(parent,text,fn){const b=append(parent,'button',text);b.type='button';b.addEventListener('pointerdown',e=>{remember();e.preventDefault()});b.onclick=()=>{if(!disposed&&!composing){capture();return fn()}};return b}
 append(imageTools,'span','图片大小');
 for(const width of S.imageWidths)imageButton(imageTools,width+'%',()=>{if(!selectedImage||!ed.contains(selectedImage)||imageBusy)return;selectedImage.dataset.worldWidth=String(width);selectedImage.style.width=width+'%';modified();capture()});
 imageButton(imageTools,'移除图片',async()=>{const target=selectedImage;if(!target||!ed.contains(target)||imageBusy)return;if(!await window.AstralMessage.confirm('从正文移除这张图片？保存后才会更新记录。',{title:'移除插图',ok:'移除'}))return;if(disposed||!ed.contains(target))return;target.remove();chooseImage(null);modified();capture()});
 const insert=imageButton(toolbar,'插入图片',()=>{if(imageBusy||composing||disposed)return;remember();pickerInput.value='';pickerInput.click()});
 pickerInput.onchange=async()=>{const file=pickerInput.files?.[0];if(!file||imageBusy||disposed)return;const savedRange=range?.cloneRange();imageBusy=true;insert.disabled=true;
  try{const n=await images.stage(file);if(disposed)return;const sel=window.getSelection();if(!sel)throw Error('无法定位插入位置');if(savedRange&&ed.contains(savedRange.commonAncestorContainer))range=savedRange;else range=null;
   if(!restore()||!sel.rangeCount)throw Error('无法定位插入位置');
   const r=sel.getRangeAt(0);if(!ed.contains(r.commonAncestorContainer))throw Error('无法定位插入位置');
   // Validate the image count before mutating the editor.
   let count=0;function scan(x){if(x.t==='image')count++;else if(x.c)x.c.forEach(scan)}readNodes(ed).forEach(scan);if(count>=S.imageLimit)throw Error('每份记录最多 64 张插图');
   r.collapse(false);const img=imageNode(n,images);r.insertNode(img);r.setStartAfter(img);r.collapse(true);sel.removeAllRanges();sel.addRange(r);chooseImage(img);modified();capture()
  }catch(e){if(!disposed)window.AstralMessage.notify(e.message||'图片插入失败','error')}finally{imageBusy=false;insert.disabled=false;pickerInput.value=''}
 };

 for(const [cmd,text,name,cls] of [['bold','B','加粗','aw-bold'],['italic','I','斜体','aw-italic'],['underline','U','下划线','aw-underline'],['strikeThrough','S','删除线','aw-strike'],['insertUnorderedList','项目列表','无序列表',''],['insertOrderedList','编号列表','有序列表',''],['justifyLeft','左对齐','左对齐',''],['justifyCenter','居中','居中对齐',''],['justifyRight','右对齐','右对齐',''],['justifyFull','两端对齐','两端对齐',''],['removeFormat','清除格式','清除格式',''],['undo','撤销','撤销',''],['redo','重做','重做','']]){
  const b=append(toolbar,'button',text,cls);b.type='button';b.title=name;b.setAttribute('aria-label',name);
  b.addEventListener('pointerdown',e=>{remember();e.preventDefault()});
  b.onclick=()=>execute(cmd);
  commandButtons.push([b,cmd])
 }
 // Document controls are real editor actions; no external content is loaded in the WebView.
 const docTools=append(box,'div',null,'aw-document-tools');docTools.hidden=true;
 const modeTitle=append(docTools,'strong','');
 const inputs=append(docTools,'div',null,'aw-document-inputs');
 const controls=append(docTools,'div',null,'aw-document-actions');
 function closeTools(){docTools.hidden=true;inputs.replaceChildren();controls.replaceChildren()}
 function panel(title){closeTools();modeTitle.textContent=title;docTools.hidden=false;imageButton(controls,'取消',closeTools)}
 function field(label,type,value){const l=append(inputs,'label',label),x=append(l,'input');x.type=type;x.value=String(value);return x}
 function currentRange(){if(!restore())throw Error('无法定位正文位置');const sel=window.getSelection();if(!sel?.rangeCount)throw Error('无法定位正文位置');const r=sel.getRangeAt(0);if(!ed.contains(r.commonAncestorContainer))throw Error('请先定位正文');return r}
 function afterBlock(el,r){let top=r.endContainer;while(top!==ed&&top.parentNode!==ed)top=top.parentNode;if(top===ed){const next=ed.childNodes[r.endOffset]||null;ed.insertBefore(el,next)}else top.after(el);const tail=document.createElement('p');tail.append(document.createElement('br'));el.after(tail);const sel=window.getSelection(),next=document.createRange();next.setStart(tail,0);next.collapse(true);sel.removeAllRanges();sel.addRange(next);range=next.cloneRange()}
 function tablePanel(){if(imageBusy||composing)return;remember();panel('插入表格');const rows=field('行数（1–12）','number',3),cols=field('列数（1–8）','number',3);rows.min=cols.min='1';rows.max='12';cols.max='8';rows.step=cols.step='1';const header=append(inputs,'label','首行为标题行');const check=append(header,'input');check.type='checkbox';check.checked=true;
  imageButton(controls,'插入',()=>{try{const nr=Number(rows.value),nc=Number(cols.value);if(!Number.isInteger(nr)||nr<1||nr>12||!Number.isInteger(nc)||nc<1||nc>8)throw Error('请输入有效行列数');const r=currentRange();const table=document.createElement('table'),body=document.createElement('tbody');table.append(body);for(let i=0;i<nr;i++){const tr=document.createElement('tr');body.append(tr);for(let j=0;j<nc;j++){const cell=document.createElement(i===0&&check.checked?'th':'td');cell.append(document.createElement('br'));tr.append(cell)}}afterBlock(table,r);closeTools();modified();capture()}catch(e){window.AstralMessage.notify(e.message,'error')}})
 }
 function linkPanel(){if(imageBusy||composing)return;remember();panel('插入超链接');const url=field('HTTP / HTTPS 地址','url','');const text=field('显示文字（未选择正文时使用）','text','');url.maxLength=2048;text.maxLength=300;
  imageButton(controls,'插入',()=>{try{const href=S.safeLink(url.value.trim());if(!href)throw Error('请输入有效的 HTTP/HTTPS 地址');const r=currentRange();if(r.collapsed){const a=document.createElement('a');a.dataset.worldHref=href;a.setAttribute('role','link');a.tabIndex=0;a.title=href;a.textContent=text.value.trim()||href;r.insertNode(a);r.setStartAfter(a);r.collapse(true);const sel=window.getSelection();sel.removeAllRanges();sel.addRange(r)}else{if(!document.execCommand('createLink',false,href))throw Error('当前选区无法插入链接');for(const a of ed.querySelectorAll('a[href]')){const safe=S.safeLink(a.getAttribute('href'));if(safe){a.dataset.worldHref=safe;a.title=safe;a.setAttribute('role','link');a.tabIndex=0}a.removeAttribute('href')}}closeTools();modified();capture()}catch(e){window.AstralMessage.notify(e.message,'error')}})
 }
 function showLink(a){selectedLink=a;const href=S.safeLink(a.dataset.worldHref||a.getAttribute('href'));if(!href)return;panel('超链接');append(inputs,'p',href,'aw-link-address');imageButton(controls,'打开链接',async()=>{if(!await window.AstralMessage.confirm('将在外部浏览器打开：\n'+href,{title:'打开链接',ok:'打开'}))return;if(disposed)return;if(window.AstralDevice?.openWorldLink)window.AstralDevice.openWorldLink(href);else window.open(href,'_blank','noopener,noreferrer')});imageButton(controls,'取消链接',()=>{if(!ed.contains(a))return;a.replaceWith(...a.childNodes);selectedLink=null;closeTools();modified();capture()})}
 ed.addEventListener('click',e=>{const a=e.target.closest?.('a');if(a&&ed.contains(a)){e.preventDefault();showLink(a);return}selectedTable=e.target.closest?.('table')||null});
 ed.addEventListener('auxclick',e=>{if(e.target.closest?.('a'))e.preventDefault()});
 ed.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches?.('a[data-world-href]')){e.preventDefault();showLink(e.target)}});
 imageButton(toolbar,'表格',tablePanel);
 imageButton(toolbar,'移除表格',async()=>{const t=selectedTable;if(!t||!ed.contains(t)){window.AstralMessage.notify('请先点击表格中的单元格');return}if(!await window.AstralMessage.confirm('移除整张表格及其中内容？',{title:'移除表格',ok:'移除'}))return;if(disposed||!ed.contains(t))return;t.remove();selectedTable=null;modified();capture()});
 imageButton(toolbar,'超链接',linkPanel);
 imageButton(toolbar,'引用',()=>execute('formatBlock','blockquote'));
 const full=imageButton(toolbar,'全屏编辑',()=>toggleFull(!fullscreen));
 function toggleFull(value){if(disposed||imageBusy||composing)return false;fullscreen=!!value;box.closest('.aw-world')?.classList.toggle('aw-focus-mode',fullscreen);full.textContent=fullscreen?'退出全屏':'全屏编辑';full.setAttribute('aria-pressed',String(fullscreen));return true}
 function back(){if(!docTools.hidden){closeTools();return true}if(fullscreen){toggleFull(false);return true}return false}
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
 capture();
 return Object.freeze({snapshot(){if(imageBusy)throw Error('图片尚在读取，请稍后保存');if(composing)throw Error('请先完成当前输入');if(!changed)return {};const bodyRich=readNodes(ed);return {bodyRich,body:S.plainRich(bodyRich)}},persist(nodes){return images.persist(S.imageRefs(nodes))},busy(){return imageBusy||composing},viewState(){return {fullscreen,scroll:ed.scrollTop,toolbarScroll:toolbar.scrollLeft}},restoreView(state){if(!state)return;toggleFull(state.fullscreen);ed.scrollTop=state.scroll;toolbar.scrollLeft=state.toolbarScroll},back,destroy(){box.closest('.aw-world')?.classList.remove('aw-focus-mode');disposed=true;if(measureTimer!==null)clearTimeout(measureTimer);document.removeEventListener('selectionchange',selection);range=null;images.destroy()}})
}
window.AstralWorldRich=Object.freeze({mount,readNodes,renderNodes});
})();
