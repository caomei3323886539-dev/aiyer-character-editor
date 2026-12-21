(()=>{'use strict';
const C={inmana:'因玛那',starstone:'星石'},R={award:'获得',spend:'消耗',adjustment:'调整'};
let scene=null,uid=null,revision=0,phase='guest',snapshot=null,pending=false,loadedAt=0;
const listeners=new Set();
const getAccount=()=>window.AstralAccountUI?.state()?.account;
const fmt=n=>n.replace(/\B(?=(\d{3})+(?!\d))/g,',');
const create=(p,tag,txt,cls)=>{const n=document.createElement(tag);if(txt)n.textContent=txt;if(cls)n.className=cls;p.append(n);return n};
function publish(){for(const f of listeners)f(snapshot?.balances||null);render()}
function syncAccount(){
 const id=getAccount()?.user_id||null;
 if(id===uid)return false;
 uid=id;revision++;snapshot=null;pending=false;loadedAt=0;phase=id?'loading':'guest';publish();
 if(id)refresh();return true;
}
async function refresh({force=true}={}){
 if(syncAccount()||!uid||pending||(!force&&Date.now()-loadedAt<10000))return;
 const expected=uid,req=++revision;
 pending=true;phase='loading';publish();
 let response;try{response=await window.AstralAccountUI.readWallet()}catch{}
 if(req!==revision||expected!==getAccount()?.user_id)return;
 pending=false;
 if(response?.state==='ready'){snapshot=response.wallet;loadedAt=Date.now();phase='ready'}
 else phase='unavailable';
 publish();
}
function back(){if(!scene?.open)return false;scene.close();return true}
function render(){
 if(!scene?.open)return;
 const root=scene.querySelector('.aw-content'),buttons=scene.querySelector('.aw-actions');
 root.replaceChildren();buttons.replaceChildren();
 const cards=create(root,'div',null,'aw-cards');
 for(const [key,title] of Object.entries(C)){
  const card=create(cards,'section',null,'aw-card');
  const img=create(card,'img');img.src='assets/currency/'+key+'.png';img.alt='';
  const c=create(card,'div');create(c,'h3',title);create(c,'strong',snapshot?fmt(snapshot.balances[key]):'—');
 }
 const note=create(root,'p',({guest:'登录后查看自己的余额与明细。',loading:'正在同步余额…',unavailable:snapshot?'暂未刷新，显示上次同步的余额。':'余额暂未同步。请检查网络后重试。',ready:'余额以服务器记录为准。'})[phase],'aw-note');
 note.setAttribute('role','status');
 if(snapshot){
  const heading=create(root,'div',null,'aw-ledger');
  create(heading,'h3','收支明细');
  const entries=create(root,'ul',null,'aw-entries');
  const showDirection=key=>{
   scene.dataset.direction=key;
   for(const button of heading.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.direction===key));
   for(const row of entries.children)row.hidden=!!key&&row.dataset.direction!==key;
   empty.hidden=Array.from(entries.children).some(row=>!row.hidden);
  };
  for(const [key,label] of [['','全部'],['credit','获得'],['debit','消耗']]){
   const button=create(heading,'button',label);
   button.type='button';button.dataset.direction=key;button.onclick=()=>showDirection(key);
  }
  for(const e of snapshot.entries){
   const row=create(entries,'li');row.dataset.direction=e.delta.startsWith('-')?'debit':'credit';create(row,'span',C[e.currency]+' · '+R[e.reason]);
   const time=create(row,'time',new Date(e.createdAt).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}));time.dateTime=e.createdAt;
   create(row,'strong',(e.delta[0]==='-'?'':'+')+fmt(e.delta));
  }
  const empty=create(root,'p','暂无收支记录。','aw-empty');
  showDirection(scene.dataset.direction||'');
 }
 const b=create(buttons,'button',uid?'刷新':'登录','aw-secondary');b.type='button';b.disabled=pending;b.onclick=uid?refresh:()=>{back();window.AstralAccountUI?.open()};
 const x=create(buttons,'button','关闭');x.type='button';x.onclick=back;
}
function open(){
 if(!scene){
  scene=create(document.body,'dialog',null,'astral-wallet');
  scene.setAttribute('aria-labelledby','aw-title');
  const header=create(scene,'header');const h=create(header,'h2','星界钱包');h.id='aw-title';
  create(scene,'main',null,'aw-content');create(scene,'footer',null,'aw-actions');
  scene.addEventListener('cancel',e=>{e.preventDefault();back()});
 }
 if(!scene.open)scene.showModal();render();refresh();
}
window.addEventListener('astral-account-change',syncAccount);
window.AstralWallet=Object.freeze({open,back,refresh,readStarstone:()=>snapshot?.balances?.starstone??null,subscribe(f){listeners.add(f);f(snapshot?.balances||null);return ()=>listeners.delete(f)}});
syncAccount();
})();
