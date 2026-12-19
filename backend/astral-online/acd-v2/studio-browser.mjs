// Browser bridge. Reuse the Studio's existing session callback. Stores
// neither credentials nor approvals in localStorage, and never issues roles.
const path='/acd-v2/owner/';
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const sha=/^[0-9a-f]{64}$/;
const fail=message=>{throw Error(message)};
export function makeAcceptanceStudioClient({getAccessToken,fetcher=fetch,clock=Date.now}){
 let preview=null, epoch=0, confirming=false;
 const reset=()=>{epoch++;preview=null};
 async function call(action,body,current){
  const accessToken=await getAccessToken();
  if(current!==epoch)fail("REVIEW_SUPERSEDED");
  if(typeof accessToken!=='string'||!accessToken)fail('OWNER_SESSION_REQUIRED');
  const r=await fetcher(path+action,{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',
   headers:{'content-type':'application/json',authorization:'Bearer '+accessToken},body:JSON.stringify(body)});
  const data=await r.json();
  if(!r.ok)fail(data.error||'ACCEPTANCE_SERVICE_UNAVAILABLE');
  return data;
 }
 return {
  reset,
  async review(requestId){
   if(confirming)fail('CONFIRMATION_IN_PROGRESS');
   reset();
   const current=epoch;
   const result=await call('review',{requestId},current);
   if(current!==epoch)fail('REVIEW_SUPERSEDED');
   if(result.target!=='isolated-acceptance'||result.requestId!==requestId||result.activationReady!==false)
    fail('INVALID_REVIEW_RESPONSE');
   if(result.status==='POOL_REVIEW_ONLY'){
    if(result.reviewId!==null||result.authorizationReady!==false)fail('INVALID_REVIEW_RESPONSE');
    return {...result,canConfirm:false};
   }
   if(typeof result.reviewId!=='string'||!uuid.test(result.reviewId)||
    typeof result.reviewSha256!=='string'||!sha.test(result.reviewSha256)||
    !Number.isSafeInteger(result.expiresAt)||result.expiresAt<=clock())fail('INVALID_REVIEW_RESPONSE');
   preview={reviewId:result.reviewId,reviewSha256:result.reviewSha256,expiresAt:result.expiresAt};
   return {...result,canConfirm:true};
  },
  async confirm(){
   if(confirming)fail('CONFIRMATION_IN_PROGRESS');
   if(!preview||clock()>=preview.expiresAt){reset();fail('REVIEW_NOT_CONFIRMABLE')}
   confirming=true;
   const {reviewId,reviewSha256}=preview;
   const current=epoch;
   try{
    const result=await call('confirm',{reviewId,reviewSha256},current);
    if(current!==epoch)fail('REVIEW_SUPERSEDED');
    if(result.authorizationId!==reviewId||result.status!=='AUTHORIZED_NOT_ACTIVATED')fail('INVALID_CONFIRMATION_RESPONSE');
    reset();
    return result;
   }catch(e){
    if(current===epoch&&['OWNER_SESSION_REQUIRED','BATCH_REVIEW_INVALID','BATCH_REVIEW_CHANGED',
      'CANDIDATE_REVIEW_CHANGED','BATCH_OWNER_SESSION_CHANGED'].includes(e?.message))reset();
    throw e;
   }finally{confirming=false}
  }
 };
}
