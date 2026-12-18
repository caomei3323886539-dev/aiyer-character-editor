const STAGE='ertlbibrsblzyhlijmir';
const base='https://'+STAGE+'.supabase.co';
if(Deno.env.get('SUPABASE_URL')!==base)throw Error('Isolated project required');
const anon=Deno.env.get('SUPABASE_ANON_KEY');
const secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
export const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function call(path,method,body,token='',admin=false){
 const key=admin?secret:anon;
 const headers={apikey:key,Accept:'application/json'};
 if(admin||token)headers.Authorization=admin?'Bearer '+key:token;
 if(body!==undefined)headers['Content-Type']='application/json';
 const r=await fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(8000),redirect:'error'});
 const response=await r.json();
 if(!r.ok)throw Object.assign(Error(response?.message||'upstream'),{status:r.status});
 return response;
}
export async function identity(token){
 if(!/^Bearer [A-Za-z0-9._-]{20,8192}$/.test(token||''))return null;
 try{
  const u=await call('/auth/v1/user','GET',undefined,token);
  const b=token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
  const claims=JSON.parse(atob(b.padEnd(Math.ceil(b.length/4)*4,'=')));
  if(u.id!==claims.sub||!UUID.test(u.id)||!UUID.test(claims.session_id)||u.is_anonymous!==false||!u.email_confirmed_at)return null;
  return {id:u.id,session:claims.session_id};
 }catch(e){if(e.status===400||e.status===401||e.status===403)return null;throw e}
}
export function flow(who,act,meta={}){
 return call('/rest/v1/rpc/astral_felicia_stage','POST',{u:who.id,sess:who.session,act,meta},'',true);
}
