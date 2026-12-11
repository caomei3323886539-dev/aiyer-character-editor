import test from 'node:test';
import assert from 'node:assert/strict';
import {makeHandler} from '../edge/edge-handler.mjs';
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002',ta='token-A-verified-0123456789',tb='token-B-verified-0123456789',tu='token-unverified-0123456789',tn='token-anonymous-0123456789';
const accounts=new Map();let uid=10000001;
const json=(x,status=200)=>new Response(JSON.stringify(x),{status});
const mock=async(url,opt)=>{
 const p=new URL(url).pathname,h=opt.headers,id=h.Authorization==='Bearer '+ta?A:h.Authorization==='Bearer '+tb?B:null;
 if(p==='/auth/v1/user'){
  if(id)return json({id,role:'authenticated',is_anonymous:false,email_confirmed_at:'2026-01-01T00:00:00Z',user_metadata:{authority:'owner'}});
  if(h.Authorization==='Bearer '+tu||h.Authorization==='Bearer '+tn)return json({id:B,role:'authenticated',is_anonymous:h.Authorization==='Bearer '+tn,email_confirmed_at:h.Authorization==='Bearer '+tu?null:'2026-01-01T00:00:00Z'});
  return json({},401)
 }
 if(p.endsWith('/astral_provision')){assert.equal(h.apikey,'sb_secret_test');const x=JSON.parse(opt.body);assert.deepEqual(Object.keys(x).sort(),['p_nickname','p_user_id']);if(!accounts.has(x.p_user_id))accounts.set(x.p_user_id,{user_id:x.p_user_id,nickname:x.p_nickname,uid:uid++,status:'active',authority:'player'});return new Response(null,{status:204})}
 assert.equal(h.apikey,'sb_publishable_test');
 if(p.endsWith('/astral_account'))return json(accounts.get(id)||null);
 if(p.endsWith('/astral_world_catalog')){
  assert.equal(h.Authorization,undefined);assert.equal(opt.body,'{}');
  return json([{character_id:'CHR-000001',display_name:'已公开角色'}]);
 }
 if(p.endsWith('/astral_catalog'))return json([{character_id:'CHR-000001'}]);
 if(p.endsWith('/astral_collection'))return json(id===A?[{character_id:'CHR-000001',level:20}]:[]);
 return json({},404)
};
test('edge transport: verified account, stable UID, private collection, strict origin and denied writes',async()=>{
 const f=makeHandler({url:'https://test.example',publicKey:'sb_publishable_test',serviceKey:'sb_secret_test',allowedOrigins:['https://client.example'],fetcher:mock});
 const call=(path,access,method='GET',data,origin)=>f(new Request('https://test.example/functions/v1/astral-account'+path,{method,headers:{...(access?{Authorization:'Bearer '+access}:{}),...(data!==undefined?{'Content-Type':'application/json'}:{}),...(origin?{Origin:origin}:{})},body:data===undefined?undefined:JSON.stringify(data)}));
 assert.equal((await call('/health')).status,200);
 assert.equal((await call('/v1/account')).status,401);
 assert.equal((await call('/v1/account','invalid-token-0123456789')).status,401);
 assert.equal((await call('/v1/account',tu,'POST',{nickname:'B'})).status,403);
 assert.equal((await call('/v1/account',tn,'POST',{nickname:'B'})).status,403);
 assert.equal((await call('/v1/account',ta,'POST',{nickname:'A',authority:'owner'})).status,400);
 const a=await(await call('/v1/account',ta,'POST',{nickname:'A'})).json();
 const repeat=await(await call('/v1/account',ta,'POST',{nickname:'changed'})).json();
 const b=await(await call('/v1/account',tb,'POST',{nickname:'B'})).json();
 assert.equal(a.account.uid,repeat.account.uid);assert.equal(repeat.account.nickname,'A');assert.notEqual(a.account.uid,b.account.uid);assert.equal(a.account.authority,'player');
 assert.equal((await(await call('/v1/catalog')).json()).characters.length,1);
 const guest=await call('/v1/world-catalog');
 assert.equal(guest.headers.get('cache-control'),'no-store');
 const publicRows=await guest.json();
 assert.deepEqual(publicRows,{schema:1,characters:[{character_id:'CHR-000001',display_name:'已公开角色'}]});
 assert.deepEqual(await(await call('/v1/world-catalog',ta)).json(),publicRows);
 assert.equal((await call('/v1/world-catalog',null,'POST',{})).status,404);
 assert.equal((await(await call('/v1/collection',ta)).json()).characters.length,1);
 assert.equal((await(await call('/v1/collection',tb)).json()).characters.length,0);
 assert.equal((await call('/v1/collection?user_id='+A,tb)).status,404);
 assert.equal((await call('/v1/collection',tb,'POST',{})).status,404);
 assert.equal((await call('/v1/catalog',null,'GET',undefined,'https://bad.example')).status,403);
 assert.equal((await call('/v1/account',ta,'POST',{nickname:'x'.repeat(5000)})).status,413);
 accounts.get(A).status='suspended';assert.equal((await call('/v1/collection',ta)).status,403);
});
