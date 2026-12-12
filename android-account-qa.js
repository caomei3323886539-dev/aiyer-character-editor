(()=>{'use strict';
const api=window.AstralAccountClient?.create();if(!api)return;
const msg={MFA_ADMIN_REQUIRED:'仅管理员及所有者可使用发行安全设置。',MFA_PENDING_EXISTS:'存在未完成的绑定，请先验证或取消。',MFA_CHALLENGE_REQUIRED:'请先验证已有验证器。',MFA_INVALID_CODE:'请输入六位数字验证码。',MFA_FACTOR_UNKNOWN:'验证器状态已变化，请重新同步。',MFA_SESSION_INVALID:'二次认证会话无效，请重新登录。',INVALID_EMAIL:'请输入有效邮箱。',INVALID_PASSWORD:'密码无效；注册至少需要8个字符。',INVALID_CREDENTIALS:'邮箱或密码不正确。',EMAIL_NOT_CONFIRMED:'请先完成邮箱验证。',EMAIL_DELIVERY_RESTRICTED:'认证邮件发送受项目配置限制，请联系管理员。',RATE_LIMITED:'请求过于频繁，请稍后再试。',NETWORK_ERROR:'无法连接星界服务器，离线档案仍可使用。',ACCOUNT_INACTIVE:'该账号当前不可用。',VERIFIED_ACCOUNT_REQUIRED:'请使用已验证的正式邮箱账号。',INVALID_NICKNAME:'昵称需为1至40个字符。',INVALID_SESSION:'会话已失效，请重新登录。',REQUEST_FAILED:'账号服务暂不可用，请重试。',LOGOUT_FIRST:'请先退出当前账号。',ORIGIN_DENIED:'当前客户端来源未获许可。'};
let dialog=null,busy=false,notice='',tab='login',mfa=null,pendingSecret=null,operatorOpen=false,operator=null;
function node(tag,parent,text,cls){const x=document.createElement(tag);if(text!=null)x.textContent=text;if(cls)x.className=cls;if(parent)parent.append(x);return x}
function button(parent,label,fn){const x=node('button',parent,label,'aa-button');x.type='button';x.addEventListener('click',fn);return x}
function announce(){window.dispatchEvent(new CustomEvent('astral-account-change',{detail:api.state()}))}
function close(){if(!dialog||!dialog.open)return false;if(busy)return true;dialog.close();dialog.remove();dialog=null;notice='';mfa=null;pendingSecret=null;operatorOpen=false;operator=null;return true}
function input(parent,label,type,autocomplete){const l=node('label',parent,label,'aa-label');const x=node('input',l);x.type=type;x.autocomplete=autocomplete;x.required=true;x.maxLength=type==='email'?254:128;return x}
function render(){
 if(!dialog)return;dialog.replaceChildren();const header=node('header',dialog,null,'aa-header');node('strong',header,'星界账号 · 测试版');const quit=button(header,'关闭',close);quit.disabled=busy;
 const body=node('div',dialog,null,'aa-body'),s=api.state();
 node('p',body,'联网账号与私人档案独立；本测试版关闭应用后需重新登录。','aa-note');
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
  button(body,'退出登录',()=>run(async()=>{pendingSecret=null;mfa=null;operator=null;operatorOpen=false;const x=await api.logout();return x.revoked?'已退出登录。':'本地已退出；服务器会话撤销未确认。'}));
 }else if(s.mode==='provision'){
  node('h2',body,'建立星界身份');node('p',body,'认证成功，请设定昵称，服务器将分配唯一 UID。');
  const form=node('form',body),nick=input(form,'昵称','text','nickname');nick.maxLength=40;const submit=node('button',form,'建立账号','aa-button aa-primary');submit.type='submit';form.onsubmit=e=>{e.preventDefault();run(()=>api.provision(nick.value),'账号已建立。')};
  button(body,'退出当前认证',()=>run(()=>api.logout(),'已清除本地会话。'));
 }else{
  const tabs=node('div',body,null,'aa-tabs');for(const [id,label] of [['login','登录'],['signup','注册']]){const btn=button(tabs,label,()=>{tab=id;notice='';render()});btn.setAttribute('aria-pressed',String(tab===id))}
  const form=node('form',body),email=input(form,'邮箱','email','email'),password=input(form,'密码','password',tab==='signup'?'new-password':'current-password');
  if(tab==='signup')password.minLength=8;
  const submit=node('button',form,tab==='signup'?'注册并验证邮箱':'登录','aa-button aa-primary');submit.type='submit';
  form.onsubmit=e=>{e.preventDefault();const em=email.value,pw=password.value;password.value='';run(()=>tab==='signup'?api.signup(em,pw):api.login(em,pw),tab==='signup'?'注册请求已处理，请检查验证邮件，验证后返回登录。':'认证成功。')};
  button(body,'继续离线使用',close);
 }
 const status=node('p',body,notice,'aa-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 if(busy)for(const el of dialog.querySelectorAll('button,input'))el.disabled=true;
}
async function run(fn,success){if(busy)return;busy=true;notice='正在连接星界服务器…';// Do not re-render a form before capturing the submitted values.
 if(dialog){for(const e of dialog.querySelectorAll('button,input'))e.disabled=true;const status=dialog.querySelector('.aa-status');if(status)status.textContent=notice}
 try{const out=await fn();notice=typeof out==='string'?out:(success||'操作完成。');if(out?.mode==='verification_pending')tab='login'}catch(e){notice=msg[e?.code]||'操作未完成，请检查网络或账号状态。'}finally{busy=false;announce();render()}
}
function open(){if(dialog?.open)return true;dialog=node('dialog',document.body,null,'astral-account-dialog');dialog.setAttribute('aria-label','星界账号');dialog.addEventListener('cancel',e=>{e.preventDefault();close()});render();dialog.showModal();return true}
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
window.AstralAccountUI=Object.freeze({materialInventory:()=>materials(api.materialInventory),materialActions:()=>materials(api.materialActions),materialExecute:id=>materials(()=>api.materialExecute(id)),readWallet,open,back:close,state:api.state,readCatalogOwnership});
})();
