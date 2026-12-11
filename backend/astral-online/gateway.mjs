// Astral Online Alpha 2. Server-only credentials; Node 22+, no dependencies.
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
class Fault extends Error { constructor(status,code){super(code);this.status=status;this.code=code} }
const fail=(status,code)=>{throw new Fault(status,code)};
const accountFields='user_id,uid,nickname,status,authority,created_at';
const catalogFields='character_id,revision,schema_version,display_name,element,role,profile,battle_config,asset_manifest';
function token(req){const v=req.headers.authorization||'';const m=/^Bearer ([A-Za-z0-9._~-]{20,8192})$/.exec(v);if(!m)fail(401,'AUTH_REQUIRED');return m[1]}
async function body(req){if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))fail(415,'JSON_REQUIRED');let n=0;const chunks=[];for await(const part of req){n+=part.length;if(n>4096)fail(413,'BODY_TOO_LARGE');chunks.push(part)}try{const x=JSON.parse(Buffer.concat(chunks));if(!x||typeof x!=='object'||Array.isArray(x))throw Error();return x}catch{fail(400,'INVALID_JSON')}}
export function createGateway({url,publicKey,serviceKey,allowedOrigins=[],fetcher=fetch}){
 const base=new URL(url);if(base.protocol!=='https:'||base.username||base.password||base.pathname!=='/'||base.search||base.hash||!publicKey||!serviceKey||publicKey===serviceKey)throw Error('Invalid server configuration');
 const origin=base.origin, origins=new Set(allowedOrigins);
 async function call(path,{method='GET',access,privileged=false,data,prefer}={}){
  const headers={apikey:privileged?serviceKey:publicKey,Accept:'application/json'};
  if(access)headers.Authorization='Bearer '+access;
  // Legacy JWT service keys also require Bearer. New sb_secret keys use apikey only.
  if(privileged&&!serviceKey.startsWith('sb_secret_'))headers.Authorization='Bearer '+serviceKey;
  if(path.startsWith('/rest/v1/')){headers['Accept-Profile']='astral_online';headers['Content-Profile']='astral_online'}
  if(data!==undefined)headers['Content-Type']='application/json';
  if(prefer)headers.Prefer=prefer;
  let res;try{res=await fetcher(origin+path,{method,headers,body:data===undefined?undefined:JSON.stringify(data),redirect:'error',signal:AbortSignal.timeout(8000)})}catch{fail(503,'UPSTREAM_UNAVAILABLE')}
  if(!res.ok){if(path==='/auth/v1/user'&&[401,403].includes(res.status))fail(401,'INVALID_SESSION');if(res.status===429)fail(429,'RATE_LIMITED');fail(503,'UPSTREAM_REJECTED')}
  if(res.status===204||res.headers.get('content-length')==='0')return null;
  try{return await res.json()}catch{if(method==='POST'&&prefer?.includes('return=minimal'))return null;fail(503,'INVALID_UPSTREAM')}
 }
 async function identity(req){
  const access=token(req),u=await call('/auth/v1/user',{access});
  if(!u||!UUID.test(u.id)||u.role!=='authenticated'||u.is_anonymous!==false||typeof u.email_confirmed_at!=='string'||!Number.isFinite(Date.parse(u.email_confirmed_at)))fail(403,'VERIFIED_ACCOUNT_REQUIRED');
  return {access,id:u.id};
 }
 async function own({access,id}){const rows=await call('/rest/v1/accounts?select='+accountFields+'&user_id=eq.'+encodeURIComponent(id),{access});if(!Array.isArray(rows)||rows.length>1||rows.some(x=>x.user_id!==id))fail(503,'INVALID_ACCOUNT_RESPONSE');return rows[0]||null}
 async function active(who){const a=await own(who);if(!a)fail(409,'ACCOUNT_NOT_PROVISIONED');if(a.status!=='active')fail(403,'ACCOUNT_INACTIVE');return a}
 return createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Vary','Origin');
  const send=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(value))};
  try{
   const o=req.headers.origin;if(o){if(!origins.has(o))fail(403,'ORIGIN_DENIED');res.setHeader('Access-Control-Allow-Origin',o)}
   if(req.method==='OPTIONS'){res.writeHead(204,{'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Max-Age':'300'});res.end();return}
   const path=req.url;if(path==='/health'&&req.method==='GET')return send(200,{status:'ok',version:'alpha2'});
   if(path==='/v1/catalog'&&req.method==='GET'){const rows=await call('/rest/v1/character_versions?select='+catalogFields+'&order=character_id.asc&limit=1000');if(!Array.isArray(rows))fail(503,'INVALID_CATALOG');return send(200,{characters:rows})}
   if(path==='/v1/account'&&req.method==='POST'){
    const who=await identity(req),x=await body(req);
    if(Object.keys(x).length!==1||typeof x.nickname!=='string')fail(400,'INVALID_ACCOUNT_INPUT');
    const nickname=x.nickname.trim();if([...nickname].length<1||[...nickname].length>40||/[\u0000-\u001f\u007f]/.test(nickname))fail(400,'INVALID_NICKNAME');
    let a=await own(who);if(!a){await call('/rest/v1/accounts?on_conflict=user_id',{method:'POST',privileged:true,data:{user_id:who.id,nickname},prefer:'resolution=ignore-duplicates,return=minimal'});a=await active(who)}
    if(a.status!=='active')fail(403,'ACCOUNT_INACTIVE');return send(200,{account:a})
   }
   if(path==='/v1/account'&&req.method==='GET'){return send(200,{account:await active(await identity(req))})}
   if(path==='/v1/collection'&&req.method==='GET'){
    const who=await identity(req);await active(who);const rows=await call('/rest/v1/player_characters?select=character_id,acquired_at,acquired_via,level,breakthrough&user_id=eq.'+encodeURIComponent(who.id)+'&order=character_id.asc&limit=1000',{access:who.access});if(!Array.isArray(rows))fail(503,'INVALID_COLLECTION');return send(200,{characters:rows})
   }
   fail(404,'NOT_FOUND')
  }catch(e){if(!res.headersSent)send(e instanceof Fault?e.status:500,{error:e instanceof Fault?e.code:'INTERNAL_ERROR'});else res.end()}
 })
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const server=createGateway({url:process.env.ASTRAL_AUTH_URL,publicKey:process.env.ASTRAL_PUBLIC_KEY,serviceKey:process.env.ASTRAL_SERVICE_KEY,allowedOrigins:(process.env.ASTRAL_ALLOWED_ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean)});
 server.requestTimeout=15000;server.headersTimeout=10000;server.listen(Number(process.env.PORT||8080),'0.0.0.0');
}
