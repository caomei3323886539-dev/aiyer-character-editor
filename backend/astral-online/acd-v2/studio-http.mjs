import {makeAcceptanceOwnerConfirmation} from './owner-confirmation.mjs';

const PRE='/acd-v2/owner/';
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const sha=/^[0-9a-f]{64}$/;
const matches=(re,x)=>typeof x==='string'&&re.test(x);
const responses={
 BATCH_CANDIDATE_MISSING:404,
 BATCH_CANDIDATE_MISMATCH:409,
 BATCH_REVIEW_INVALID:409,
 BATCH_REVIEW_CHANGED:409,
 BATCH_OWNER_SESSION_CHANGED:403,
 STUDIO_STORAGE_UNAVAILABLE:503,
 CANDIDATE_REVIEW_CHANGED:409,
 RECRUITMENT_CONFIG_CHANGED:409,
 POOL_TARGET_NOT_IN_APPROVED_ROSTER:409,
};
const noStore={'cache-control':'no-store','x-content-type-options':'nosniff'};
const json=(status,body)=>Response.json(body,{status,headers:noStore});
const fail=(status,code)=>json(status,{error:code});
async function readBody(request) {
 const reader=request.body?.getReader();
 if(!reader)throw Error('INVALID_REQUEST');
 const parts=[];
 let total=0;
 try {
  while(true){
   const {value,done}=await reader.read();
   if(done)break;
   total+=value.byteLength;
   if(total>2048){await reader.cancel();throw Error('INVALID_REQUEST')}
   parts.push(Buffer.from(value));
  }
 } finally { reader.releaseLock() }
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts,total)));
}

// This is an acceptance-only HTTP adapter; it doesn't bind a listener or
// provision any backend access. Deploy only behind the trusted staging host.
export function makeAcceptanceStudioHandler({origin,confirmation}){
 const url=new URL(origin);
 if(url.protocol!=='https:'||url.origin!==origin)throw Error('INVALID_STUDIO_ORIGIN');
 const controller=makeAcceptanceOwnerConfirmation(confirmation);
 return async function handle(request){
  const target=new URL(request.url);
  const action=target.pathname===PRE+'review'?'review':target.pathname===PRE+'confirm'?'confirm':null;
  if(!action||target.search||target.origin!==origin)return fail(404,'NOT_FOUND');
  if(request.method!=='POST')return fail(405,'METHOD_NOT_ALLOWED');
  if(request.headers.get('origin')!==origin)return fail(403,'ORIGIN_NOT_ALLOWED');
  if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return fail(415,'JSON_REQUIRED');
  const h=request.headers.get('authorization');
  const found=h?.match(/^Bearer ([A-Za-z0-9._~-]{20,8192})$/);
  if(!found)return fail(401,'OWNER_SESSION_REQUIRED');
  let b;
  try{b=await readBody(request)}catch{return fail(400,'INVALID_REQUEST')}
  const valid=b&&Object.getPrototypeOf(b)===Object.prototype&&(
   action==='review'?Object.keys(b).length===1&&matches(uuid,b.requestId):
   Object.keys(b).length===2&&matches(uuid,b.reviewId)&&matches(sha,b.reviewSha256));
  if(!valid)return fail(400,'INVALID_REQUEST');
  try {
   // No client controls for target, key, roles, CI, or auth.
   return json(200,await controller[action]({...b,accessToken:found[1]}));
  }catch(e){
   const key=typeof e?.message==='string'?e.message:'';
   if(Object.hasOwn(responses,key))return fail(responses[key],key);
   if(/^Publisher runtime: (verified identity required|verified TOTP MFA required|active administrator required|active Owner required|live operator MFA session required|MFA token required)$/.test(key))
    return fail(403,'OWNER_SESSION_REQUIRED');
   // Never expose upstream errors, credentials, SQL, or unverified messages.
   return fail(503,'ACCEPTANCE_SERVICE_UNAVAILABLE');
  }
 };
}
