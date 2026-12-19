// Staging-only, read-only diagnostic. Never use this endpoint as permission to issue.
export const studioSite='https://astral-acd-v2-acceptance.dapperoasis16384.chatgpt.site';
export const stageProject='https://ertlbibrsblzyhlijmir.supabase.co';
export const readinessName='astral-acd-v2-readiness';
const path='/'+readinessName;
const headers={'cache-control':'no-store','x-content-type-options':'nosniff',
 vary:'Origin, Access-Control-Request-Method, Access-Control-Request-Headers'};
const cors={...headers,'access-control-allow-origin':studioSite};
const response=(status,body,allowed=false)=>Response.json(body,{status,headers:allowed?cors:headers});

export function makeReadinessHandler({projectUrl,publicKey,fetcher=fetch}){
 if(projectUrl!==stageProject||typeof publicKey!=='string'||!/^sb_publishable_[a-zA-Z0-9_-]+$/.test(publicKey))
  throw Error('STAGING_READINESS_CONFIG_REQUIRED');
 return async req=>{
  const u=new URL(req.url),allowed=req.headers.get('origin')===studioSite;
  if(u.search||u.hash||![path,'/functions/v1'+path].includes(u.pathname))
   return response(404,{error:'NOT_FOUND'},allowed);
  if(!allowed)return response(403,{error:'ORIGIN_NOT_ALLOWED'});
  if(req.method==='OPTIONS'){
   if(req.headers.get('access-control-request-method')!=='GET'||
    req.headers.get('access-control-request-headers')?.toLowerCase().trim()!=='authorization')
    return response(403,{error:'PREFLIGHT_NOT_ALLOWED'},true);
   return new Response(null,{status:204,headers:{...cors,
    'access-control-allow-methods':'GET','access-control-allow-headers':'authorization'}});
  }
  if(req.method!=='GET')return response(405,{error:'METHOD_NOT_ALLOWED'},true);
  const auth=req.headers.get('authorization');
  if(!/^Bearer [A-Za-z0-9._~-]{20,8192}$/.test(auth??''))
   return response(401,{error:'OWNER_SESSION_REQUIRED'},true);
  try{
   const status=await fetcher(stageProject+'/rest/v1/rpc/astral_operator_status',{
    method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),
    headers:{authorization:auth,apikey:publicKey,'content-type':'application/json',accept:'application/json'},
    body:'{}',
   });
   if(status.status===401||status.status===403)return response(403,{error:'OWNER_MFA_REQUIRED'},true);
   if(!status.ok)return response(503,{error:'READINESS_UNAVAILABLE'},true);
   const reader=status.body?.getReader();
   if(!reader)return response(503,{error:'READINESS_UNAVAILABLE'},true);
   const decoder=new TextDecoder('utf-8',{fatal:true});let text='',size=0;
   try{
    for(;;){
     const {value,done}=await reader.read();if(done)break;
     size+=value.byteLength;if(size>4096)throw Error();
     text+=decoder.decode(value,{stream:true});
    }
    text+=decoder.decode();
   }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
   const state=JSON.parse(text);
   if(state?.schemaVersion!==1||state?.authority!=='owner'||state?.sessionActive!==true||
    state?.totpBound!==true||state?.mfaSession!==true)
    return response(403,{error:'OWNER_MFA_REQUIRED'},true);
   if(typeof state.issuanceEnabled!=='boolean'||typeof state.authorityKeyConfigured!=='boolean')
    return response(503,{error:'READINESS_UNAVAILABLE'},true);
   // This pilot has no review, activation or rollback route. Even if the
   // configured key or legacy release lock changes, these capabilities stay false.
   return response(200,{schema:'acrc-readiness/1',target:'isolated-acceptance',ownerMfaVerified:true,
    authorityKeyConfigured:state.authorityKeyConfigured,issuanceLocked:!state.issuanceEnabled,
    capabilities:{oneClickRelease:false,ownerApproval:false,rollback:false},
    blockers:[...(!state.authorityKeyConfigured?['STAGE_SIGNING_KEY_NOT_CONFIGURED']:[]),
     ...(!state.issuanceEnabled?['STAGE_ISSUANCE_LOCKED']:[]),'APPROVAL_TRANSPORT_NOT_ACTIVATED',
     'ROLLBACK_EXECUTION_NOT_CONNECTED']},true);
  }catch{return response(503,{error:'READINESS_UNAVAILABLE'},true)}
 };
}
