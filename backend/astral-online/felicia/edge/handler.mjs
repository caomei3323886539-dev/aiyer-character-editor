const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STAGE='01-01';
const ORIGIN='https://appassets.androidplatform.net';
const fields=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===keys;
async function payload(req){
 if(!req.body||!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||''))throw Error('input');
 const reader=req.body.getReader(),decoder=new TextDecoder();let total=0,body='';
 try{for(;;){
   const {done,value}=await reader.read();if(done)break;
   if((total+=value.length)>16384){await reader.cancel();throw Error('input')}
   body+=decoder.decode(value,{stream:true});
 }}finally{reader.releaseLock()}
 return JSON.parse(body+decoder.decode());
}
export function handler({authorize,api}){
 return async req=>{
  const origin=req.headers.get('origin');
  const headers={'Cache-Control':'no-store','Vary':'Origin','Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'POST,OPTIONS'};
  if(origin===ORIGIN)headers['Access-Control-Allow-Origin']=origin;
  const reply=(status,value)=>Response.json(value,{status,headers});
  if(origin&&origin!==ORIGIN)return reply(403,{code:'ORIGIN_DENIED'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return reply(405,{code:'FELICIA_INVALID'});
  if(!api)return reply(503,{code:'FELICIA_NOT_OPEN'});
  const access=req.headers.get('authorization');
  if(!/^Bearer [^\s]+$/i.test(access||''))return reply(401,{code:'INVALID_SESSION'});
  let user;
  try{user=await authorize(access)}catch{return reply(503,{code:'UPSTREAM_UNAVAILABLE'})}
  if(!UUID.test(user?.id||''))return reply(401,{code:'INVALID_SESSION'});
  if(user.tester!==true)return reply(200,{available:false});
  try{
   const reqBody=await payload(req);
   if(reqBody?.action==='available'&&fields(reqBody,'action'))return reply(200,{available:await api.available(user.id,STAGE)});
   if(reqBody?.action==='start'&&fields(reqBody,'action,ids')&&reqBody.ids?.[0]==='CHR-900002')
    return reply(200,await api.start(user.id,{ids:reqBody.ids,stage:STAGE}));
   if(reqBody?.action==='finish'&&fields(reqBody,'action,battleId,commands,revision')&&UUID.test(reqBody.battleId)&&reqBody.revision===1){
    const {action,...command}=reqBody;
    return reply(200,await api.finish(user.id,command));
   }
   return reply(400,{code:'FELICIA_INVALID'});
  }catch(e){
   if(['expired','stale','snapshot','conflict','unapproved','owner'].includes(e.message))return reply(409,{code:'FELICIA_MATCH_CHANGED'});
   return reply(400,{code:'FELICIA_INVALID'});
  }
 };
}
