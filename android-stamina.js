(()=> {
'use strict';
const supplementIcons=['basic','intermediate','advanced'];
function supplementIcon(tier){
 const name=supplementIcons[tier-1];
 return name?'assets/stamina/supplements/'+name+'.png':null;
}
const controls=new Set();
let owner=null,data=null,receivedAt=0,dialog,body,busy=false,generation=0,timer,retry=null,error='';
const api=()=>window.AstralAccountUI;
const user=()=>api()?.state()?.account?.user_id??null;

function node(tag,parent,text,cls){
 const el=document.createElement(tag);
 if(text)el.textContent=text;
 if(cls)el.className=cls;
 parent.append(el);
 return el;
}
function button(parent,label,action,disabled=false){
 const el=node('button',parent,label,'at-aal-action');
 el.type='button';
 el.disabled=disabled;
 el.onclick=action;
 return el;
}
function back(){
 if(!dialog?.open)return false;
 dialog.close();
 return true;
}
function mount(parent,activate=open){
 const el=node('button',parent,'','four-button astral-hud-currency sta-hud');
 el.type='button';
 const label=node('span',el,'','four-value');
 const control={el,label};
 controls.add(control);
 el.onclick=activate;
 paint();
 return ()=>controls.delete(control);
}
function paint(){
 for(const item of controls){
  const {el,label}=item;
  if(!el.isConnected&&item.connected){controls.delete(item);continue}
  if(el.isConnected)item.connected=true;
  label.textContent=data?data.amount+' / 240':'未同步 / 240';
  el.setAttribute('aria-label','星界活力 '+label.textContent);
 }
}
function render(){
 paint();
 if(!dialog?.open)return;
 body.replaceChildren();
 if(error)node('p',body,error,'sta-error').setAttribute('role','status');
 if(!owner){node('p',body,'登录后可查看星界活力。');return}
 if(!data){
  if(busy)node('p',body,'正在同步…');
  else button(body,'重试',()=>void sync());
  return;
 }
 node('p',body,'体力 '+data.amount+' / 240　储备 '+data.reserve+' / 720');
 node('p',body,'北京时间 04:00 重置 · 12:00 / 18:00 开放补给');
 if(data.pendingLevelRefills)node('p',body,'待发放升级体力 '+(data.pendingLevelRefills*60)+' 点，腾出空间后自动发放。');
 if(data.held)node('p',body,'战斗已预留 '+data.held+' 点');
 const next=node('p',body);
 next.dataset.staTimer='';
 tickCountdown();
 const actions=node('div',body,'','sta-actions');
 button(actions,'午间补给 +60',()=>void sync('noon'),busy||!data.noonAvailable||data.amount+60>999);
 button(actions,'晚间补给 +60',()=>void sync('evening'),busy||!data.eveningAvailable||data.amount+60>999);
 const quantity=Math.min(data.reserve,999-data.amount);
 button(actions,'提取储备'+(quantity?' +'+quantity:''),()=>void sync('withdraw',quantity),busy||!quantity);
 const supplements=node('div',body,'','sta-actions');
 for(const item of data.supplements){
  const use=button(supplements,item.name+' ×'+item.amount+' · +'+item.restore,
   ()=>void sync('supplement',item.tier),busy||!item.amount||data.amount+item.restore>999);
  const img=document.createElement('img');
  img.className='sta-supplement-icon';
  img.alt='';
  img.addEventListener('error',()=>img.remove(),{once:true});
  img.src=supplementIcon(item.tier);
  use.prepend(img);
 }
 const buyLabel=data.nextPrice===null?'今日购买次数已用完':'购买 +120 · '+data.nextPrice+' 星石';
 const buy=button(actions,buyLabel,()=>void sync('purchase',data.nextPrice),busy||data.nextPrice===null||data.amount+120>999);
 if(data.nextPrice!==null){
  buy.onclick=()=>{
   buy.disabled=true;
   const confirmation=node('div',body,'','sta-actions');
   node('p',confirmation,'确认消耗 '+data.nextPrice+' 星石？');
   button(confirmation,'确认购买',()=>void sync('purchase',data.nextPrice));
   button(confirmation,'取消',render);
  };
 }
}
function tickCountdown(){
 const label=body?.querySelector('[data-sta-timer]');
 if(!label||!data)return;
 const seconds=data.nextAt?Math.max(0,Math.ceil((Date.parse(data.nextAt)-Date.parse(data.serverAt)-(Date.now()-receivedAt))/1000)):null;
 const kind=data.amount<240?'下次恢复':'下次储备';
 label.textContent=seconds===null?'储备已满':kind+' '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
}
async function sync(action='read',quantity=null){
 if(!owner||owner!==user()||busy)return;
 const stamp=generation;
 let requestId=null;
 if(action!=='read'){
  requestId=retry?.action===action&&retry.quantity===quantity?retry.requestId:crypto.randomUUID();
  retry={action,quantity,requestId};
 }
 busy=true;error='';render();
 try{
  const next=await api().stamina(action,requestId,quantity);
  if(stamp!==generation||owner!==user())return;
  data=next;
  receivedAt=Date.now();
  if(action!=='read')retry=null;
  if(action==='purchase')void window.AstralWallet?.refresh();
 }catch(e){
  if(stamp!==generation)return;
  if(e?.status>=400&&e.status<500)retry=null;
  error=action==='read'?'星界活力暂未同步。':'未能确认操作，请刷新后重试。';
 }finally{
  if(stamp===generation){busy=false;render()}
 }
}
function open(){
 if(!dialog){
  dialog=node('dialog',document.body,'','at-aal sta-dialog');
  const title=node('h2',dialog,'星界活力');
  title.id='staTitle';
  dialog.setAttribute('aria-labelledby',title.id);
  const close=button(dialog,'关闭',back);
  close.className='at-aal-close';
  body=node('div',dialog);
  dialog.addEventListener('close',()=>clearInterval(timer));
 }
 if(dialog.open)return;
 dialog.showModal();
 render();
 void sync();
 timer=setInterval(()=>{
  tickCountdown();
  if(data?.nextAt&&!error&&Date.now()-receivedAt>=Date.parse(data.nextAt)-Date.parse(data.serverAt))void sync();
 },1000);
}
function accountChanged(){
 const id=user();
 if(id===owner)return;
 owner=id;
 generation++;
 data=null;
 retry=null;
 busy=false;
 error='';
 render();
 if(owner)void sync();
}
function warm(){if(!data||error||Date.now()-receivedAt>=10000)void sync()}
window.addEventListener('focus',warm);
window.addEventListener('astral-account-change',accountChanged);
window.AstralStamina=Object.freeze({mount,open,back,refresh:()=>sync(),warm,supplementIcon});
accountChanged();
})();
