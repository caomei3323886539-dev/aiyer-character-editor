/* Local notices and server-authorized attachments. */
(function(){
'use strict';
const BASE='assets/mailbox-v1/',KEY='astral_mailbox_read_v1';
const LOCAL=Object.freeze([Object.freeze({
 id:'local/welcome-v1',subject:'欢迎登上美塔忒隆',sender:'舰载系统 U',kind:'系统邮件',
 paragraphs:Object.freeze([
  '这里是美塔忒隆的通信终端。打开右上角的邮箱，即可查看本机系统邮件。',
  '读过的邮件会保存在当前设备上。舰载系统 U 已就位。'
 ])
})]);
const str=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
function normalize(source){
 const seen=new Set(),out=[];
 for(const m of Array.isArray(source)?source.slice(0,250):[]){
  const id=str(m?.id,120),subject=str(m?.subject,100);if(!id||!subject||seen.has(id))continue;
  seen.add(id);out.push({id,subject,sender:str(m?.sender,48)||'系统',kind:str(m?.kind,24)||'系统邮件',date:str(m?.date,32),
   paragraphs:Array.isArray(m?.paragraphs)?m.paragraphs.slice(0,40).map(v=>str(v,2000)).filter(Boolean):[],
   attachments:(Array.isArray(m?.attachments)?m.attachments:[]).slice(0,12).flatMap(v=>{
    const label=str(v?.label,50);return label&&Number.isSafeInteger(v?.amount)&&v.amount>0?[{label,amount:v.amount,icon:v.icon==='starstone'?'starstone':'gift-icon'}]:[]
   })});
 }
 return out;
}
function parseRead(raw){try{const r=JSON.parse(raw||'[]');return new Set(Array.isArray(r)?r.filter(x=>typeof x==='string'&&x.length<=120).slice(-250):[])}catch{return new Set()}}
function unread(messages,read){return messages.reduce((n,m)=>n+Number(!read.has(m.id)),0)}
if(typeof module!=='undefined'&&module.exports){module.exports={normalize,parseRead,unread};return}
const builtin=normalize(LOCAL);
let read;
try{read=parseRead(localStorage.getItem(KEY))}catch{read=new Set()}
let dialog=null,state=null,ui=null,previousFocus=null;
function notify(){window.dispatchEvent(new Event('astral-mailbox-change'))}
function mark(id){if(!id||read.has(id))return;read.add(id);if(read.size>250)read.delete(read.values().next().value);try{localStorage.setItem(KEY,JSON.stringify([...read]))}catch{}notify()}
function el(tag,parent,cls,text){const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;if(parent)parent.append(node);return node}
function art(parent,cls,file){const i=el('img',parent,cls);i.src=BASE+file+'.png';i.alt='';i.draggable=false;return i}
function button(parent,cls,text,fn){const b=el('button',parent,cls,text);b.type='button';if(fn)b.addEventListener('click',fn);return b}
function dismiss(){if(!dialog?.open)return false;dialog.close();dialog.remove();dialog=null;state=null;ui=null;previousFocus?.focus();previousFocus=null;return true}
const account=()=>window.AstralAccountUI?.state()?.account;
function currencyEntries(owner,rows){
 return rows.map(m=>({id:'account/'+owner+'/currency/'+m.id,attachmentId:m.id,
  subject:m.subject,sender:'舰载系统 U',kind:'补给邮件',paragraphs:[m.body],
  attachments:[{label:'因玛那',amount:m.amount,icon:'gift-icon'}],
  serverClaim:true,currency:true,claimed:m.claimed}));
}
async function syncSupply(s,{claimStamina=false,claimCommissions=false,currencyIds=null}={}){
 const owner=account()?.user_id,api=window.AstralAccountUI;
 if(!owner||!api||!s||s.pending)return;
 const current=()=>state===s&&account()?.user_id===owner;
 s.pending=true;s.error='';render();
 const errors=[];
 const replace=(kind,rows)=>{
  s.messages=s.messages.filter(m=>!kind(m));
  s.messages.unshift(...rows);
 };
 try{
  if(api.staminaMail)try{
   const result=await api.staminaMail(claimStamina);
   if(!current())return;
   replace(m=>m.stamina,[{id:'account/'+owner+'/'+result.mailId,subject:'星界活力补给',sender:'舰载系统 U',kind:'补给邮件',
    paragraphs:['这批活力补充剂可在星界活力面板使用。每个账号可领取一次。'],
    attachments:['初级','中级','高级'].map((name,index)=>({label:name+'活力补充剂',amount:1,icon:'gift-icon',tier:index+1})),
    serverClaim:true,stamina:true,claimed:result.claimed}]);
   if(claimStamina)void window.AstralStamina?.refresh();
  }catch{errors.push('活力补给')}
  if(!current())return;
  if(api.commissions)try{
   const result=await api.commissions(claimCommissions?'claim_mail':'read');
   if(!current())return;
   replace(m=>m.commission,result?.pendingMail?[{
    id:'account/'+owner+'/adc/'+result.day,subject:'日常委托补发奖励',sender:'舰载系统 U',kind:'委托邮件',
    paragraphs:['有 '+result.pendingMail+' 档往期活跃奖励待领取。'],attachments:[],serverClaim:true,commission:true,claimed:false
   }]:[]);
   if(claimCommissions){void window.AstralWallet?.refresh();void window.AstralStamina?.refresh()}
  }catch{if(claimCommissions)errors.push('委托邮件')}
  if(!current())return;
  if(api.currencyMail)try{
   const rows=await api.currencyMail(currencyIds);
   if(!current())return;
   replace(m=>m.currency,currencyEntries(owner,rows));
   if(currencyIds)void window.AstralWallet?.refresh();
  }catch{errors.push('货币邮件')}
  if(!current())return;
  if(!s.messages.some(m=>m.id===s.selected))s.selected=s.messages[0]?.id??null;
  if(errors.length)s.error=errors.join('、')+'暂时无法同步，请重试。';
 }finally{if(current()){s.pending=false;render()}}
}
function claimMessages(s,all=false){
 if(!s)return;
 const eligible=s.messages.filter(m=>m.serverClaim&&!m.claimed&&(all||m.id===s.selected));
 if(!eligible.length)return;
 const ids=eligible.filter(m=>m.currency).map(m=>m.attachmentId);
 void syncSupply(s,{claimStamina:eligible.some(m=>m.stamina),claimCommissions:eligible.some(m=>m.commission),currencyIds:ids.length?ids:null});
}
function render(restoreRow=false){
 if(!state)return;
 const s=state,m=s.messages.find(x=>x.id===s.selected),count=unread(s.messages,read);
 const visible=s.mode==='unread'?s.messages.filter(x=>!read.has(x.id)):s.messages;
 ui.all.setAttribute('aria-pressed',String(s.mode==='all'));ui.unread.setAttribute('aria-pressed',String(s.mode==='unread'));
 ui.count.textContent=String(count);ui.total.textContent=visible.length+' 封';
 const oldScroll=ui.rows.scrollTop;ui.rows.replaceChildren();
 if(!visible.length){const empty=el('div',ui.rows,'amb-list-empty');art(empty,'','mail-read');el('span',empty,'',s.mode==='unread'?'没有未读邮件':'暂无邮件')}
 for(const row of visible){
  const b=button(ui.rows,'amb-row',undefined,()=>{s.selected=row.id;mark(row.id);render(true)});
  b.setAttribute('aria-pressed',String(row.id===s.selected));b.setAttribute('aria-label',row.subject+(read.has(row.id)?'，已读':'，未读'));
  const tile=el('span',b,'amb-row-icon');art(tile,'',read.has(row.id)?'mail-read':'mail-unread');if(!read.has(row.id))el('i',tile,'amb-unread-dot');
  const t=el('span',b,'amb-row-text');el('strong',t,'',row.subject);el('small',t,'',row.sender);
  if(row.date||row.attachments.length||row.commission){const meta=el('span',b,'amb-row-meta');if(row.date)el('small',meta,'',row.date);if(row.attachments.length||row.commission){const g=el('span',meta,'amb-row-gift');art(g,'','gift-icon');el('span',g,'','附件')}}
  if(restoreRow&&row.id===s.selected)b.focus({preventScroll:true});
 }
 ui.rows.scrollTop=oldScroll;
 if(restoreRow&&!visible.some(x=>x.id===s.selected))ui.detail.focus({preventScroll:true});
 ui.detail.replaceChildren();ui.detail.scrollTop=0;
 ui.hint.textContent=s.error||(s.pending?'正在同步…':m?.serverClaim?(m.claimed?'附件已领取':'附件待领取'):'暂无可领取附件');
 ui.claim.disabled=s.pending||!m?.serverClaim||m.claimed;
 ui.claimAll.disabled=s.pending||!s.messages.some(mail=>mail.serverClaim&&!mail.claimed);
 if(s.error)button(ui.detail,'amb-secondary','重试同步',()=>void syncSupply(s));
 if(!m){const empty=el('div',ui.detail,'amb-detail-empty');art(empty,'','mail-orbit');el('span',empty,'','选择一封邮件查看正文');return}
 const heading=el('div',ui.detail,'amb-detail-heading');el('h3',heading,'',m.subject);el('span',heading,'amb-kind',m.kind);
 const meta=el('div',ui.detail,'amb-detail-meta');el('span',meta,'amb-sender-icon',m.sender.endsWith(' U')?'U':'✉');el('span',meta,'',m.sender);if(m.date)el('time',meta,'',m.date);
 const body=el('div',ui.detail,'amb-letter');for(const p of m.paragraphs)el('p',body,'',p);
 if(m.attachments.length){
  el('h4',ui.detail,'amb-attachment-title','附件');const items=el('div',ui.detail,'amb-attachments');
  for(const item of m.attachments){
   const card=el('div',items,'amb-attachment');
   const tile=el('span',card,'amb-item-icon');
   const path=m.stamina&&window.AstralStamina?.supplementIcon(item.tier);
   const img=art(tile,'',item.icon);
   if(path){
    img.addEventListener('error',()=>{img.src=BASE+item.icon+'.png'},{once:true});
    img.src=path;
   }
   el('strong',card,'',item.label);
   el('span',card,'amb-amount','× '+item.amount.toLocaleString('zh-CN'));
  }
 }
}
function open(source){
 if(dialog?.open)return true;
 previousFocus=document.activeElement;
 state={messages:source===undefined?builtin:normalize(source),mode:'all',selected:null,pending:false,error:''};ui={};
 dialog=el('dialog',document.body,'amb-dialog');dialog.id='astralMailbox';dialog.setAttribute('aria-labelledby','ambTitle');dialog.addEventListener('cancel',e=>{e.preventDefault();dismiss()});
 const h=el('header',dialog,'amb-header');const badge=el('span',h,'amb-title-icon');art(badge,'','mail-unread');const l=el('div',h,'amb-title');const title=el('h2',l,'','邮箱');title.id='ambTitle';el('small',l,'','美塔忒隆通信终端');art(h,'amb-orbit','mail-orbit');
 const close=button(h,'amb-close',undefined,dismiss);close.autofocus=true;close.setAttribute('aria-label','关闭邮箱');art(close,'','close-icon');
 const panes=el('div',dialog,'amb-panes');const inbox=el('section',panes,'amb-inbox');inbox.setAttribute('aria-label','邮箱列表');const tabs=el('div',inbox,'amb-tabs');
 function setMode(mode){if(state.mode!==mode){state.mode=mode;state.selected=null;ui.rows.scrollTop=0;render()}}
 ui.all=button(tabs,'amb-tab','全部邮件',()=>setMode('all'));ui.unread=button(tabs,'amb-tab',undefined,()=>setMode('unread'));el('span',ui.unread,'','未读');ui.count=el('span',ui.unread,'amb-count');ui.total=el('span',tabs,'amb-total');
 ui.rows=el('div',inbox,'amb-rows');const reading=el('section',panes,'amb-reading');reading.setAttribute('aria-label','邮件正文');ui.detail=el('div',reading,'amb-detail');ui.detail.tabIndex=-1;
 const foot=el('footer',reading,'amb-footer');ui.hint=el('span',foot,'amb-hint');const all=ui.claimAll=button(foot,'amb-secondary','全部领取',()=>claimMessages(state,true));all.disabled=true;all.setAttribute('aria-describedby','ambClaimStatus');const claim=ui.claim=button(foot,'amb-primary',undefined,()=>claimMessages(state));claim.disabled=true;claim.setAttribute('aria-describedby','ambClaimStatus');art(claim,'','gift-icon');el('span',claim,'','领取附件');ui.hint.id='ambClaimStatus';
 dialog.showModal();if(state.messages.length){state.selected=state.messages[0].id;mark(state.selected)}render();if(source===undefined)void syncSupply(state);return true
}
window.addEventListener('astral-account-change',dismiss);
window.AstralMailbox=Object.freeze({open,back:dismiss,unreadCount:()=>unread(builtin,read)});
})();

