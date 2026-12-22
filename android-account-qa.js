(()=>{'use strict';
const api=window.AstralAccountClient?.create({vault:window.AstralAccountVault});if(!api)return;
const msg={INVALID_EMAIL:'请输入有效邮箱。',INVALID_PASSWORD:'密码无效；注册至少需要8个字符。',INVALID_CREDENTIALS:'邮箱或密码不正确。',EMAIL_NOT_CONFIRMED:'请先完成邮箱验证。',EMAIL_DELIVERY_RESTRICTED:'认证邮件发送受项目配置限制，请联系管理员。',RATE_LIMITED:'请求过于频繁，请稍后再试。',NETWORK_ERROR:'无法连接星界服务器，离线档案仍可使用。',ACCOUNT_INACTIVE:'该账号当前不可用。',VERIFIED_ACCOUNT_REQUIRED:'请使用已验证的正式邮箱账号。',INVALID_NICKNAME:'昵称需为1至40个字符。',INVALID_SESSION:'会话已失效，请重新登录。',REQUEST_FAILED:'账号服务暂不可用，请重试。',LOGOUT_FIRST:'请先退出当前账号。',ORIGIN_DENIED:'当前客户端来源未获许可。'};
let dialog=null,busy=false,notice='',tab='login',titleEntry=false,titleStarted=false;
function node(tag,parent,text,cls){const x=document.createElement(tag);if(text!=null)x.textContent=text;if(cls)x.className=cls;if(parent)parent.append(x);return x}
function button(parent,label,fn){const x=node('button',parent,label,'aa-button');x.type='button';x.addEventListener('click',fn);return x}
let loginBanner;
let loginBannerTimer;
function showLoginSuccess(){
 if(!loginBanner){
  loginBanner=node('div',document.body,null,'aa-login-banner');
  loginBanner.setAttribute('role','status');
  const icon=node('span',loginBanner,'✓','aa-login-check');
  icon.setAttribute('aria-hidden','true');
  node('span',loginBanner,'账号登录成功');
 }
 clearTimeout(loginBannerTimer);
 loginBanner.hidden=false;
 loginBanner.classList.remove('aa-login-banner-visible');
 void loginBanner.offsetWidth;
 loginBanner.classList.add('aa-login-banner-visible');
 loginBannerTimer=setTimeout(()=>{loginBanner.hidden=true},3600);
}
function announce(){
 const state=api.state();
 const entry=document.querySelector('#launchTitle .aa-title-entry');
 if(entry){
  entry.dataset.signedIn=String(state.mode==='account');
  entry.setAttribute('aria-label',state.mode==='account'?'打开账号，当前已登录':'打开账号');
 }
 window.dispatchEvent(new CustomEvent('astral-account-change',{detail:state}));
 if(state.account?.user_id)void api.commissions().then(()=>window.AstralAccountLevel?.refresh()).catch(()=>{});
}
function close(){if(!dialog||!dialog.open)return false;if(busy)return true;dialog.close();dialog.remove();dialog=null;notice='';titleEntry=false;return true}
function input(parent,label,type,autocomplete){const l=node('label',parent,label,'aa-label');const x=node('input',l);x.type=type;x.autocomplete=autocomplete;x.required=true;x.maxLength=type==='email'?254:128;return x}
// Use the confirmed public game UID, never the account UUID or stored credentials.
function syncPlayerUid(){
 const view=document.getElementById('astralPlayerUid');
 if(!view)return;
 const state=window.AstralAccountUI?.state();
 const uid=state?.account?.uid;
 const valid=state?.mode==='account'&&Number.isSafeInteger(uid)&&uid>=10000001;
 view.textContent=valid?'UID: '+uid:'';
 view.hidden=!valid;
}
window.addEventListener('astral-account-change',syncPlayerUid);
window.addEventListener('pageshow',syncPlayerUid);
function safelyGuest(){return api.state().mode==='guest'}
function renderTitleLogin(){
  dialog.id='astralAccount';
  dialog.setAttribute('aria-labelledby','accountHeading');
  dialog.innerHTML = `
    <header><h2 id="accountHeading"></h2><small></small><button aria-label="关闭">×</button></header>
    <form>
      <label><img class="aa-icon" src="assets/shared-ui/icon-user.png" alt="" aria-hidden="true">
        <input type="email" name="email" autocomplete="username" placeholder="请输入账号（邮箱）" aria-label="邮箱账号" required></label>
      <label><img class="aa-icon" src="assets/shared-ui/icon-lock.png" alt="" aria-hidden="true">
        <input type="password" name="password" placeholder="请输入密码" aria-label="密码" required>
        <button type="button" aria-label="显示密码" aria-pressed="false"><img class="aa-icon aa-eye" src="assets/shared-ui/icon-eye-off.png" alt="" aria-hidden="true"></button></label>
      <div class="account-options"><label><input type="checkbox" name="remember">在此设备自动登录</label>
        <button type="button" data-mode="recover">忘记密码？</button></div>
      <output class="aa-status" role="status"></output>
      <button class="primary" type="submit"></button>
      <div class="account-links"><button type="button" data-mode="signup">注册账号</button>
        <button type="button" data-mode="login">返回登录</button>
        <button type="button" class="local">游客进入</button></div>
    </form>`;

  const find = selector => dialog.querySelector(selector);
  const form = find('form');
  const {email,password,remember} = form.elements;
  const signup = tab==='signup';
  const recover = tab==='recover';
  find('h2').textContent = signup?'注册账号':recover?'找回密码':'账号登录';
  find('small').textContent = signup?'SIGN UP':recover?'RECOVERY':'LOGIN';
  find('header button').onclick = close;
  find('.primary').textContent = signup?'注册并验证邮箱':recover?'发送重置邮件':'登录';
  find('.account-options').hidden = tab!=='login';
  find('[data-mode=signup]').hidden = tab!=='login';
  find('[data-mode=login]').hidden = tab==='login';
  find('output').textContent = notice;
  remember.checked = true;
  remember.setAttribute('aria-label','在此设备自动登录');
  password.parentElement.hidden = password.disabled = recover;
  password.autocomplete = signup?'new-password':'current-password';
  if(signup)password.minLength=8;
  password.maxLength=128;
  email.maxLength=254;
  const eye = find('[aria-pressed]');
  eye.onclick = () => {
    const show = password.type==='password';
    password.type = show?'text':'password';
    eye.setAttribute('aria-pressed',String(show));
    eye.setAttribute('aria-label',show?'隐藏密码':'显示密码');
    const eyeIcon=eye.querySelector('.aa-eye');
    if(eyeIcon)eyeIcon.src=show?'assets/shared-ui/icon-eye.png':'assets/shared-ui/icon-eye-off.png';
  };
  dialog.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{
    tab=b.dataset.mode;notice='';render();
    dialog.querySelector('[name=email]').value=email.value;
  });
  find('.local').onclick=()=>{
    if(busy)return;
    close();document.getElementById('launchEnter')?.click();
  };
  form.onsubmit=e=>{
    e.preventDefault();
    const em=email.value,pw=password.value;
    password.value='';
    if(recover)run(()=>api.recover(em),'请查看邮箱并按重置邮件提示操作。');
    else if(signup)run(()=>api.signup(em,pw),'注册请求已处理，请检查验证邮件，验证后返回登录。');
    else run(()=>api.login(em,pw,remember.checked),'认证成功。');
  };
}
function render(){
 if(!dialog)return;
 if(titleEntry&&safelyGuest())return renderTitleLogin();
 dialog.removeAttribute('id');dialog.removeAttribute('aria-labelledby');
 dialog.replaceChildren();const header=node('header',dialog,null,'aa-header');node('strong',header,titleEntry&&safelyGuest()?'登录星界账号':'星界账号');const quit=button(header,'关闭',close);quit.disabled=busy;
 const body=node('div',dialog,null,'aa-body'),s=api.state();

 if(s.mode==='account'){
  node('h2',body,s.account.nickname);
  if(s.account.internalTester)node('p',body,'内部测试资格已启用');
  const uid=node('p',body,'UID '+s.account.uid,'aa-uid');
  uid.tabIndex=0;
  if(navigator.clipboard)button(body,'复制 UID',()=>run(async()=>{
   await navigator.clipboard.writeText(String(s.account.uid));
   return 'UID 已复制。';
  }));
  button(body,'退出登录',()=>run(async()=>{
   const actor=api.state().account?.user_id;
   const x=await api.logout();
   try{if(actor)window.AstralAccountClient?.clearOwnedRosterSnapshot?.(actor)}catch{}
   return x.savedCleared===false?'已退出当前会话；设备的自动登录凭证未能清除，请重试。':x.revoked?'已退出登录。':'已清除设备登录凭证；服务器会话撤销未确认。';
  }));
 }else if(s.mode==='provision'){
  node('h2',body,'建立星界身份');node('p',body,'认证成功，请设定昵称，服务器将分配唯一 UID。');
  const form=node('form',body),nick=input(form,'昵称','text','nickname');nick.maxLength=40;const submit=node('button',form,'建立账号','aa-button aa-primary');submit.type='submit';form.onsubmit=e=>{e.preventDefault();run(()=>api.provision(nick.value),'账号已建立。')};
  button(body,'退出当前认证',()=>run(()=>api.logout(),'已清除本地会话。'));
 }else if(!titleEntry){
  node('p',body,'登录请在标题页进行。');
  button(body,'返回标题登录',()=>location.reload());
 }
 const status=node('p',body,notice,'aa-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 if(titleEntry&&s.mode!=='account'){
  button(body,'游客进入',()=>{
   if(busy)return;close();
   document.getElementById('launchEnter')?.click();
  });
 }
 if(busy)for(const el of dialog.querySelectorAll('button,input'))el.disabled=true;
}
async function run(fn,success){if(busy)return;busy=true;notice='正在连接星界服务器…';// Do not re-render a form before capturing the submitted values.
 if(dialog){for(const e of dialog.querySelectorAll('button,input'))e.disabled=true;const status=dialog.querySelector('.aa-status');if(status)status.textContent=notice}
 const wasSignedIn=api.state().mode==='account';
 try{const out=await fn();if(!wasSignedIn&&api.state().mode==='account')showLoginSuccess();notice=typeof out==='string'?out:(success||'操作完成。');if(out?.mode==='verification_pending')tab='login';if(titleEntry&&out?.mode==='account'){busy=false;close();return}}catch(e){notice=msg[e?.code]||'操作未完成，请检查网络或账号状态。'}finally{busy=false;announce();render()}
}
function showAccount(options){
 if(dialog?.open)return true;
 tab='login';titleEntry=options.titleEntry===true;notice=options.notice||'';
 dialog=node('dialog',document.body,null,'astral-account-dialog');
 dialog.setAttribute('aria-label','星界账号');
 dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
 render();dialog.showModal();return true;
}
// Queue the prompt until the destination and its first visible frame are ready.
let pendingOpen=null,openTimer=0;
function cancelPending(){
 if(!pendingOpen)return false;
 pendingOpen=null;clearTimeout(openTimer);openTimer=0;return true
}
function pageReady(){
 const title=document.getElementById('launchTitle');
 return !document.hidden&&document.readyState!=='loading'&&
  (!title||title.dataset.phase==='ready')&&!window.AstralTransition?.isBusy()&&
  !document.querySelector('.astral-loading:not([hidden]), dialog[open][data-astral-loading], dialog[open] iframe[data-astral-ready="false"]');
}
function open(options={}){
 if(dialog?.open||pendingOpen)return true;
 const request={options,title:options.titleEntry?document.getElementById('launchTitle'):null,deadline:performance.now()+12000};
 if(options.titleEntry&&!request.title)return false;
 pendingOpen=request;
 function pump(){
  if(pendingOpen!==request)return;
  if(performance.now()>request.deadline||(request.title&&(!request.title.isConnected||request.title.dataset.phase==='entering'))){cancelPending();return}
  if(!pageReady()){openTimer=setTimeout(pump,48);return}
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
   if(pendingOpen!==request)return;
   if(!pageReady()||(request.title&&!request.title.isConnected)){pump();return}
   cancelPending();showAccount(request.options);
  }));
 }
 pump();return true;
}
window.addEventListener('pagehide',cancelPending);
async function titleReady(){
 if(titleStarted)return;
 const title=document.getElementById('launchTitle'),enter=document.getElementById('launchEnter');
 if(!title||!enter)return;
 titleStarted=true;
 const entry=button(title,'账号',()=>open({titleEntry:true}));entry.classList.add('aa-title-entry');
 const entryIcon=node('span',null,null,'title-entry-icon title-user');
 entryIcon.setAttribute('aria-hidden','true');
 entry.prepend(entryIcon);
 if(!window.AstralDevice&&!window.AstralAccountVault){if(location.hash==='#title-account')open({titleEntry:true});return;}
 enter.setAttribute('data-account-restoring','');
 enter.disabled=true;entry.disabled=true;
 let outcome='empty';
 try{outcome=(await api.restore()).outcome}catch{outcome='unavailable'}
 finally{
  enter.removeAttribute('data-account-restoring');
  if(title.isConnected){enter.disabled=enter.hasAttribute('data-update-pending');entry.disabled=false}
  announce();
 }
 if(!title.isConnected)return;
 if(outcome==='restored'){showLoginSuccess();return}
 const note=outcome==='offline'?'暂时无法联网确认上次登录。可先游客进入，凭证保留。':
   outcome==='invalid'?'上次登录已失效，请重新登录。':
   outcome==='unavailable'?'设备的自动登录暂不可用，可手动登录或游客进入。':'';
 open({titleEntry:true,notice:note});
}

