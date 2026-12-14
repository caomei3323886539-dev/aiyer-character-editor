(()=>{'use strict';
const api=window.AstralAccountClient?.create({vault:window.AstralAccountVault});if(!api)return;
const msg={MFA_ADMIN_REQUIRED:'仅管理员及所有者可使用发行安全设置。',MFA_PENDING_EXISTS:'存在未完成的绑定，请先验证或取消。',MFA_CHALLENGE_REQUIRED:'请先验证已有验证器。',MFA_INVALID_CODE:'请输入六位数字验证码。',MFA_FACTOR_UNKNOWN:'验证器状态已变化，请重新同步。',MFA_SESSION_INVALID:'二次认证会话无效，请重新登录。',INVALID_EMAIL:'请输入有效邮箱。',INVALID_PASSWORD:'密码无效；注册至少需要8个字符。',INVALID_CREDENTIALS:'邮箱或密码不正确。',EMAIL_NOT_CONFIRMED:'请先完成邮箱验证。',EMAIL_DELIVERY_RESTRICTED:'认证邮件发送受项目配置限制，请联系管理员。',RATE_LIMITED:'请求过于频繁，请稍后再试。',NETWORK_ERROR:'无法连接星界服务器，离线档案仍可使用。',ACCOUNT_INACTIVE:'该账号当前不可用。',VERIFIED_ACCOUNT_REQUIRED:'请使用已验证的正式邮箱账号。',INVALID_NICKNAME:'昵称需为1至40个字符。',INVALID_SESSION:'会话已失效，请重新登录。',REQUEST_FAILED:'账号服务暂不可用，请重试。',LOGOUT_FIRST:'请先退出当前账号。',ORIGIN_DENIED:'当前客户端来源未获许可。'};
let dialog=null,busy=false,notice='',tab='login',mfa=null,pendingSecret=null,operatorOpen=false,operator=null,titleEntry=false,titleStarted=false;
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
 if(entry)entry.setAttribute('aria-label',state.mode==='account'?'打开账号，当前已登录':'打开账号');
 window.dispatchEvent(new CustomEvent('astral-account-change',{detail:state}));
}
function close(){if(!dialog||!dialog.open)return false;if(busy)return true;dialog.close();dialog.remove();dialog=null;notice='';titleEntry=false;mfa=null;pendingSecret=null;operatorOpen=false;operator=null;return true}
function input(parent,label,type,autocomplete){const l=node('label',parent,label,'aa-label');const x=node('input',l);x.type=type;x.autocomplete=autocomplete;x.required=true;x.maxLength=type==='email'?254:128;return x}
function safelyGuest(){return api.state().mode==='guest'}
function renderTitleLogin(){
  dialog.id='astralAccount';
  dialog.setAttribute('aria-labelledby','accountHeading');
  dialog.innerHTML = `
    <header><h2 id="accountHeading"></h2><small></small><button aria-label="关闭">×</button></header>
    <form>
      <label><svg viewBox="0 0 24 24"><circle cx="12" cy="6" r="5"/><path d="M2 22v-2a10 8 0 0 1 20 0v2z"/></svg>
        <input type="email" name="email" autocomplete="username" placeholder="请输入账号（邮箱）" aria-label="邮箱账号" required></label>
      <label><svg viewBox="0 0 24 24"><rect x="3" y="10" width="18" height="12" rx="2"/><path d="M6 10V7a6 6 0 1 1 12 0v3"/></svg>
        <input type="password" name="password" placeholder="请输入密码" aria-label="密码" required>
        <button type="button" aria-label="显示密码" aria-pressed="false"><svg viewBox="0 0 24 24"><path d="M1 12Q12 -4 23 12Q12 28 1 12Z"/><circle cx="12" cy="12" r="4"/><path class="slash" d="M2 2L22 22"/></svg></button></label>
      <div class="account-options"><label><input type="checkbox" name="remember">记住账号</label>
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
  remember.setAttribute('aria-label','记住账号，普通玩家可在设备上自动登录');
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
 node('p',body,'联网账号与私人档案独立。普通账号在 Android 上可自动登录，管理员账号需手动登录。','aa-note');
 if(s.mode==='account'){
  node('h2',body,s.account.nickname);node('p',body,'UID '+s.account.uid);node('p',body,'权限身份：'+({player:'玩家',tester:'测试人员',admin:'管理员',owner:'所有者'}[s.account.authority]));
  const privileged=['owner','admin'].includes(s.account.authority);
  if(!privileged){operatorOpen=false;operator=null;mfa=null;pendingSecret=null}
  if(privileged&&!operatorOpen)button(body,'发行安全工作台',()=>run(async()=>{operatorOpen=true;operator=null;operator=await api.operatorStatus();mfa=await api.mfaStatus();return '服务器安全状态已同步。'}));
  if(operatorOpen){
   node('h2',body,'Astral Secure Operator');
   node('p',body,'只读生产安全状态 · 禁止在客户端输入数据库密码或发行私钥。','aa-note');
   button(body,'返回账号中心',()=>{operatorOpen=false;operator=null;mfa=null;pendingSecret=null;notice='';render()});
   button(body,'刷新生产安全状态',()=>run(async()=>{operator=null;operator=await api.operatorStatus();mfa=await api.mfaStatus();return '生产安全状态已刷新。'}));
   if(operator){for(const [label,k] of [['真实会话有效','sessionActive'],['TOTP 已绑定','totpBound'],['本次会话二次认证','mfaSession'],['授权公钥指纹','authorityKeyConfigured'],['专用数据库角色配置','publisherLoginConfigured'],['正式发行开关','issuanceEnabled']])node('p',body,label+'：'+(operator[k]?'已确认':k==='issuanceEnabled'?'安全锁定':'待完成'),'aa-note');}
   else node('p',body,'未获取服务器状态；不可据此判断发行就绪。','aa-note');
   node('p',body,'密钥及审批：使用独立可信操作环境，TLS 连接与签名验收完成前不启用发行。','aa-note');
  }
  if(!operatorOpen)button(body,'同步账号',()=>run(()=>api.sync(),'账号已同步。'));
  if(!operatorOpen)button(body,'查看持有角色数量',()=>run(async()=>{const rows=await api.collection();return '已持有 '+rows.length+' 名官方角色。'}));
  if(privileged&&operatorOpen){
   button(body,'发行安全 · 二次认证',()=>run(async()=>{mfa=await api.mfaStatus();return '已读取二次认证状态。'}));
   if(mfa){
    node('p',body,mfa.assurance==='aal2'?'本次会话已通过二次认证。':'正式发行需要 TOTP 二次认证。','aa-note');
    if(pendingSecret){
     node('p',body,'在手机验证器中选择手动添加账户，时间型（TOTP），名称 Astral Archive。请勿截图或发送密钥。','aa-note');
     const secret=input(body,'一次性设置密钥','text','off');secret.value=pendingSecret.secret;secret.readOnly=true;
    }
    for(const f of mfa.factors){
     node('p',body,f.status==='verified'?'已绑定验证器':'待验证的绑定');
     const form=node('form',body),code=input(form,'验证器六位验证码','text','one-time-code');code.inputMode='numeric';code.maxLength=6;
     const btn=node('button',form,'验证','aa-button aa-primary');btn.type='submit';
     form.onsubmit=e=>{e.preventDefault();const v=code.value;code.value='';run(async()=>{mfa=await api.mfaVerify(f.id,v);pendingSecret=null;operator=null;operator=await api.operatorStatus();return '二次认证成功。'})};
     if(f.status==='unverified')button(body,'取消未完成的绑定',()=>run(async()=>{mfa=await api.mfaCancelPending(f.id);pendingSecret=null;return '已取消未完成的绑定。'}));
    }
    if(!mfa.factors.some(f=>f.status==='unverified')&&(!mfa.factors.length||mfa.assurance==='aal2'))button(body,'绑定新验证器',()=>run(async()=>{pendingSecret=await api.mfaEnroll();mfa=await api.mfaStatus();return '请在验证器添加密钥并输入六位验证码。'}));
   }
  }
  button(body,'退出登录',()=>run(async()=>{pendingSecret=null;mfa=null;operator=null;operatorOpen=false;const x=await api.logout();return x.savedCleared===false?'已退出当前会话；设备的自动登录凭证未能清除，请重试。':x.revoked?'已退出登录。':'已清除设备登录凭证；服务器会话撤销未确认。'}));
 }else if(s.mode==='provision'){
  node('h2',body,'建立星界身份');node('p',body,'认证成功，请设定昵称，服务器将分配唯一 UID。');
  const form=node('form',body),nick=input(form,'昵称','text','nickname');nick.maxLength=40;const submit=node('button',form,'建立账号','aa-button aa-primary');submit.type='submit';form.onsubmit=e=>{e.preventDefault();run(()=>api.provision(nick.value),'账号已建立。')};
  button(body,'退出当前认证',()=>run(()=>api.logout(),'已清除本地会话。'));
 }else if(!titleEntry){
  node('p',body,'登录请在标题页进行。');
  button(body,'返回标题登录',()=>location.reload());
 }
 const status=node('p',body,notice,'aa-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 if(titleEntry){
  button(body,s.mode==='account'?'返回标题':'游客进入',()=>{
   if(busy)return;close();
   if(s.mode!=='account')document.getElementById('launchEnter')?.click();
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
 if(!window.AstralDevice&&!window.AstralAccountVault){if(location.hash==='#title-account')open({titleEntry:true});return;}
 enter.disabled=true;entry.disabled=true;
 let outcome='empty';
 try{outcome=(await api.restore()).outcome}catch{outcome='unavailable'}
 finally{if(title.isConnected){enter.disabled=false;entry.disabled=false;}announce()}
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
 try{
  const rows=await api.collection(),after=api.state();
  if(before.account.user_id!==after.account?.user_id)return {state:'unavailable'};
  return {state:'ready',rows:rows.map(r=>({character_id:r?.character_id,level:r?.level}))};
 }catch{return {state:'unavailable'}}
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
window.AstralAccountUI=Object.freeze({materialInventory:()=>materials(api.materialInventory),materialActions:()=>materials(api.materialActions),materialExecute:id=>materials(()=>api.materialExecute(id)),readWallet,open,titleReady,back:()=>close()||cancelPending(),state:api.state,readCatalogOwnership});
})();
