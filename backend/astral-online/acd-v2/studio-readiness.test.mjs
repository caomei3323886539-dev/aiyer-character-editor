import test from 'node:test';
import assert from 'node:assert/strict';
import {makeReadinessHandler,studioSite,stageProject,readinessName} from './studio-readiness.mjs';
const cfg={projectUrl:stageProject,publicKey:'sb_publishable_fixture'};
const token='Bearer '+('a'.repeat(26));
const good={schemaVersion:1,authority:'owner',sessionActive:true,totpBound:true,mfaSession:true,authorityKeyConfigured:false,issuanceEnabled:false};
function req({method='GET',origin=studioSite,auth=token,path='/functions/v1/'+readinessName,extra={}}={}){
 return new Request(stageProject+path,{method,headers:{origin,...(auth?{authorization:auth}:{}),...extra}});
}
test('pins the exact staging target and unlike a role service exposes no write route',async()=>{
 assert.throws(()=>makeReadinessHandler({...cfg,projectUrl:'https://example.org'}));
 let count=0;const handle=makeReadinessHandler({...cfg,fetcher:()=>{count++;}});
 assert.equal((await handle(req({method:'POST'}))).status,405);
 assert.equal((await handle(req({path:'/functions/v1/'+readinessName+'/activate'}))).status,404);
 assert.equal((await handle(req({path:'/functions/v1/'+readinessName+'?target=production'}))).status,404);
 assert.equal((await handle(req({origin:'https://example.org'}))).headers.get('access-control-allow-origin'),null);
 assert.equal((await handle(req({auth:''}))).status,401);
 assert.equal((await handle(req({method:'OPTIONS',auth:'',extra:{'access-control-request-method':'GET','access-control-request-headers':'authorization'}}))).status,204);
 assert.equal(count,0);
});
test('Owner MFA status is obtained from the staging RPC; actions stay disabled even if lock changes',async()=>{
 for(const issuanceEnabled of [false,true]){
  const fetched=[];
  const handle=makeReadinessHandler({...cfg,fetcher:async(url,init)=>{
   fetched.push([url,init]);return Response.json({...good,issuanceEnabled,authorityKeyConfigured:issuanceEnabled,privateField:'never returned'});
  }});
  const r=await handle(req());
  assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');
  assert.deepEqual((await r.clone().json()).capabilities,{oneClickRelease:false,ownerApproval:false,rollback:false});
  assert.equal((await r.clone().json()).issuanceLocked,!issuanceEnabled);
  assert.ok(!(await r.text()).includes('never returned'));
  assert.equal(fetched[0][0],stageProject+'/rest/v1/rpc/astral_operator_status');
  assert.equal(fetched[0][1].redirect,'error');
 }
});
test('ordinary operators, stale sessions, missing verification and oversized status are denied',async()=>{
 for(const changed of [{authority:'admin'},{sessionActive:false},{mfaSession:false},{totpBound:false}]){
  const handle=makeReadinessHandler({...cfg,fetcher:async()=>Response.json({...good,...changed})});
  assert.equal((await handle(req())).status,403);
 }
 const denied=makeReadinessHandler({...cfg,fetcher:async()=>new Response('',{status:401})});
 assert.equal((await denied(req())).status,403);
 const tooBig=makeReadinessHandler({...cfg,fetcher:async()=>Response.json({pad:'x'.repeat(4500)})});
 assert.equal((await tooBig(req())).status,503);
});
