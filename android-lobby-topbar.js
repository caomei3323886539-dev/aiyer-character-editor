(()=>{'use strict';
const base='assets/shared-ui/hud-',top=document.querySelector('#lobby .top'),settings=document.getElementById('settings');if(!top||!settings)return;
function el(tag,parent,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;parent.append(e);return e}
function setArt(node,file){const image=new Image();image.alt='';image.className='four-icon';image.src=file==='mail'?'assets/ui-master/icons/icon-mail.png':file==='settings'?'assets/ui-master/icons/icon-settings.png':base+file+'.png';image.onload=()=>{for(const child of [...node.childNodes])if(child.nodeType===3)child.remove();node.prepend(image)}}
top.classList.add('astral-topbar');top.replaceChildren();
const identity=el('button',top,'at-identity');
identity.type='button';
identity.setAttribute('aria-haspopup','dialog');
const level=el('span',identity,'at-level');
const nickname=el('span',identity,'at-name');
const xp=el('span',identity,'at-xp');
const bar=el('i',xp);
const xpText=el('span',identity,'at-xp-text');
xp.setAttribute('aria-hidden','true');
const dialog=window.AstralProfile.dialog;
const rewards=window.AstralProfile.rewards;
const summary=el('p',rewards,'');
summary.setAttribute('role','status');
const claim=el('button',rewards,'at-aal-action','领取累计升级货币');
claim.type='button';
claim.hidden=true;
claim.onclick=async()=>{
 claim.disabled=true;
 try{
  await window.AstralAccountUI.accountLevel('claim');
  await syncAccountLevel();
  void window.AstralWallet?.refresh();
 }catch{summary.textContent='领取失败，请重试。'}
 finally{claim.disabled=false}
};
const milestones=el('ol',rewards,'at-aal-milestones');
let progress=null, rules=null, requestId=0, status='',levelOwner=null,levelPending=null,levelLoadedAt=0;
function paintAccount(){
 const a=window.AstralAccountUI?.state()?.account;
 const rank=progress?.level??'—';
 const max=progress?.level===42;
 const current=progress?progress.xp-progress.levelStartXp:0;
 const limit=progress&&!max?progress.nextLevelXp-progress.levelStartXp:0;
 const percent=max?100:limit?current/limit*100:0;
 level.textContent='Lv. '+rank;
 nickname.textContent=a?.nickname||'访客';
 bar.style.setProperty('--progress',percent+'%');
 xpText.textContent=max?'已满级':limit?valueText(current)+' / '+valueText(limit):'— / —';
 xp.classList.toggle('at-xp-filled',percent>0);
 identity.setAttribute('aria-label',nickname.textContent+'，权限等级 '+rank+'，打开个人档案');
 const uid=String(a?.uid??'');
 if(uid)dialog.dataset.profileUid='UID '+uid;else delete dialog.dataset.profileUid;
 claim.hidden=!progress||!Array.isArray(progress.rewardClaims)||progress.rewardClaims.length>=progress.level-1;
 window.AstralProfile?.updateLevel(rank,xpText.textContent,percent,!claim.hidden);
 const stage=rules?.levels[rank-1]?.stage;
 summary.textContent=progress?'Lv. '+rank+(stage?' · '+stage:'')+'　累计 '+valueText(progress.xp)+' EXP'+
   (max?' · 已满级':' · 距升级 '+valueText(limit-current)+' EXP'):status;
}
function syncAccountLevel({force=true}={}){
 const account=window.AstralAccountUI;
 const id=account?.state()?.account?.user_id||null;
 if(id!==levelOwner){
  levelOwner=id;++requestId;progress=null;levelPending=null;levelLoadedAt=0;
 }
 if(!id){status='登录后可查看账号权限等级。';paintAccount();return Promise.resolve()}
 if(levelPending)return levelPending;
 if(!force&&progress&&Date.now()-levelLoadedAt<10000)return Promise.resolve();
 const stamp=++requestId;
 status='正在同步权限等级…';paintAccount();
 levelPending=(async()=>{
  try{
   const result=await account.accountLevel();
   if(stamp!==requestId||account.state()?.account?.user_id!==id)return;
   progress=result;levelLoadedAt=Date.now();
  }catch{if(stamp===requestId)status='权限等级暂未同步，联网后自动重试。'}
  finally{if(stamp===requestId){levelPending=null;paintAccount()}}
 })();
 return levelPending;
}

identity.onclick=async()=>{
 void window.AstralProfile.open();
 void syncAccountLevel();
 if(rules)return;
 try{
  const response=await fetch('assets/aal/progression-v1.json');
  if(!response.ok)throw Error('AAL rules unavailable');
  rules=await response.json();
  const cards=rules.levels.filter(row=>row.milestone!=='—');
  milestones.replaceChildren();

  for(const row of cards){
   const item=el('li',milestones);
   el('strong',item,'','Lv. '+row.level);
   el('span',item,'',row.milestone);
  }
  paintAccount();
 }catch{el('li',milestones,'','阶段配置暂不可用。')}
};
window.AstralAccountLevel=Object.freeze({
 refresh:syncAccountLevel,
 allows(section){
  const minimum={'讨伐':3,'招募':4,'背包':5,'契约物':12}[section];
  const account=window.AstralAccountUI?.state()?.account;
  if(!minimum||!account||account.internalTester===true)return true;
  if(progress?.level>=minimum)return true;
  window.AstralMessage.notice(progress?'权限等级达到 Lv. '+minimum+' 后开放。':'权限等级暂未同步，请稍后重试。',{title:section});
  if(!progress)void syncAccountLevel();
  return false;
 }
});
window.addEventListener('astral-account-change',()=>void syncAccountLevel({force:false}));
void syncAccountLevel();

function valueText(v){if(typeof v==='number'&&(!Number.isSafeInteger(v)||v<0))return '—';const s=String(v??'');if(!/^\d+$/.test(s))return '—';return s.replace(/^0+(?=\d)/,'').replace(/\B(?=(\d{3})+(?!\d))/g,',')}
function compactText(v){const s=v.replace(/,/g,'');if(!/^\d+$/.test(s)||s.length<5)return v;const group=Math.floor((s.length-1)/4);const suffix=['','万','亿','万亿','亿亿'][group];if(!suffix)return s[0]+'.'+s.slice(1,3)+'e'+(s.length-1);const cut=s.length-group*4;const frac=s.slice(cut,cut+2).replace(/0+$/,'');return s.slice(0,cut)+(frac?'.'+frac:'')+suffix}
const values=new Map();
function fit(node){const exact=values.get(node);if(exact===undefined||!node.clientWidth)return;node.textContent=exact;node.style.setProperty('--at-size','1em');for(const size of ['1em','.91em','.80em','.72em']){node.style.setProperty('--at-size',size);if(node.scrollWidth<=node.clientWidth+1)return}node.textContent=compactText(exact);if(node.scrollWidth>node.clientWidth+1)node.style.setProperty('--at-size','.65em')}
function paint(node,v){const exact=valueText(v);const shown=exact==='—'?'未同步':exact;values.set(node,shown);node.title=shown;node.setAttribute('aria-label',exact==='—'?'未同步':exact);node.textContent=shown;fit(node)}
let fitFrame=0;
function fitAll(){for(const node of values.keys())fit(node)}
function scheduleFit(){if(fitFrame)return;fitFrame=requestAnimationFrame(()=>{fitFrame=0;fitAll()})}
function resource(label,icon){const panel=el('button',top,'at-resource four-button astral-hud-currency');panel.type='button';panel.setAttribute('aria-label',label);panel.dataset.wallet=icon;const value=el('span',panel,'at-value','—');panel.onclick=()=>window.AstralWallet?.open();return {panel,value}}
window.AstralStamina?.mount(top);
const inmana=resource('因玛那','inmana'),starstone=resource('星石','starstone');

function refresh(){paintAccount();scheduleFit()}
function paintWallet(balances){
 for(const [key,row,label] of [['inmana',inmana,'因玛那'],['starstone',starstone,'星石']]){
  const amount=balances?.[key]??null;
  paint(row.value,amount);row.panel.setAttribute('aria-label',label+'，'+(amount===null?'余额未同步':valueText(amount))+'，打开星界钱包');
 }
}
if(window.AstralWallet)window.AstralWallet.subscribe(paintWallet);else paintWallet(null);
const actions=el('div',top,'at-actions');
const mail=el('button',actions,'top-art','✉');mail.id='astralOpenMailbox';mail.type='button';
const mailDot=el('i',mail,'astral-mail-top-dot');mailDot.setAttribute('aria-hidden','true');
function paintMail(){const n=window.AstralMailbox?.unreadCount()||0;mailDot.hidden=!n;mail.setAttribute('aria-label',n?'邮箱，'+n+' 封未读':'邮箱')}
mail.onclick=()=>{if(!window.AstralMailbox?.open())window.AstralMessage.notice('暂时无法打开邮箱。',{title:'邮箱'})};setArt(mail,'mail');paintMail();window.addEventListener('astral-mailbox-change',paintMail);
const switchBoard=el('button',actions,'top-art','↻');
switchBoard.id='astralLobbySwitchCharacter';switchBoard.type='button';
switchBoard.setAttribute('aria-label','切换角色');
switchBoard.onclick=()=>window.AstralLobbyBoard?.open();
setArt(switchBoard,'switch');
actions.prepend(switchBoard);
actions.append(settings);setArt(settings,'settings');
window.AstralLobbyMemorial?.mount(top);
for(const b of [mail,switchBoard,settings])b.classList.add('four-button');
for(const b of [mail,switchBoard,settings]){let pressed=false;const clear=()=>{pressed=false;b.classList.remove('at-bounce')};b.addEventListener('pointerdown',e=>{if(!e.isPrimary||e.button!==0)return;clear();pressed=true});b.addEventListener('pointerup',()=>{if(!pressed)return;pressed=false;b.classList.add('at-bounce')});for(const ev of ['pointercancel','pointerleave','lostpointercapture','blur'])b.addEventListener(ev,clear);b.addEventListener('animationend',e=>{if(e.animationName==='astralTopBounce')b.classList.remove('at-bounce')})}
function warm(force=false){
 void syncAccountLevel({force});
 void window.AstralWallet?.refresh({force});
 if(force)void window.AstralStamina?.refresh();
 else window.AstralStamina?.warm();
}
window.addEventListener('online',()=>warm(true));
window.addEventListener('focus',()=>warm());
document.addEventListener('visibilitychange',()=>{if(!document.hidden)warm()});
window.AstralLobbyTopbar=Object.freeze({refresh,warm});refresh();window.addEventListener('storage',()=>refresh());window.addEventListener('focus',()=>{refresh();fitAll()});window.addEventListener('resize',scheduleFit);if(typeof ResizeObserver==='function'){const ro=new ResizeObserver(scheduleFit);ro.observe(top)}if(document.fonts){document.fonts.ready.then(scheduleFit);document.fonts.addEventListener('loadingdone',scheduleFit)}document.addEventListener('visibilitychange',()=>{if(!document.hidden){refresh();fitAll()}});
})();