async function readCatalogOwnership(){
 const before=api.state();
 if(before.mode==='guest')return {state:'guest'};
 if(!before.account)return {state:'unavailable'};
 const actor=before.account.user_id;
 try{
  const rows=await api.collection(),after=api.state();
  if(actor!==after.account?.user_id)return {state:'unavailable'};
  const owned=rows.map(r=>({character_id:r?.character_id,level:r?.level}));
  try{
   const cached=window.AstralAccountClient?.loadOwnedRosterSnapshot?.(actor);
   if(cached)window.AstralAccountClient?.saveOwnedRosterSnapshot?.(actor,{...cached,collection:owned,updatedAt:Date.now()});
  }catch{}
  return {state:'ready',rows:owned};
 }catch{
  try{
   const cached=window.AstralAccountClient?.loadOwnedRosterSnapshot?.(actor);
   if(Array.isArray(cached?.collection))return {state:'ready',rows:cached.collection};
  }catch{}
  return {state:'unavailable'};
 }
}
async function readWallet(){
 const s=api.state();if(!s.account)return {state:'guest'};
 try{const wallet=window.AstralWalletData.parse(await api.wallet());
  return s.account.user_id===api.state().account?.user_id?{state:'ready',wallet}:{state:'unavailable'};
 }catch{if(s.account.user_id!==api.state().account?.user_id)announce();return {state:'unavailable'}}
}
async function materials(fn){
 const actor=api.state().account?.user_id;
 try{return await fn()}finally{if(actor&&actor!==api.state().account?.user_id)announce()}
}
window.AstralAccountUI=Object.freeze({weaponGrowth:(...args)=>materials(()=>api.weaponGrowth(...args)),characterDimensions:(...args)=>materials(()=>api.characterDimensions(...args)),characterGrowth:(...args)=>materials(()=>api.characterGrowth(...args)),bounty:(...args)=>materials(()=>api.bounty(...args)),stamina:(...args)=>materials(()=>api.stamina(...args)),staminaMail:api.staminaMail,currencyMail:api.currencyMail,commissions:(...args)=>materials(()=>api.commissions(...args)),accountLevel:(...args)=>materials(()=>api.accountLevel(...args)),bond:(...args)=>api.bond(...args),materialInventory:()=>materials(api.materialInventory),materialActions:()=>materials(api.materialActions),materialExecute:id=>materials(()=>api.materialExecute(id)),readWallet,open,titleReady,back:()=>close()||cancelPending(),state:api.state,readCatalogOwnership});
})();

