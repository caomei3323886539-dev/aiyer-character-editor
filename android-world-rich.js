/* V5.2.1–2: safe structured world rich text; no user HTML is ever assigned to innerHTML. */
(function(){
'use strict';
const S=window.AstralWorldStore;
const tags={B:'b',STRONG:'b',I:'i',EM:'i',U:'u',S:'s',STRIKE:'s',DEL:'s',P:'p',DIV:'div',BR:'br',UL:'ul',OL:'ol',LI:'li'};
const blocked=new Set(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','SVG','MATH','IMG','VIDEO','AUDIO','INPUT','BUTTON','FORM','LINK','META','TEMPLATE']);
function readNodes(root){
 let seen=0;
 function walk(parent,depth){
  if(depth>40)throw Error('正文格式层级过深，请简化格式');
  const result=[];
  for(const node of parent.childNodes){
   if(++seen>20000)throw Error('正文格式节点过多');
   if(node.nodeType===3){if(node.data)result.push({t:'text',v:node.data});continue}
   if(node.nodeType!==1||blocked.has(node.tagName))continue;
   const t=tags[node.tagName],children=t==='br'?[]:walk(node,depth+1);
   if(t){result.push({t,c:children});continue}
   // WebView may emit inline spans instead of semantic formatting tags.
   const style=node.style;let inline=children;
   if(style){const weight=style.fontWeight;if(weight==='bold'||Number(weight)>=600)inline=[{t:'b',c:inline}];if(style.fontStyle==='italic')inline=[{t:'i',c:inline}];const decoration=style.textDecorationLine||style.textDecoration||'';if(decoration.includes('underline'))inline=[{t:'u',c:inline}];if(decoration.includes('line-through'))inline=[{t:'s',c:inline}]}
   result.push(...inline)
  }return result
 }
 return S.validateRich(walk(root,0))
}
function renderNodes(parent,nodes){
 for(const n of nodes){if(n.t==='text'){parent.append(document.createTextNode(n.v));continue}const e=document.createElement(n.t);renderNodes(e,n.c);parent.append(e)}
}
function append(parent,tag,text,cls){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;parent.append(e);return e}
function mount(parent,record,onChange){
 const box=append(parent,'div',null,'aw-rich aw-wide'),label=append(box,'div','详细记录','aw-rich-label');
 const toolbar=append(box,'div',null,'aw-rich-toolbar');toolbar.setAttribute('role','toolbar');toolbar.setAttribute('aria-label','正文格式');
 const ed=append(box,'div',null,'aw-rich-body');ed.contentEditable='true';ed.setAttribute('role','textbox');ed.setAttribute('aria-label','详细记录');ed.setAttribute('aria-multiline','true');ed.spellcheck=false;
 if(record.bodyRich!==undefined)renderNodes(ed,S.validateRich(record.bodyRich));else ed.textContent=record.body;
 const foot=append(box,'div',null,'aw-rich-foot'),hint=append(foot,'span','选中文字后应用格式','aw-rich-hint'),counter=append(foot,'span','','aw-counter');
 let range=null,changed=false,disposed=false,composing=false;
 const commandButtons=[];
 function remember(){const sel=window.getSelection();if(sel?.rangeCount){const r=sel.getRangeAt(0);if(ed.contains(r.commonAncestorContainer))range=r.cloneRange()}}
 function restore(){ed.focus({preventScroll:true});const sel=window.getSelection();if(!sel)return false;if(range&&ed.contains(range.commonAncestorContainer)){sel.removeAllRanges();sel.addRange(range)}else if(!sel.rangeCount||!ed.contains(sel.getRangeAt(0).commonAncestorContainer)){const r=document.createRange();r.selectNodeContents(ed);r.collapse(false);sel.removeAllRanges();sel.addRange(r)}return true}
 function updateButtons(){const sel=window.getSelection();if(!sel?.rangeCount||!ed.contains(sel.getRangeAt(0).commonAncestorContainer))return;for(const [b,cmd] of commandButtons){if(['bold','italic','underline','strikeThrough','insertUnorderedList','insertOrderedList'].includes(cmd)){try{b.setAttribute('aria-pressed',String(document.queryCommandState(cmd)))}catch{}}}}
 function measure(){try{const nodes=readNodes(ed),text=S.plainRich(nodes);counter.textContent=text.length.toLocaleString()+' / '+S.limits.body.toLocaleString();hint.textContent='选中文字后应用格式';box.classList.remove('aw-rich-error')}catch(e){hint.textContent=e.message;counter.textContent='超出限制';box.classList.add('aw-rich-error')}}
 function modified(){changed=true;onChange();if(!composing)measure();remember();updateButtons()}
 function selection(){if(disposed)return;remember();updateButtons()}
 document.addEventListener('selectionchange',selection);
 ed.addEventListener('input',modified);
 ed.addEventListener('compositionstart',()=>{composing=true});
 ed.addEventListener('compositionend',()=>{composing=false;modified()});
 ed.addEventListener('paste',e=>{e.preventDefault();const plain=e.clipboardData?.getData('text/plain')||'';remember();if(!restore())return;if(!document.execCommand('insertText',false,plain)){const sel=window.getSelection();if(sel?.rangeCount&&ed.contains(sel.getRangeAt(0).commonAncestorContainer)){const r=sel.getRangeAt(0),n=document.createTextNode(plain);r.deleteContents();r.insertNode(n);r.setStartAfter(n);r.collapse(true);sel.removeAllRanges();sel.addRange(r)}}modified()});
 ed.addEventListener('drop',e=>e.preventDefault());
 for(const [cmd,text,name,cls] of [['bold','B','加粗','aw-bold'],['italic','I','斜体','aw-italic'],['underline','U','下划线','aw-underline'],['strikeThrough','S','删除线','aw-strike'],['insertUnorderedList','项目列表','无序列表',''],['insertOrderedList','编号列表','有序列表',''],['removeFormat','清除格式','清除格式',''],['undo','撤销','撤销',''],['redo','重做','重做','']]){
  const b=append(toolbar,'button',text,cls);b.type='button';b.title=name;b.setAttribute('aria-label',name);
  b.addEventListener('pointerdown',e=>{remember();e.preventDefault()});
  b.onclick=()=>{if(composing||!restore())return;try{document.execCommand('styleWithCSS',false,false);if(document.execCommand(cmd,false,null))modified();else updateButtons()}catch{window.AstralMessage.notify('当前编辑器不支持该操作','error')}};
  commandButtons.push([b,cmd])
 }
 measure();
 return Object.freeze({snapshot(){if(composing)throw Error('请先完成当前输入');if(!changed)return {};const bodyRich=readNodes(ed);return {bodyRich,body:S.plainRich(bodyRich)}},destroy(){disposed=true;document.removeEventListener('selectionchange',selection);range=null}})
}
window.AstralWorldRich=Object.freeze({mount});
})();
