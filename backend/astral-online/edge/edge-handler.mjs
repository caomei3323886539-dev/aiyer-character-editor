// Astral Online Alpha 2 / hosted edge gateway. No embedded credentials.
import {catalogForBattleProtocol, R2_PROTOCOL} from '../slaytia-release-compat.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
class Fault extends Error {constructor(status,code){super(code);this.status=status;this.code=code}}
const fail=(status,code)=>{throw new Fault(status,code)};
async function readBody(req){
 if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||''))fail(415,'JSON_REQUIRED');
 if(!req.body)fail(400,'INVALID_JSON');
 const reader=req.body.getReader();let size=0;const parts=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>4096){await reader.cancel();fail(413,'BODY_TOO_LARGE')}parts.push(value)}}finally{reader.releaseLock()}
 const buf=new Uint8Array(size);let offset=0;for(const part of parts){buf.set(part,offset);offset+=part.length}
 try{const x=JSON.parse(new TextDecoder().decode(buf));if(!x||typeof x!=='object'||Array.isArray(x))throw Error();return x}catch{fail(400,'INVALID_JSON')}
}
export function makeHandler({url,publicKey,serviceKey,allowedOrigins=[],fetcher=fetch}){
 const base=new URL(url);if(base.protocol!=='https:'||!publicKey||!serviceKey||publicKey===serviceKey)throw Error('Invalid server configuration');
 const origins=new Set(allowedOrigins);
 async function call(path,{access,privileged=false,data}={}){
  const key=privileged?serviceKey:publicKey,headers={apikey:key,Accept:'application/json'};
  if(access)headers.Authorization='Bearer '+access;
  else if(privileged&&!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key;
  if(data!==undefined)headers['Content-Type']='application/json';
  let res;try{res=await fetcher(base.origin+path,{method:data===undefined?'GET':'POST',headers,body:data===undefined?undefined:JSON.stringify(data),redirect:'error',signal:AbortSignal.timeout(8000)})}catch{fail(503,'UPSTREAM_UNAVAILABLE')}
  if(!res.ok){if(path==='/auth/v1/user'&&[400,401,403].includes(res.status))fail(401,'INVALID_SESSION');if(res.status===429)fail(429,'RATE_LIMITED');fail(503,'UPSTREAM_REJECTED')}
  if(res.status===204)return null;const raw=await res.text();if(!raw)return null;try{return JSON.parse(raw)}catch{fail(503,'INVALID_UPSTREAM')}
 }
 const rpc=(name,opt={})=>call('/rest/v1/rpc/'+name,{data:{},...opt});
 async function identity(req){
  const m=/^Bearer ([A-Za-z0-9._~-]{20,8192})$/.exec(req.headers.get('authorization')||'');if(!m)fail(401,'AUTH_REQUIRED');
  const access=m[1],u=await call('/auth/v1/user',{access});
  if(!u||!UUID.test(u.id)||u.role!=='authenticated'||u.is_anonymous!==false||typeof u.email_confirmed_at!=='string'||!Number.isFinite(Date.parse(u.email_confirmed_at)))fail(403,'VERIFIED_ACCOUNT_REQUIRED');
  return {id:u.id,access}
 }
 async function own(who){const a=await rpc('astral_account',{access:who.access});if(a!==null&&(typeof a!=='object'||a.user_id!==who.id))fail(503,'INVALID_ACCOUNT_RESPONSE');return a}
 async function active(who){const a=await own(who);if(!a)fail(409,'ACCOUNT_NOT_PROVISIONED');if(a.status!=='active')fail(403,'ACCOUNT_INACTIVE');return a}
 return async req=>{
  const headers=new Headers({'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff','Vary':'Origin'});
  const send=(status,data)=>new Response(JSON.stringify(data),{status,headers});
  try{
   const o=req.headers.get('origin');if(o){if(!origins.has(o))fail(403,'ORIGIN_DENIED');headers.set('Access-Control-Allow-Origin',o)}
   if(req.method==='OPTIONS'){headers.set('Access-Control-Allow-Methods','GET, POST, OPTIONS');headers.set('Access-Control-Allow-Headers','Authorization, Content-Type, apikey, x-client-info');headers.set('Access-Control-Max-Age','300');return new Response(null,{status:204,headers})}
   const u=new URL(req.url);if(u.search)fail(404,'NOT_FOUND');
   const path=u.pathname.replace(/^\/(?:functions\/v1\/)?astral-account(?=\/|$)/,'');
   if(path==='/health'&&req.method==='GET')return send(200,{status:'ok',version:'alpha2-edge'});
   if((path==='/v1/world-catalog'||path==='/v2/world-catalog')&&req.method==='GET'){const rows=await rpc('astral_world_catalog');if(!Array.isArray(rows)||rows.length>1000)fail(503,'INVALID_WORLD_CATALOG');return send(200,{schema:1,characters:catalogForBattleProtocol(rows,path==='/v2/world-catalog'?R2_PROTOCOL:null)})}
   if(path==='/v1/catalog'&&req.method==='GET'){const rows=await rpc('astral_catalog');if(!Array.isArray(rows))fail(503,'INVALID_CATALOG');return send(200,{characters:rows})}
   if(path==='/v1/account'&&req.method==='POST'){
    const who=await identity(req),x=await readBody(req);
    if(Object.keys(x).length!==1||typeof x.nickname!=='string')fail(400,'INVALID_ACCOUNT_INPUT');
    const nickname=x.nickname.trim();if([...nickname].length<1||[...nickname].length>40||/[\u0000-\u001f\u007f]/.test(nickname))fail(400,'INVALID_NICKNAME');
    let a=await own(who);if(!a){await rpc('astral_provision',{privileged:true,data:{p_user_id:who.id,p_nickname:nickname}});a=await active(who)}
    if(a.status!=='active')fail(403,'ACCOUNT_INACTIVE');return send(200,{account:a})
   }
   if(path==='/v1/account'&&req.method==='GET')return send(200,{account:await active(await identity(req))});
   if(path==='/v1/wallet'&&req.method==='GET'){
    const who=await identity(req);await active(who);const x=await rpc('astral_wallet',{access:who.access});
    const amount=/^(0|[1-9][0-9]{0,14})$/, delta=/^-?[1-9][0-9]{0,14}$/;
    if(x?.schema!==1||!x.balances||!Array.isArray(x.entries)||x.entries.length>20)fail(503,'INVALID_WALLET');
    const {inmana,starstone}=x.balances;
    if(typeof inmana!=='string'||!amount.test(inmana)||typeof starstone!=='string'||!amount.test(starstone))fail(503,'INVALID_WALLET');
    const entries=x.entries.map(e=>{
     if(!e||!['inmana','starstone'].includes(e.currency)||!['award','spend','adjustment'].includes(e.reason)||
        typeof e.delta!=='string'||!delta.test(e.delta)||(e.reason==='award'&&e.delta[0]==='-')||(e.reason==='spend'&&e.delta[0]!=='-')||
        typeof e.createdAt!=='string'||e.createdAt.length>40||!Number.isFinite(Date.parse(e.createdAt)))fail(503,'INVALID_WALLET');
     const {currency,delta:change,reason,createdAt}=e;return {currency,delta:change,reason,createdAt}
    });
    return send(200,{schema:1,balances:{inmana,starstone},entries});
   }
   if(path==='/v1/collection'&&req.method==='GET'){const who=await identity(req);await active(who);const rows=await rpc('astral_collection',{access:who.access});if(!Array.isArray(rows))fail(503,'INVALID_COLLECTION');return send(200,{characters:rows})}
   fail(404,'NOT_FOUND')
  }catch(e){return send(e instanceof Fault?e.status:500,{error:e instanceof Fault?e.code:'INTERNAL_ERROR'})}
 }
}
