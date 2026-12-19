import test from 'node:test';
import assert from 'node:assert/strict';
import {listenAcceptanceStudio} from './studio-server.mjs';

const origin='https://acd-studio.acceptance.test';
test('loopback only forwards the two bounded review requests to the configured origin',async t=>{
 const received=[];
 const listener=await listenAcceptanceStudio({origin,handle:async request=>{
  received.push({url:request.url,headers:Object.fromEntries(request.headers),body:await request.text()});
  return Response.json({status:'fixture'},{headers:{'set-cookie':'must-not-propagate=1'}});
 }});
 t.after(listener.close);
 const call=(path,init)=>fetch(listener.localOrigin+path,init);
 assert.match(listener.localOrigin,/^http:\/\/127\.0\.0\.1:/);
 assert.equal((await call('/acd-v2/owner/activate',{method:'POST'})).status,404);
 assert.equal((await call('/acd-v2/owner/review?discard=1',{method:'POST'})).status,404);
 assert.equal((await call('/acd-v2/owner/review')).status,405);
 assert.equal((await call('/acd-v2/owner/review',{method:'POST',body:'x'.repeat(2049)})).status,413);
 const output=await call('/acd-v2/owner/confirm',{method:'POST',body:'{}',headers:{
  origin,'content-type':'application/json',authorization:'Bearer fixture',cookie:'ignored=1','x-forwarded-host':'ignored.test',
 }});
 assert.equal(output.status,200);
 assert.equal(output.headers.get('cache-control'),'no-store');
 assert.equal(output.headers.get('set-cookie'),null);
 assert.deepEqual(await output.json(),{status:'fixture'});
 assert.deepEqual(received,[{url:origin+'/acd-v2/owner/confirm',headers:{
  authorization:'Bearer fixture','content-type':'application/json',origin,
 },body:'{}'}]);
});
test('unsafe origin configuration is rejected before listening',async()=>{
 for(const o of ['http://acd-studio.acceptance.test','https://acd-studio.acceptance.test/path',undefined])
  await assert.rejects(listenAcceptanceStudio({origin:o,handle:()=>{}}),/STUDIO_INVALID_LISTENER_CONFIG/);
});
