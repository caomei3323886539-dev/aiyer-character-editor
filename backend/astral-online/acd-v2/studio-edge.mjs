// Transport only. No authentication, database or activation shortcuts.
export const ACCEPTANCE_STUDIO_ORIGIN='https://astral-acd-v2-acceptance.dapperoasis16384.chatgpt.site';
export const ACCEPTANCE_EDGE_ORIGIN='https://ertlbibrsblzyhlijmir.supabase.co';
const localPrefix='/acd-v2/owner/';
const functionPath='/astral-acd-v2-review/';
const publicPath='/functions/v1'+functionPath;
const actions=['review','confirm'];
const vary='Origin, Access-Control-Request-Method, Access-Control-Request-Headers';
const responseHeaders={'cache-control':'no-store','x-content-type-options':'nosniff',vary};
const corsHeaders={...responseHeaders,'access-control-allow-origin':ACCEPTANCE_STUDIO_ORIGIN};
const deny=(status,error,originOK=false)=>Response.json({error},{status,headers:originOK?corsHeaders:responseHeaders});

// The browser receives these fixed routes, not a URL derived from the request,
// configuration entered by a player or candidate metadata.
export function makeAcceptanceEdgeFetch({fetcher=fetch}={}){
 return async (path,init)=>{
  const action=actions.find(a=>path===localPrefix+a);
  if(!action||init?.method!=='POST')throw Error('ACCEPTANCE_EDGE_ROUTE_NOT_ALLOWED');
  const h=new Headers(init.headers);
  return fetcher(ACCEPTANCE_EDGE_ORIGIN+publicPath+action,{
   method:'POST',mode:'cors',credentials:'omit',redirect:'error',cache:'no-store',
   referrerPolicy:'no-referrer',headers:{'content-type':'application/json',authorization:h.get('authorization')??''},
   body:init.body,signal:init.signal,
  });
 };
}

// Configure the hosted reviewer with ACCEPTANCE_STUDIO_ORIGIN, then pass its
// real handler here. Browser Origin is an extra restriction, not identity;
// the existing handler still checks the live Owner and MFA for both writes.
export function makeAcceptanceEdgeIngress({handle}){
 if(typeof handle!=='function')throw Error('ACCEPTANCE_EDGE_HANDLER_REQUIRED');
 return async req=>{
  const u=new URL(req.url);
  const ok=req.headers.get('origin')===ACCEPTANCE_STUDIO_ORIGIN;
  const action=actions.find(a=>u.pathname===publicPath+a||u.pathname===functionPath+a);
  if(!action||u.search||u.hash)return deny(404,'NOT_FOUND',ok);
  if(!ok)return deny(403,'ORIGIN_NOT_ALLOWED');
  if(req.method==='OPTIONS'){
   const list=(req.headers.get('access-control-request-headers')??'').toLowerCase().split(',').map(x=>x.trim()).sort();
   if(req.headers.get('access-control-request-method')!=='POST'||list.join(',')!=='authorization,content-type')
    return deny(403,'PREFLIGHT_NOT_ALLOWED',true);
   return new Response(null,{status:204,headers:{...corsHeaders,
    'access-control-allow-methods':'POST','access-control-allow-headers':'authorization,content-type'}});
  }
  if(req.method!=='POST')return deny(405,'METHOD_NOT_ALLOWED',true);
  const headers=new Headers({origin:ACCEPTANCE_STUDIO_ORIGIN});
  for(const h of ['content-type','authorization']){
   const value=req.headers.get(h);if(value!==null)headers.set(h,value);
  }
  try{
   // No network request: route into the existing bounded same-origin handler.
   const forwarded=new Request(ACCEPTANCE_STUDIO_ORIGIN+localPrefix+action,{
    method:'POST',headers,body:req.body,duplex:'half',signal:req.signal,
   });
   const result=await handle(forwarded);
   if(result.status>=300&&result.status<400)return deny(503,'ACCEPTANCE_SERVICE_UNAVAILABLE',true);
   return new Response(result.body,{status:result.status,
    headers:{...corsHeaders,'content-type':'application/json; charset=utf-8'}});
  }catch{return deny(503,'ACCEPTANCE_SERVICE_UNAVAILABLE',true)}
 };
}
