import test from 'node:test';
import assert from 'node:assert/strict';
import {ACCEPTANCE_EDGE_ORIGIN as edge,ACCEPTANCE_STUDIO_ORIGIN as site,
 makeAcceptanceEdgeFetch,makeAcceptanceEdgeIngress} from './studio-edge.mjs';
import {makeAcceptanceStudioHandler} from './studio-http.mjs';

const prefix='/functions/v1/astral-acd-v2-review/';
const requestId='00000000-0000-4000-8000-000000000001';
const make=(path='review',init={})=>new Request(edge+prefix+path,init);

test('preflight allows only the acceptance site and the two approved request headers',async()=>{
 let calls=0;
 const handle=makeAcceptanceEdgeIngress({handle:()=>{calls++}});
 const headers={origin:site,'access-control-request-method':'POST',
  'access-control-request-headers':'Content-Type, Authorization'};
 const pre=await handle(make('review',{method:'OPTIONS',headers}));
 assert.equal(pre.status,204);assert.equal(pre.headers.get('access-control-allow-origin'),site);
 assert.equal(pre.headers.get('access-control-allow-credentials'),null);
 assert.equal(pre.headers.get('access-control-allow-methods'),'POST');
 for(const origin of ['null',site+'.example.org','https://astral-acd-studio.dapperoasis16384.chatgpt.site']){
  const denied=await handle(make('review',{method:'OPTIONS',headers:{...headers,origin}}));
  assert.equal(denied.status,403);assert.equal(denied.headers.get('access-control-allow-origin'),null);
 }
 assert.equal((await handle(make('confirm',{method:'OPTIONS',
  headers:{...headers,'access-control-request-headers':'authorization,content-type,x-target'}}))).status,403);
 assert.equal((await handle(make('activate',{method:'OPTIONS',headers}))).status,404);
 assert.equal((await handle(make('review?target=production',{method:'OPTIONS',headers}))).status,404);
 assert.equal(calls,0);
});

test('browser transport never sends the bearer token to another URL, with cookies or on a redirect',async()=>{
 const seen=[];
 const fetcher=makeAcceptanceEdgeFetch({fetcher:async(...x)=>{seen.push(x);return Response.json({})}});
 const init={method:'POST',headers:{authorization:'Bearer a-test-token',cookie:'ignore',origin:'ignore'},
  credentials:'include',redirect:'follow',body:'{}'};
 for(const path of ['https://example.org/acd-v2/owner/review','/acd-v2/owner/activate','/acd-v2/owner/review?env=prod'])
  await assert.rejects(fetcher(path,init),/ACCEPTANCE_EDGE_ROUTE_NOT_ALLOWED/);
 await fetcher('/acd-v2/owner/confirm',init);
 assert.equal(seen.length,1);
 const [[url,opts]]=seen;
 assert.equal(url,edge+prefix+'confirm');assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');
 assert.deepEqual(opts.headers,{'content-type':'application/json',authorization:'Bearer a-test-token'});
});

test('hosted ingress preserves the existing body, bearer, Owner and MFA guards',async()=>{
 const inner=makeAcceptanceStudioHandler({origin:site,confirmation:{
  auth:{publicKey:'sb_publishable_test-fixture',fetcher:async()=>Response.json({id:requestId,role:'authenticated',is_anonymous:false,email_confirmed_at:'2026-01-01T00:00:00Z'})},
  ci:{},reviews:{},loadCandidate:()=>{throw Error('must not read candidate without Auth')},
 }});
 const ingress=makeAcceptanceEdgeIngress({handle:inner});
 const req=(body,bearer)=>make('review',{method:'POST',
  headers:{'content-type':'application/json',origin:site,...(bearer?{authorization:'Bearer '+bearer}:{})},body});
 const missing=await ingress(req(JSON.stringify({requestId})));
 assert.equal(missing.status,401);assert.equal(missing.headers.get('access-control-allow-origin'),site);
 assert.equal((await missing.json()).error,'OWNER_SESSION_REQUIRED');
 const junk='x'.repeat(25);
 const tooLong=await ingress(req(JSON.stringify({requestId,pad:' '.repeat(2100)}),junk));
 assert.equal(tooLong.status,400);assert.equal((await tooLong.json()).error,'INVALID_REQUEST');
 const rejected=await ingress(req(JSON.stringify({requestId}),junk));
 assert.equal(rejected.status,403);assert.equal((await rejected.json()).error,'OWNER_SESSION_REQUIRED');
});

test('ingress strips untrusted input headers and never returns cookies, redirects or cacheable approvals',async()=>{
 let requested;
 const ingress=makeAcceptanceEdgeIngress({handle:q=>{requested=q;
  return Response.json({status:'AUTHORIZED_NOT_ACTIVATED'},{headers:{'set-cookie':'test=wrong',location:'https://example.org'}})}});
 const r=await ingress(make('confirm',{method:'POST',headers:{origin:site,authorization:'Bearer fixture',
  cookie:'session=wrong','content-type':'application/json','x-forwarded-host':'other'},body:'{}'}));
 assert.equal(r.status,200);assert.equal(await requested.text(),'{}');
 assert.equal(requested.url,site+'/acd-v2/owner/confirm');
 assert.deepEqual(Array.from(requested.headers.keys()),['authorization','content-type','origin']);
 assert.equal(r.headers.get('cache-control'),'no-store');
 assert.equal(r.headers.get('set-cookie'),null);assert.equal(r.headers.get('location'),null);
 const redirect=makeAcceptanceEdgeIngress({handle:()=>Response.redirect('https://example.org')});
 assert.equal((await redirect(make('review',{method:'POST',headers:{origin:site}}))).status,503);
});
