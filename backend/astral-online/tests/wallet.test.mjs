import test from 'node:test';
import assert from 'node:assert/strict';
import {makeHandler} from '../edge/edge-handler.mjs';
import data from '../../../astral-wallet-data.js';
const id='40000000-0000-4000-8000-000000000001';
const origin='https://appassets.androidplatform.net';
const token='wallet.fixture.jwt.access-token';
const wire={schema:1,balances:{inmana:'0',starstone:'999999999999999',secret:'ignored'},
 entries:[{currency:'starstone',delta:'10',reason:'award',createdAt:'2026-12-11T12:34:00+00:00',event_key:'internal'}]};
function mock({state='active',value=wire}={}){
 const calls=[];
 const handler=makeHandler({url:'https://wallet.test',publicKey:'sb_publishable_fixture',serviceKey:'sb_secret_fixture',allowedOrigins:[origin],fetcher:async(url,o)=>{
  const path=new URL(url).pathname;calls.push(path);
  assert.equal(o.headers.apikey,'sb_publishable_fixture');assert.equal(o.headers.Authorization,'Bearer '+token);
  if(path==='/auth/v1/user')return Response.json({id,role:'authenticated',is_anonymous:false,email_confirmed_at:'2026-12-11T00:00:00Z'});
  if(path.endsWith('/astral_account'))return Response.json({user_id:id,status:state});
  if(path.endsWith('/astral_wallet')){assert.deepEqual(JSON.parse(o.body),{});return Response.json(value)}
  assert.fail(path);
 }});
 const request=({method='GET',search='',auth=true}={})=>handler(new Request('https://wallet.test/astral-account/v1/wallet'+search,{method,headers:{Origin:origin,...auth&&{Authorization:'Bearer '+token}}}));
 return {request,calls};
}
test('wallet reads only caller-owned scope and strips internal fields',async()=>{
 const {request}=mock(),r=await request();assert.equal(r.status,200);
 assert.equal(r.headers.get('cache-control'),'no-store');assert.deepEqual(await r.json(),data.parse(wire));
});
test('no guest, target UID, or mutation route',async()=>{
 const {request,calls}=mock();
 assert.equal((await request({auth:false})).status,401);
 assert.equal((await request({search:'?uid=other'})).status,404);
 assert.equal((await request({method:'POST'})).status,404);assert.deepEqual(calls,[]);
});
test('suspended account cannot read wallet',async()=>{
 const {request,calls}=mock({state:'suspended'});assert.equal((await request()).status,403);
 assert.equal(calls.length,2);
});
test('malformed upstream cannot become a zero balance',async()=>{
 for(const value of [null,{...wire,balances:{starstone:'0',inmana:0}},{...wire,entries:[{...wire.entries[0],delta:'-1'}]}]){
  assert.throws(()=>data.parse(value));assert.equal((await mock({value}).request()).status,503);
 }
});
