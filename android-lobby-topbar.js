(()=>{'use strict';
const base='assets/lobby-topbar/',top=document.querySelector('#lobby .top'),choose=document.getElementById('choose'),settings=document.getElementById('settings');if(!top||!choose||!settings)return;
function el(tag,parent,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;parent.append(e);return e}
function setArt(node,file){const image=new Image();const src=base+file+'.png';image.onload=()=>{node.style.setProperty('--at-art','url("'+src+'")');node.classList.add('at-art-ready')};image.src=src}
top.classList.add('astral-topbar');top.replaceChildren();
const identity=el('button',top,'at-identity');
identity.type='button';
identity.onclick=()=>window.AstralAccountUI?.open();
const level=el('span',identity,'at-level');
const nickname=el('span',identity,'at-name');
const xp=el('span',identity,'at-xp');
const bar=el('i',xp);
const permission={player:1,tester:3,admin:4,owner:5};
function paintAccount(){
 const a=window.AstralAccountUI?.state()?.account;
 const rank=a?.level??permission[a?.authority]??'—';
 const current=a?.experience,limit=a?.next_level_experience;
 const known=Number.isSafeInteger(current)&&current>=0&&Number.isSafeInteger(limit)&&limit>0;
 level.textContent='Lv. '+rank;
 nickname.textContent=a?.nickname||'访客';
 bar.style.width=(known?Math.min(100,current/limit*100):0)+'%';
 const description=known?'经验 '+current+' / '+limit:'经验未同步';
 identity.setAttribute('aria-label',nickname.textContent+'，'+(a?.level?'等级':'权限等级')+rank+'，'+description+'，打开账号');
}
window.addEventListener('astral-account-change',paintAccount);paintAccount();

function valueText(v){if(typeof v==='number'&&(!Number.isSafeInteger(v)||v<0))return '—';const s=String(v??'');if(!/^\d+$/.test(s))return '—';return s.replace(/^0+(?=\d)/,'').replace(/\B(?=(\d{3})+(?!\d))/g,',')}
function compactText(v){const s=v.replace(/,/g,'');if(!/^\d+$/.test(s)||s.length<5)return v;const group=Math.floor((s.length-1)/4);const suffix=['','万','亿','万亿','亿亿'][group];if(!suffix)return s[0]+'.'+s.slice(1,3)+'e'+(s.length-1);const cut=s.length-group*4;const frac=s.slice(cut,cut+2).replace(/0+$/,'');return s.slice(0,cut)+(frac?'.'+frac:'')+suffix}
const values=new Map();
function fit(node){const exact=values.get(node);if(exact===undefined||!node.clientWidth)return;node.textContent=exact;node.style.setProperty('--at-size','1em');for(const size of ['1em','.91em','.80em','.72em']){node.style.setProperty('--at-size',size);if(node.scrollWidth<=node.clientWidth+1)return}node.textContent=compactText(exact);if(node.scrollWidth>node.clientWidth+1)node.style.setProperty('--at-size','.65em')}
function paint(node,v){const exact=valueText(v);values.set(node,exact);node.title=exact;node.setAttribute('aria-label',exact==='—'?'未同步':exact);node.textContent=exact;fit(node)}
let fitFrame=0;
function fitAll(){for(const node of values.keys())fit(node)}
function scheduleFit(){if(fitFrame)return;fitFrame=requestAnimationFrame(()=>{fitFrame=0;fitAll()})}
function resource(label,icon){const panel=el('div',top,'at-resource');panel.setAttribute('aria-label',label);if(icon){const im=el('img',panel);im.src='assets/currency/'+icon+'.png';im.alt='';}else el('span',panel,'at-label',label);const value=el('span',panel,'at-value','—');if(icon){panel.tabIndex=0;panel.setAttribute('role','button');const details=()=>window.AstralWallet?.open();panel.onclick=details;panel.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();details()}}}return {panel,value}}
const inmana=resource('因玛那','inmana'),starstone=resource('星石','starstone');
el('span',starstone.panel,'at-plus','+').setAttribute('aria-hidden','true');
function refresh(){paintAccount();scheduleFit()}
function paintWallet(balances){
 for(const [key,row,label] of [['inmana',inmana,'因玛那'],['starstone',starstone,'星石']]){
  const amount=balances?.[key]??null;
  paint(row.value,amount);row.panel.setAttribute('aria-label',label+'，'+(amount===null?'余额未同步':valueText(amount))+'，打开星界钱包');
 }
}
if(window.AstralWallet)window.AstralWallet.subscribe(paintWallet);else paintWallet(null);
const actions=el('div',top,'at-actions');actions.append(choose);choose.textContent='🔁';setArt(choose,'switch');
const mail=el('button',actions,'top-art','✉');mail.id='astralOpenMailbox';mail.type='button';
const mailDot=el('i',mail,'astral-mail-top-dot');mailDot.setAttribute('aria-hidden','true');
function paintMail(){const n=window.AstralMailbox?.unreadCount()||0;mailDot.hidden=!n;mail.setAttribute('aria-label',n?'邮箱，'+n+' 封未读':'邮箱')}
mail.onclick=()=>{if(!window.AstralMailbox?.open())window.AstralMessage.notice('暂时无法打开邮箱。',{title:'邮箱'})};setArt(mail,'mail');paintMail();window.addEventListener('astral-mailbox-change',paintMail);
actions.append(settings);setArt(settings,'settings');
for(const b of [choose,mail,settings]){let pressed=false;const clear=()=>{pressed=false;b.classList.remove('at-bounce')};b.addEventListener('pointerdown',e=>{if(!e.isPrimary||e.button!==0)return;clear();pressed=true});b.addEventListener('pointerup',()=>{if(!pressed)return;pressed=false;b.classList.add('at-bounce')});for(const ev of ['pointercancel','pointerleave','lostpointercapture','blur'])b.addEventListener(ev,clear);b.addEventListener('animationend',e=>{if(e.animationName==='astralTopBounce')b.classList.remove('at-bounce')})}
window.AstralLobbyTopbar=Object.freeze({refresh});refresh();window.addEventListener('storage',()=>refresh());window.addEventListener('focus',()=>{refresh();fitAll()});window.addEventListener('resize',scheduleFit);if(typeof ResizeObserver==='function'){const ro=new ResizeObserver(scheduleFit);ro.observe(top)}if(document.fonts){document.fonts.ready.then(scheduleFit);document.fonts.addEventListener('loadingdone',scheduleFit)}document.addEventListener('visibilitychange',()=>{if(!document.hidden){refresh();fitAll()}});
})();
