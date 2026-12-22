/* Astral Account. Access credentials stay in memory; durable refresh uses an optional platform vault. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AstralAccountClient=api})(globalThis,function(){
'use strict';
const URL_BASE='https://pzpqkcaqqkkglvbatosc.supabase.co',PUBLIC_KEY='sb_publishable_XsYhfKarMl3cM2W6SvuMbw_WSDR8R98';
const publicCatalogs=new Map();
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CATALOG_CACHE_PREFIX='astral-world-catalog-v1:';
const ROSTER_CACHE_PREFIX='astral-owned-roster-v1:';
function defaultStorage(){try{return globalThis.localStorage||null}catch{return null}}
function readStore(storage,key){try{const raw=storage?.getItem?.(key);return raw?JSON.parse(raw):null}catch{return null}}
function writeStore(storage,key,value){try{storage?.setItem?.(key,JSON.stringify(value));return true}catch{return false}}
function removeStore(storage,key){try{storage?.removeItem?.(key);return true}catch{return false}}
function normalizeOrigin(value){
 if(typeof value!=='string')return '';
 const trimmed=value.trim().replace(/\/+$/,'');
 return /^https?:\/\/[^/?#]+(?:\/[^?#]*)?$/i.test(trimmed)?trimmed:'';
}
function resolveUrlBases(configured){
 const bases=[];
 const add=value=>{const origin=normalizeOrigin(value);if(origin&&!bases.includes(origin))bases.push(origin)};
 if(Array.isArray(configured))configured.forEach(add);else add(configured);
 const extra=globalThis.__ASTRAL_SUPABASE_PROXY_URLS__;
 if(Array.isArray(extra))extra.forEach(add);else add(extra);
 add(URL_BASE);
 return bases;
}
function saveOwnedRosterSnapshot(accountId,snapshot,storage=defaultStorage()){
 if(!UUID.test(accountId)||!snapshot||typeof snapshot!=='object')return false;
 return writeStore(storage,ROSTER_CACHE_PREFIX+accountId,{
  worldCatalog:Array.isArray(snapshot.worldCatalog)?snapshot.worldCatalog:[],
  collection:Array.isArray(snapshot.collection)?snapshot.collection:[],
  bond:snapshot.bond&&typeof snapshot.bond==='object'&&!Array.isArray(snapshot.bond)?snapshot.bond:{},
  growth:snapshot.growth&&typeof snapshot.growth==='object'&&!Array.isArray(snapshot.growth)?snapshot.growth:{},
  updatedAt:Number.isFinite(snapshot.updatedAt)?snapshot.updatedAt:Date.now()
 });
}
function loadOwnedRosterSnapshot(accountId,storage=defaultStorage()){
 if(!UUID.test(accountId))return null;
 const snap=readStore(storage,ROSTER_CACHE_PREFIX+accountId);
 if(!snap||!Array.isArray(snap.collection)||!Array.isArray(snap.worldCatalog))return null;
 return snap;
}
function clearOwnedRosterSnapshot(accountId,storage=defaultStorage()){
 if(!UUID.test(accountId))return false;
 return removeStore(storage,ROSTER_CACHE_PREFIX+accountId);
}
class AccountError extends Error{constructor(code,status=0){super(code);this.code=code;this.status=status}}
const fail=(code,status)=>{throw new AccountError(code,status)};
const known=new Set(['AUTH_REQUIRED','INVALID_SESSION','VERIFIED_ACCOUNT_REQUIRED','ACCOUNT_NOT_PROVISIONED','ACCOUNT_INACTIVE','INVALID_NICKNAME','RATE_LIMITED','UPSTREAM_UNAVAILABLE','ORIGIN_DENIED','BOND_NOT_OWNED','BOND_REWARD_UNAVAILABLE','BOUNTY_ROSTER_REQUIRED','BOUNTY_ROSTER_UNAVAILABLE','BOUNTY_ACCOUNT_UNAVAILABLE','BOUNTY_UPSTREAM','GROWTH_NOT_OWNED','BOUNTY_DISABLED','BOUNTY_SWEEP_LOCKED','BOUNTY_TIER_LOCKED','BOUNTY_REQUEST_CONFLICT','STA_INSUFFICIENT','GROWTH_LEVEL_CAP','GROWTH_ASCENSION_LOCKED','GROWTH_STALE','AMI_INSUFFICIENT_MATERIALS','WALLET_INSUFFICIENT_BALANCE','WEAPON_NOT_OPEN','WEAPON_NOT_OWNED','WEAPON_STALE','WEAPON_ALREADY_CLAIMED','WEAPON_BOND_REQUIRED','WEAPON_LEVEL_CAP','WEAPON_ASCENSION_LOCKED','WEAPON_REQUEST_CONFLICT','WEAPON_INVALID_REQUEST','DIM_STALE','DIM_RULE_NOT_OPEN','DIM_INSUFFICIENT_STONES','DIM_SKILL_CAP','DIM_ALREADY_ACTIVATED','DIM_GEAR_EXISTS','DIM_GEAR_MISSING','DIM_MAX_LOCKS','DIM_INVALID','DIM_REQUEST_CONFLICT']);
function create({fetcher=globalThis.fetch,now=Date.now,cryptoApi=globalThis.crypto,vault=null,buildCode,urlBases,storage}={}){
 const catalogs=fetcher===globalThis.fetch?publicCatalogs:new Map();
 const store=storage??defaultStorage();
 const supportR2=()=>{const code=buildCode??globalThis.AstralBuildCode;return Number.isSafeInteger(code)&&code>=296};
 let preferredOrigin=null;
 const orderedOrigins=()=>{
  const bases=resolveUrlBases(urlBases);
  return preferredOrigin&&bases.includes(preferredOrigin)?[preferredOrigin,...bases.filter(base=>base!==preferredOrigin)]:bases;
 };
 let rememberLogin=true;
 let session=null,account=null,working=false,epoch=0,restoring=false,rememberedUser=null;
 const state=()=>({mode:account?'account':session?'provision':'guest',account:account?{...account}:null,busy:working});
 function clear(){session=null;account=null;rememberedUser=null;epoch++}
 const eligible=()=>account&&(['player','tester'].includes(account.authority)||account.internalTester===true);
 async function forget(){rememberedUser=null;if(!vault)return true;try{await vault.clear();return true}catch{return false}}
 async function persist(uid){if(!vault||!session||!uid||assurance(uid)==='aal2')return false;try{await vault.save({uid,refresh:session.refresh});return true}catch{return false}}
 async function enrollRemember(){
  if(!rememberLogin||!vault||!eligible()){await forget();return false}
  // Rotate or replace any prior account atomically; if the write fails, remove the stale login.
  if(!await persist(account.user_id)){await forget();return false}
  rememberedUser=account.user_id;return true;
 }
 const permanentRefresh=e=>e?.code==='CREDENTIAL_REVOKED';
 const transient=e=>e?.code==='NETWORK_ERROR'||e?.status===429||e?.status>=500;

 function credentials(email,password,signup){email=String(email||'').trim();if(email.length>254||!/^\S+@\S+\.\S+$/.test(email))fail('INVALID_EMAIL');if(typeof password!=='string'||password.length<1||password.length>128||(signup&&password.length<8))fail('INVALID_PASSWORD');return {email,password}}
 function nicknameValue(v){v=String(v||'').trim();if([...v].length<1||[...v].length>40||/[\u0000-\u001f\u007f]/.test(v))fail('INVALID_NICKNAME');return v}
 async function request(path,{method='GET',data,access,timeout}={}){
  const headers={apikey:PUBLIC_KEY,Accept:'application/json'};if(data!==undefined)headers['Content-Type']='application/json';if(access)headers.Authorization='Bearer '+access;
  const timeoutMs=timeout??(restoring?12000:15000);
  const origins=orderedOrigins();
  let res=null;
  for(let i=0;i<origins.length;i++){
   const base=origins[i];
   try{
    res=await fetcher(base+path,{method,headers,body:data===undefined?undefined:JSON.stringify(data),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(timeoutMs)});
   }catch{
    res=null;
    if(preferredOrigin===base)preferredOrigin=null;
    continue;
   }
   if(res.status>=500&&i<origins.length-1){
    if(preferredOrigin===base)preferredOrigin=null;
    continue;
   }
   preferredOrigin=base;
   break;
  }
  if(!res)fail('NETWORK_ERROR');
  if(!res.ok){let j={};try{j=await res.json()}catch{}const code=['P0001','42501','22023'].includes(j?.code)&&known.has(j?.message)?j.message:j?.error_code||j?.code||j?.error;const map={refresh_token_not_found:'CREDENTIAL_REVOKED',refresh_token_already_used:'CREDENTIAL_REVOKED',session_not_found:'CREDENTIAL_REVOKED',session_expired:'CREDENTIAL_REVOKED',user_banned:'CREDENTIAL_REVOKED',invalid_credentials:'INVALID_CREDENTIALS',email_not_confirmed:'EMAIL_NOT_CONFIRMED',over_email_send_rate_limit:'RATE_LIMITED',over_request_rate_limit:'RATE_LIMITED',email_address_not_authorized:'EMAIL_DELIVERY_RESTRICTED',weak_password:'INVALID_PASSWORD',signup_disabled:'SIGNUP_DISABLED'};
   fail(map[code]||(known.has(code)?code:res.status===429?'RATE_LIMITED':res.status===401?'INVALID_SESSION':'REQUEST_FAILED'),res.status)}
  if(res.status===204)return null;const raw=await res.text();if(!raw)return null;try{return JSON.parse(raw)}catch{fail('INVALID_RESPONSE')}
 }
 function adopt(x){
  if(!x||typeof x.access_token!=='string'||!x.access_token||typeof x.refresh_token!=='string'||!x.refresh_token||!Number.isFinite(x.expires_in)||x.expires_in<=0)fail('INVALID_SESSION');
  session={access:x.access_token,refresh:x.refresh_token,expires:now()+x.expires_in*1000};
 }
 const api=(p,o)=>request('/functions/v1/astral-account'+p,o);
 async function refreshToken(refresh){adopt(await request('/auth/v1/token?grant_type=refresh_token',{method:'POST',data:{refresh_token:refresh}}))}
 async function refresh(){if(!session)fail('AUTH_REQUIRED');try{
  await refreshToken(session.refresh);
  if(rememberedUser&&(!account||eligible())){
   if(!await persist(rememberedUser))await forget();
  }
 }catch(e){if(permanentRefresh(e)){clear();await forget()}throw e}}

 async function protectedCall(p,method='GET',data){
  if(!session)fail('AUTH_REQUIRED');if(session.expires-now()<60000)await refresh();
  try{return await api(p,{method,data,access:session.access})}catch(e){if(e.status!==401)throw e;await refresh();return api(p,{method,data,access:session.access})}
 }
 async function readWithRetry(run){
  try{return await run(4000)}catch(e){
   if(!(e.code==='NETWORK_ERROR'||[502,503,504].includes(e.status)))throw e;
   await new Promise(resolve=>setTimeout(resolve,160));
   return run(4000);
  }
 }
 let accountQueue=Promise.resolve(),workSettled=Promise.resolve();
 function accountOperation(actor,before,fn){
  // Queue in order, without competing timers or leaking work to another account.
  const run=async()=>{
   while(working)await workSettled;
   return exclusive(async()=>{
   const check=()=>{if(!session||before!==epoch||account?.user_id!==actor)fail('INVALID_SESSION')};
   check();
   if(session.expires-now()<60000)await refresh();
   check();
   let result;
   try{result=await fn(session.access)}catch(e){
    // A domain 403, network timeout, or backend 5xx never erases a valid session.
    if(e.status!==401||!['INVALID_SESSION','AUTH_REQUIRED'].includes(e.code))throw e;
    check();await refresh();check();
    result=await fn(session.access);
   }
    check();return result;
   });
  };
  const next=accountQueue.then(run);
  accountQueue=next.catch(()=>{});
  return next;
 }
 async function accountRpc(name,data,readOnly){
  const actor=account?.user_id;
  if(!actor||!session)fail('AUTH_REQUIRED');
  return accountOperation(actor,epoch,access=>{
   const run=timeout=>request('/rest/v1/rpc/'+name,{method:'POST',access,data,timeout});
   return readOnly?readWithRetry(run):run();
  });
 }
 function worldCatalog(){
  const route=supportR2()?'/v2/world-catalog':'/v1/world-catalog';
  const old=catalogs.get(route);
  if(old?.pending)return old.pending.then(x=>structuredClone(x));
  if(old?.until>now())return Promise.resolve(structuredClone(old.rows));
  const entry={};catalogs.set(route,entry);
  entry.pending=readWithRetry(timeout=>api(route,{timeout})).then(x=>{
   if(x?.schema!==1||!Array.isArray(x.characters)||x.characters.length>1000)fail('INVALID_RESPONSE');
   entry.rows=x.characters;entry.until=now()+15000;
   writeStore(store,CATALOG_CACHE_PREFIX+route,x.characters);
   return entry.rows;
  }).catch(e=>{
   catalogs.delete(route);
   const cached=readStore(store,CATALOG_CACHE_PREFIX+route);
   if(Array.isArray(cached)&&cached.length<=1000)return cached;
   throw e;
  }).finally(()=>{entry.pending=null});
  return entry.pending.then(x=>structuredClone(x));
 }
 async function mfaRequest(path,method='GET',data){
  if(!session||!account||!['admin','owner'].includes(account.authority))fail('MFA_ADMIN_REQUIRED');
  if(session.expires-now()<60000)await refresh();
  return request('/auth/v1/'+path,{method,data,access:session.access});
 }
 function assurance(uid=account?.user_id){
  try{const part=session?.access.split('.')[1];if(!part)return 'aal1';const b=part.replace(/-/g,'+').replace(/_/g,'/');const claims=JSON.parse(atob(b.padEnd(Math.ceil(b.length/4)*4,'=')));return claims.sub===uid&&claims.aal==='aal2'?'aal2':'aal1'}catch{return 'aal1'}
 }
 async function mfaInfo(){
  const u=await mfaRequest('user');
  if(u?.id!==account.user_id)fail('INVALID_RESPONSE');
  const factors=(Array.isArray(u.factors)?u.factors:[]).filter(f=>f.factor_type==='totp'&&UUID.test(f.id)&&['verified','unverified'].includes(f.status)).map(f=>({id:f.id,status:f.status}));
  return {assurance:assurance(),factors};
 }
 function verifyAccount(x){
  const a=x?.account;
  if(!a||!UUID.test(a.user_id)||!Number.isSafeInteger(a.uid)||a.uid<10000001||typeof a.nickname!=='string'||!['player','tester','admin','owner'].includes(a.authority)||a.status!=='active')fail('INVALID_ACCOUNT_RESPONSE');
  account={user_id:a.user_id,uid:a.uid,nickname:a.nickname,authority:a.authority,status:a.status};
  // Optional display values only. The account service owns progression.
  if(Number.isSafeInteger(a.level)&&a.level>0)account.level=a.level;
  if(Number.isSafeInteger(a.experience)&&a.experience>=0&&Number.isSafeInteger(a.next_level_experience)&&a.next_level_experience>0){
   account.experience=a.experience;
   account.next_level_experience=a.next_level_experience;
  }
  return state()
 }
 async function loadAccount(){
  try{
   verifyAccount(await protectedCall('/v1/account'));
   if(account.authority!=='owner')return state();
   try{
    account.internalTester=(await request('/rest/v1/rpc/astral_internal_testing',
     {method:'POST',data:{},access:session.access}))===true;
   }catch(e){
    if(restoring&&transient(e))throw e;
    account.internalTester=false;
   }
   return state();
  }catch(e){if(e.code==='ACCOUNT_NOT_PROVISIONED'){account=null;return state()}if(permanentRefresh(e)||e.code==='ACCOUNT_INACTIVE'||e.code==='VERIFIED_ACCOUNT_REQUIRED'){clear();await forget()}throw e}
 }
 async function restoreAccount(){
  if(!vault||session)return {outcome:'empty'};
  let saved;try{saved=await vault.read()}catch{return {outcome:'unavailable'}}
  if(!saved)return {outcome:'empty'};
  if(!UUID.test(saved.uid)||typeof saved.refresh!=='string'||!saved.refresh){await forget();return {outcome:'invalid'}}
  restoring=true;
  try{
   await refreshToken(saved.refresh);
   if(assurance(saved.uid)==='aal2'){await forget();clear();return {outcome:'invalid'}}
   // Write rotated token before fetching the profile, so a transient profile outage can be retried.
   if(await persist(saved.uid))rememberedUser=saved.uid;
   await loadAccount();
   if(!eligible()||account.user_id!==saved.uid){await forget();clear();return {outcome:'invalid'}}
   if(!rememberedUser)await enrollRemember();
   return {outcome:'restored'};
  }catch(e){
   const invalid=permanentRefresh(e)||(!transient(e)&&['INVALID_ACCOUNT_RESPONSE','ACCOUNT_INACTIVE','VERIFIED_ACCOUNT_REQUIRED'].includes(e.code));
   if(invalid)await forget();
   clear();
   return {outcome:invalid?'invalid':'offline'};
  }finally{restoring=false}
 }

 // Serialize AMI with account token rotation. Never transfer a queued action to another session.
 async function materialCall(route,id){
  if(!account||!session)fail('AUTH_REQUIRED');
  const actor=account.user_id,start=epoch;
  const current=()=>epoch===start&&account?.user_id===actor&&session;
  if(route==='execute'&&!UUID.test(id))fail('INVALID_ACTION');
  for(let retry=0;working&&retry<100&&current();retry++)await new Promise(resolve=>setTimeout(resolve,80));
  if(!current())fail('INVALID_SESSION');
  return exclusive(async()=>{
   try{
    if(session.expires-now()<60000)await refresh();
    if(!current())fail('INVALID_SESSION');
    const options={method:'POST',data:route==='execute'?{p_action:id}:{},access:session.access};
    let x, expectedVersion=1;
    if(route==='inventory'){
     try{
      x=await request('/rest/v1/rpc/astral_bounty_inventory',options);
      expectedVersion=2;
     }catch(e){if(e.status!==404)throw e}
    }
    if(expectedVersion===1)x=await request('/rest/v1/rpc/astral_material_'+route,options);
    if(!current()||x?.user_id!==actor||x.schemaVersion!==expectedVersion)fail('INVALID_RESPONSE');
    if(route==='inventory'){
     const size=expectedVersion===2?20:13;
     if(!Array.isArray(x.materials)||x.materials.length!==size||x.materials.some((m,i)=>m?.id!==String(i+1).padStart(3,'0')||!Number.isSafeInteger(m.amount)||m.amount<0))fail('INVALID_RESPONSE');
     return x.materials.map(({id,amount})=>({id,amount}));
    }
    const row=r=>r&&UUID.test(r.id)&&typeof r.kind==='string'&&typeof r.label==='string'&&r.label.length<=160&&r.changes&&typeof r.changes==='object'&&!Array.isArray(r.changes)&&Object.keys(r.changes).length>0&&Object.entries(r.changes).every(([k,v])=>/^(00[1-9]|01[0-9]|020)$/.test(k)&&Number.isSafeInteger(v)&&v!==0);
    if(route==='execute'){
     if(!row(x.receipt)||x.receipt.id!==id)fail('INVALID_RESPONSE');
     return x.receipt;
    }
    if(typeof x.enabled!=='boolean'||![x.actions,x.history].every(a=>Array.isArray(a)&&a.length<=100&&a.every(row)))fail('INVALID_RESPONSE');
    return {enabled:x.enabled,actions:x.enabled?x.actions:[],history:x.history};
   }catch(e){if(e.status===401||e.status===403)clear();throw e}
  });
 }
 async function bountyRequest(action='read',payload={}){
  if(!account||!session)fail('AUTH_REQUIRED');
  const generation=epoch, actor=account.user_id;
  const direct=action==='read'||action==='sweep';
  const path=direct?'/rest/v1/rpc/astral_bounty':'/functions/v1/astral-bounty';
  const data=direct?{p_action:action,...payload}:{action,...payload};
  if(action==='start'&&supportR2())data.protocol='slaytia-r2/1';
  const result=await accountOperation(actor,generation,access=>action==='read'?readWithRetry(timeout=>request(path,{method:'POST',access,data,timeout})):request(path,{method:'POST',access,data}));
  if(!result||typeof result!=='object')fail('INVALID_RESPONSE');
  return result;
 }
 async function characterGrowth(characterId,action='read',payload={}){
  if(!account||!session)fail('AUTH_REQUIRED');
  if(characterId!=='CHR-900001'||!['read','train','ascend'].includes(action))fail('INVALID_ACTION');
  const generation=epoch,actor=account.user_id;
  const data={...payload,p_character:characterId,p_action:action};
  const result=await accountOperation(actor,generation,access=>{
   const run=timeout=>request('/rest/v1/rpc/astral_character_growth',{method:'POST',access,data,timeout});
   return action==='read'?readWithRetry(run):run();
  });
  return validateGrowth(result,actor,characterId);
 }
 function validateGrowth(result,actor,characterId){
  const inRange=(n,from,to)=>Number.isSafeInteger(n)&&n>=from&&n<=to;
  if(result?.schemaVersion!==1||result.user_id!==actor||result.characterId!==characterId
   ||!inRange(result.level,1,90)||!inRange(result.stage,0,8)||result.level>10*(result.stage+1)
   ||!inRange(result.xp,0,Number.MAX_SAFE_INTEGER)
   ||typeof result.inmana!=='string'||!/^\d+$/.test(result.inmana)||!inRange(Number(result.inmana),0,Number.MAX_SAFE_INTEGER)
   ||!result.materials||Array.isArray(result.materials)||typeof result.materials!=='object'
   ||Object.values(result.materials).some(n=>!inRange(n,0,Number.MAX_SAFE_INTEGER))
   ||!Array.isArray(result.skills)||result.skills.length!==4||result.skills.some(n=>!inRange(n,1,10))
   ||!Array.isArray(result.talents)||result.talents.length>4||new Set(result.talents).size!==result.talents.length
   ||result.talents.some(n=>!inRange(n,1,4)))fail('INVALID_RESPONSE');
  return result;
 }
 async function characterDimensions(characterId,action='read',payload={}){
  if(!account||!session)fail('AUTH_REQUIRED');
  if(characterId!=='CHR-900001'||!['read','skill','talent','construct','reforge','lock','equip'].includes(action))fail('INVALID_ACTION');
  const generation=epoch,actor=account.user_id;
  return exclusive(async()=>{
   try{
    if(session.expires-now()<60000)await refresh();
    if(epoch!==generation||account?.user_id!==actor)fail('INVALID_SESSION');
    const result=await request('/rest/v1/rpc/astral_character_dimensions_v2',{method:'POST',access:session.access,
     data:{...payload,p_character:characterId,p_action:action}});
    if(epoch!==generation||account?.user_id!==actor)fail('INVALID_SESSION');
    validateGrowth(result?.growth,actor,characterId);
    const obj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
    const pos=n=>Number.isSafeInteger(n)&&n>0, count=n=>Number.isSafeInteger(n)&&n>=0;
    const list=(v,valid)=>Array.isArray(v)&&v.length===4&&v.every(x=>x===null||valid(x));
    const slot=k=>['attack','defense','speed'].includes(k);
    if(result?.schemaVersion!==1||!count(result.revision)||!count(result.hourglasses)||!count(result.heartstones)
     ||!list(result.skillPrices,v=>obj(v)&&pos(v.inmana)&&pos(v.material))
     ||!list(result.talentPrices,pos)||!obj(result.magicPrices)||!obj(result.gear)
     ||Object.entries(result.magicPrices).some(([k,v])=>!slot(k)||!obj(v)||!pos(v.construct)||!pos(v.reforge))
     ||Object.entries(result.gear).some(([k,v])=>!slot(k)||!obj(v)||typeof v.equipped!=='boolean'
       ||!Array.isArray(v.affixes)||v.affixes.length!==3||v.affixes.some(a=>!obj(a)||typeof a.key!=='string'
        ||typeof a.label!=='string'||!a.label.length||a.label.length>64||!Number.isFinite(a.value)||a.value<=0||a.value>100000000||!['','%','级'].includes(a.unit)
         ||a.unit!=='%'&&!Number.isSafeInteger(a.value)||a.unit==='级'&&a.value!==1
         ||a.quality!=null&&(!Number.isInteger(a.quality)||a.quality<0||a.quality>4))
       ||new Set(v.affixes.map(a=>a.key)).size!==3
       ||!Array.isArray(v.locks)||v.locks.length>2||new Set(v.locks).size!==v.locks.length
       ||v.locks.some(a=>!Number.isInteger(a)||a<0||a>2)))fail('INVALID_RESPONSE');
    return result;
   }catch(e){if(e.status===401)clear();throw e}
  });
 }
 async function exclusive(fn){
  if(working)fail('BUSY');
  working=true;
  let done;workSettled=new Promise(resolve=>{done=resolve});
  try{return await fn()}finally{working=false;done()}
 }
 return Object.freeze({
  state,
  restore:()=>exclusive(restoreAccount),
  signup:(email,password)=>exclusive(async()=>{
   if(session)fail('LOGOUT_FIRST');
   const data=credentials(email,password,true);
   // PKCE confirmation avoids a bearer token in the confirmation redirect URL.
   // The confirmation link is for email verification; users then log in manually.
   if(!cryptoApi?.subtle||!cryptoApi?.getRandomValues)fail('SECURE_CONTEXT_REQUIRED');
   const bytes=cryptoApi.getRandomValues(new Uint8Array(32));const verifier=Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
   const hash=new Uint8Array(await cryptoApi.subtle.digest('SHA-256',new TextEncoder().encode(verifier)));
   const challenge=btoa(String.fromCharCode(...hash)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
   await request('/auth/v1/signup',{method:'POST',data:{...data,code_challenge:challenge,code_challenge_method:'s256'}});
   // Never adopt a signup response session; require an explicit verified login.
   return {mode:'verification_pending'}
  }),
  recover:email=>exclusive(async()=>{
   if(session)fail('LOGOUT_FIRST');
   email=String(email||'').trim();
   if(email.length>254||!/^\S+@\S+\.\S+$/.test(email))fail('INVALID_EMAIL');
   await request('/auth/v1/recover',{method:'POST',data:{email}});
  }),
  login:(email,password,remember=true)=>exclusive(async()=>{if(session)fail('LOGOUT_FIRST');rememberLogin=remember;const data=credentials(email,password,false);try{adopt(await request('/auth/v1/token?grant_type=password',{method:'POST',data}));const out=await loadAccount();await enrollRemember();return {...out,remembered:!!rememberedUser}}catch(e){clear();throw e}}),
  provision:nickname=>exclusive(async()=>{if(account)fail('ALREADY_PROVISIONED');try{const out=verifyAccount(await protectedCall('/v1/account','POST',{nickname:nicknameValue(nickname)}));await enrollRemember();return {...out,remembered:!!rememberedUser}}catch(e){if(e.status===401||e.status===403)clear();throw e}}),
  sync:()=>exclusive(loadAccount),
  mfaStatus:()=>exclusive(mfaInfo),
  operatorStatus:()=>exclusive(async()=>{
   await loadAccount();if(!account||!['admin','owner'].includes(account.authority))fail('MFA_ADMIN_REQUIRED');
   const out=await request('/rest/v1/rpc/astral_operator_status',{method:'POST',data:{},access:session.access});
   const fields=['sessionActive','totpBound','mfaSession','authorityKeyConfigured','publisherLoginConfigured','issuanceEnabled'];
   if(out?.schemaVersion!==1||out.authority!==account.authority||out.sessionActive!==true||fields.some(k=>typeof out[k]!=='boolean'))fail('INVALID_RESPONSE');
   return Object.fromEntries(['schemaVersion','authority',...fields].map(k=>[k,out[k]]));
  }),
  mfaEnroll:()=>exclusive(async()=>{
   const info=await mfaInfo();if(info.factors.some(f=>f.status==='unverified'))fail('MFA_PENDING_EXISTS');
   if(info.factors.some(f=>f.status==='verified')&&info.assurance!=='aal2')fail('MFA_CHALLENGE_REQUIRED');
   const out=await mfaRequest('factors','POST',{factor_type:'totp',issuer:'Astral Archive',friendly_name:'Astral Owner '+Date.now()});
   if(!UUID.test(out?.id)||out.type!=='totp'||typeof out.totp?.secret!=='string'||!/^[A-Z2-7]{16,128}$/i.test(out.totp.secret))fail('INVALID_RESPONSE');
   return {id:out.id,secret:out.totp.secret};
  }),
  mfaVerify:(factorId,code)=>exclusive(async()=>{
   await forget();
   if(!UUID.test(factorId)||typeof code!=='string'||!/^\d{6}$/.test(code))fail('MFA_INVALID_CODE');
   const info=await mfaInfo();if(!info.factors.some(f=>f.id===factorId))fail('MFA_FACTOR_UNKNOWN');
   const ch=await mfaRequest('factors/'+factorId+'/challenge','POST',{});
   if(!UUID.test(ch?.id))fail('INVALID_RESPONSE');
   if(rememberedUser&&!await forget())fail('MFA_DEVICE_SESSION_NOT_CLEARED');
   const out=await mfaRequest('factors/'+factorId+'/verify','POST',{challenge_id:ch.id,code});
   adopt(out);if(assurance()!=='aal2'){clear();fail('MFA_SESSION_INVALID')}
   await loadAccount();return mfaInfo();
  }),
  mfaCancelPending:factorId=>exclusive(async()=>{
   const info=await mfaInfo();if(!info.factors.some(f=>f.id===factorId&&f.status==='unverified'))fail('MFA_FACTOR_UNKNOWN');
   await mfaRequest('factors/'+factorId,'DELETE');return mfaInfo();
  }),
  worldCatalog,
  catalog:()=>exclusive(async()=>{const x=await api('/v1/catalog');if(!Array.isArray(x?.characters))fail('INVALID_RESPONSE');return x.characters}),
  wallet:()=>accountRpc('astral_wallet',{},true),
  collection:async()=>{
   if(!account||!session)fail('ACCOUNT_NOT_PROVISIONED');
   const x=await accountOperation(account.user_id,epoch,access=>readWithRetry(timeout=>api('/v1/collection',{access,timeout})));
   if(!Array.isArray(x?.characters))fail('INVALID_RESPONSE');
   return x.characters;
  },
  commissions:async(action='read')=>{
   const actor=account?.user_id;
   const result=await accountRpc('astral_commissions',{p_action:action},action==='read');
    if(result?.schemaVersion!==1||result.user_id!==actor||
       typeof result.unlocked!=='boolean'||!Array.isArray(result.claimed)||!Array.isArray(result.progress)||
       result.progress.length!==5||!Number.isInteger(result.activity)||!Number.isInteger(result.pendingMail))fail('INVALID_RESPONSE');
    return result;
  },
  currencyMail:async(ids=null)=>{
   const validId=id=>typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
   if(ids!==null&&(!Array.isArray(ids)||ids.length<1||ids.length>100||!ids.every(validId)||new Set(ids.map(id=>id.toLowerCase())).size!==ids.length))fail('INVALID_INPUT');
   const actor=account?.user_id,before=epoch;
   if(!actor||!session)fail('AUTH_REQUIRED');
   const requested=ids===null?null:[...ids];
   return exclusive(async()=>{
    if(!session||before!==epoch||account?.user_id!==actor)fail('INVALID_SESSION');
    if(session.expires-now()<60000)await refresh();
    if(!session||before!==epoch||account?.user_id!==actor)fail('INVALID_SESSION');
    const out=await request('/rest/v1/rpc/astral_currency_mail',{method:'POST',access:session.access,data:{p_ids:requested}});
    if(before!==epoch||account?.user_id!==actor||out?.schemaVersion!==1||out.user_id!==actor||!Array.isArray(out.messages)||out.messages.length>100||
       !out.messages.every(m=>validId(m?.id)&&typeof m.subject==='string'&&m.subject.trim()&&m.subject.length<=100&&typeof m.body==='string'&&m.body.trim()&&m.body.length<=1000&&Number.isSafeInteger(m.amount)&&m.amount>0&&m.amount<=999999999999999&&typeof m.claimed==='boolean')||
       new Set(out.messages.map(m=>m.id.toLowerCase())).size!==out.messages.length)fail('INVALID_RESPONSE');
    return out.messages;
   });
  },
  staminaMail:async(claim=false)=>{
   const actor=account?.user_id,before=epoch;
   for(let retry=0;working&&retry<100&&before===epoch;retry++)await new Promise(resolve=>setTimeout(resolve,80));
   return exclusive(async()=>{
    if(!actor||!session||before!==epoch||account?.user_id!==actor)fail('INVALID_SESSION');
    if(session.expires-now()<60000)await refresh();
    if(before!==epoch||account?.user_id!==actor)fail('INVALID_SESSION');
    const result=await request('/rest/v1/rpc/astral_stamina_mail',{method:'POST',access:session.access,data:{p_claim:claim}});
    if(before!==epoch||account?.user_id!==actor||result?.schemaVersion!==1||result.user_id!==actor||
       result.mailId!=='stamina-supply-v1'||typeof result.claimed!=='boolean')fail('INVALID_RESPONSE');
    return result;
   });
  },
  stamina:async(action='read',requestId=null,quantity=null)=>{
   const actor=account?.user_id;
   const x=await accountRpc('astral_stamina',{p_action:action,p_request:requestId,p_quantity:quantity},action==='read');
    const bounded=(value,max)=>Number.isInteger(value)&&value>=0&&value<=max;
    if(x?.schemaVersion!==1||x.user_id!==actor||
       typeof x.serverAt!=='string'||!Number.isFinite(Date.parse(x.serverAt))||x.timeZone!=='Asia/Shanghai'||!bounded(x.pendingLevelRefills,41)||
       !Array.isArray(x.supplements)||x.supplements.length!==3||
       x.supplements.some((row,i)=>row?.tier!==i+1||row.restore!==[30,60,120][i]||
        typeof row.name!=='string'||!bounded(row.amount,2147483647))||x.naturalCap!==240||x.storageCap!==999||x.reserveCap!==720||!bounded(x.amount,999)||
       !bounded(x.reserve,720)||!bounded(x.held,x.amount)||!bounded(x.purchases,6)||
       x.nextPrice!==([30,30,60,60,100,100][x.purchases]??null)||
       typeof x.noonAvailable!=='boolean'||typeof x.eveningAvailable!=='boolean'||
       (x.nextAt!==null&&(typeof x.nextAt!=='string'||!Number.isFinite(Date.parse(x.nextAt)))))fail('INVALID_RESPONSE');
    return x;
  },
  accountLevel:async(action='read',step=null)=>{
   const actor=account?.user_id;
   const x=await accountRpc('astral_account_level_play',{p_action:action,p_step:step},action==='read');
   if(x?.schemaVersion!==1||x.user_id!==actor||
      !Number.isInteger(x.storyStep)||x.storyStep<0||x.storyStep>3||
      !Array.isArray(x.rewardClaims)||x.rewardClaims.some(n=>!Number.isInteger(n)||n<2||n>x.level)||
      !Number.isSafeInteger(x.level)||x.level<1||x.level>42||
      !Number.isSafeInteger(x.xp)||!Number.isSafeInteger(x.levelStartXp)||
      x.levelStartXp<0||x.levelStartXp>x.xp||x.xp>112200||
      (x.level===42?(x.nextLevelXp!==null||x.xp!==112200):
       (!Number.isSafeInteger(x.nextLevelXp)||x.nextLevelXp<=x.xp||x.nextLevelXp>112200)))fail('INVALID_RESPONSE');
   return x;
  },
  bond:async(id,action='read',level=null)=>{
   if(!/^CHR-[0-9]{6}$/.test(id)||!['read','talk','claim'].includes(action))fail('INVALID_ACTION');
   const actor=account?.user_id;
   const result=await accountRpc('astral_bond',{p_character:id,p_action:action,p_level:level},action==='read');
   if(result?.schemaVersion!==1||result.user_id!==actor||result.character_id!==id||
      !Number.isInteger(result.level)||result.level<1||result.level>50||!Number.isInteger(result.xp)||result.xp<0||result.xp>23360||
      result.hp!==(result.level-1)*120||result.attack!==(result.level-1)*36||
      typeof result.talkedToday!=='boolean'||!Array.isArray(result.claimed)||result.claimed.some(n=>![15,25,50].includes(n)||n>result.level))fail('INVALID_RESPONSE');
   return result;
  },
  weaponGrowth:async(action='read',payload={})=>{
   if(!['read','claim','train','ascend','equip','unequip'].includes(action))fail('INVALID_ACTION');
   const owner=account?.user_id;
   try{
    const result=await accountRpc('astral_weapon_growth',{...payload,p_action:action},action==='read');
    const model=globalThis.AstralWeaponGrowth;
    if(owner!==account?.user_id||!model)fail('INVALID_RESPONSE');
    return model.check(result,owner);
   }catch(error){
    if(action==='read'&&error.status===404)return {enabled:false};
    throw error;
   }
  },
  characterGrowth,characterDimensions,
  bounty:bountyRequest,
  materialInventory:()=>materialCall('inventory'),
  materialActions:()=>materialCall('actions'),
  materialExecute:id=>materialCall('execute',id),
  logout:()=>exclusive(async()=>{const access=session?.access,uid=account?.user_id;if(uid)clearOwnedRosterSnapshot(uid,store);clear();const savedCleared=await forget();if(!access)return {revoked:true,savedCleared};try{await request('/auth/v1/logout?scope=local',{method:'POST',access});return {revoked:true,savedCleared}}catch{return {revoked:false,savedCleared}}})
 })
}
return Object.freeze({create,projectUrl:URL_BASE,saveOwnedRosterSnapshot,loadOwnedRosterSnapshot,clearOwnedRosterSnapshot});
});

