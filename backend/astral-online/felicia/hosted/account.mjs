import {call,identity,flow} from './common.mjs';
const origin='https://appassets.androidplatform.net';
Deno.serve(async req=>{
 const o=req.headers.get('origin'),headers={'Cache-Control':'no-store','Vary':'Origin','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'GET, POST, OPTIONS'};
 if(o===origin)headers['Access-Control-Allow-Origin']=o;
 const send=(code,obj)=>Response.json(obj,{status:code,headers});
 if(o&&o!==origin)return send(403,{code:'ORIGIN_DENIED'});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 const path=new URL(req.url).pathname.replace(/^\/(?:functions\/v1\/)?astral-account(?=\/|$)/,'');
 try{
  if(path==='/health'&&req.method==='GET')return send(200,{status:'ok',environment:'isolated-acceptance'});
  if(path==='/v1/world-catalog'&&req.method==='GET'){
   const rows=await call('/rest/v1/rpc/astral_catalog','POST',{});
   return send(200,{schema:1,characters:rows.map(({battle_config,...r})=>({...r,battle_config:{skills:battle_config.skills.map(({name})=>({name}))}}))});
  }
  const who=await identity(req.headers.get('authorization'));
  if(!who)return send(401,{code:'INVALID_SESSION'});
  if(path==='/v1/account'&&req.method==='GET')return send(200,{account:await flow(who,'account')});
  if(['/v1/account','/v1/account/provision'].includes(path)&&req.method==='POST'){
   const input=await req.text();if(input.length>1000)return send(400,{code:'INVALID_NICKNAME'});
   const nickname=JSON.parse(input)?.nickname?.trim();
   if(!nickname||[...nickname].length>40||/[\x00-\x1f]/.test(nickname))return send(400,{code:'INVALID_NICKNAME'});
   return send(200,{account:await flow(who,'provision',{nickname})});
  }
  if(path==='/v1/collection'&&req.method==='GET')return send(200,{characters:await flow(who,'collection')});
  return send(404,{code:'NOT_FOUND'});
 }catch(e){
  const code=e.message;
  if(code==='ACCOUNT_NOT_PROVISIONED')return send(409,{code});
  if(code==='STAGE_FORBIDDEN')return send(403,{code:'ACCOUNT_INACTIVE'});
  return send(503,{code:'UPSTREAM_UNAVAILABLE'});
 }
});
