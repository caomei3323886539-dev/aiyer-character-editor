import test from 'node:test';
import assert from 'node:assert/strict';
import {createGateway} from '../gateway.mjs';
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002',T1='token-A-verified-0123456789',T2='token-B-verified-0123456789',T3='token-unverified-0123456789',T4='token-anonymous-0123456789';
const accounts=new Map(),calls=[];let uid=10000001;
const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'content-type':'application/json'}});
async function upstream(url,opt){
 const p=new URL(url),h=opt.headers,id=h.Authorization==='Bearer '+T1?A:h.Authorization==='Bearer '+T2?B:null;
 calls.push({path:p.pathname,method:opt.method,key:h.apikey});
 if(p.pathname==='/auth/v1/user'){
  if(id)return json({id,role:'authenticated',is_anonymous:false,email_confirmed_at:'2026-01-01T00:00:00Z',user_metadata:{authority:'owner'}});
  if(h.Authorization==='Bearer '+T3)return json({id:B,role:'authenticated',is_anonymous:false,email_confirmed_at:null});
  if(h.Authorization==='Bearer '+T4)return json({id:B,role:'authenticated',is_anonymous:true,email_confirmed_at:'2026-01-01T00:00:00Z'});
  return json({},401)
 }
 assert.equal(h['Accept-Profile'],'astral_online');
 if(p.pathname.endsWith('/accounts')&&opt.method==='POST'){
  assert.equal(h.apikey,'sb_secret_test');const x=JSON.parse(opt.body);assert.deepEqual(Object.keys(x).sort(),['nickname','user_id']);assert.equal(p.searchParams.get('on_conflict'),'user_id');
  if(!accounts.has(x.user_id))accounts.set(x.user_id,{...x,uid:uid++,status:'active',authority:'player'});return new Response(null,{status:204})
 }
 assert.equal(h.apikey,'sb_publishable_test');
 if(p.pathname.endsWith('/accounts'))return json(accounts.has(id)?[accounts.get(id)]:[]);
 if(p.pathname.endsWith('/character_versions'))return json([{character_id:'CHR-000001',display_name:'测试占位',revision:1}]);
 if(p.pathname.endsWith('/player_characters')){assert.equal(p.searchParams.get('user_id'),'eq.'+id);return json(id===A?[{character_id:'CHR-000001',level:20}]:[])}
 return json({},404)
}
test('gateway verified identity, immutable UID, cross-account isolation, denied writes and origins',async t=>{
 const server=createGateway({url:'https://test.example',publicKey:'sb_publishable_test',serviceKey:'sb_secret_test',allowedOrigins:['https://client.example'],fetcher:upstream});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>{server.closeAllConnections();return new Promise(r=>server.close(r))});
 const root='http://127.0.0.1:'+server.address().port;
 const req=(p,access,method='GET',data,origin)=>fetch(root+p,{method,headers:{...(access?{Authorization:'Bearer '+access}:{}),...(data!==undefined?{'Content-Type':'application/json'}:{}),...(origin?{Origin:origin}:{})},body:data===undefined?undefined:JSON.stringify(data)});
 assert.equal((await req('/v1/account')).status,401);
 assert.equal((await req('/v1/account','invalid-token-0123456789')).status,401);
 assert.equal((await req('/v1/account',T3,'POST',{nickname:'B'})).status,403);
 assert.equal((await req('/v1/account',T4,'POST',{nickname:'B'})).status,403);
 assert.equal((await req('/v1/collection',T1)).status,409);
 assert.equal((await req('/v1/account',T1,'POST',{nickname:'A',authority:'owner'})).status,400);
 const first=await (await req('/v1/account',T1,'POST',{nickname:'A'})).json();
 const again=await (await req('/v1/account',T1,'POST',{nickname:'changed'})).json();
 assert.equal(first.account.uid,again.account.uid);assert.equal(again.account.nickname,'A');assert.equal(first.account.authority,'player');
 const second=await (await req('/v1/account',T2,'POST',{nickname:'B'})).json();assert.notEqual(first.account.uid,second.account.uid);
 assert.equal((await (await req('/v1/catalog')).json()).characters.length,1);
 assert.equal((await (await req('/v1/collection',T1)).json()).characters.length,1);
 assert.equal((await (await req('/v1/collection',T2)).json()).characters.length,0);
 assert.equal((await req('/v1/collection?user_id='+A,T2)).status,404);
 assert.equal((await req('/v1/collection',T2,'POST',{})).status,404);
 assert.equal((await req('/v1/catalog',null,'GET',undefined,'https://bad.example')).status,403);
 const c=await req('/v1/catalog',null,'GET',undefined,'https://client.example');assert.equal(c.headers.get('access-control-allow-origin'),'https://client.example');assert.equal(c.headers.get('cache-control'),'no-store');
 accounts.get(A).status='suspended';assert.equal((await req('/v1/collection',T1)).status,403);
 assert.equal(calls.filter(x=>x.key==='sb_secret_test').length,2);
});
test('server rejects HTTP provider and same public/service key',()=>{assert.throws(()=>createGateway({url:'http://example.com',publicKey:'a',serviceKey:'b'}));assert.throws(()=>createGateway({url:'https://example.com',publicKey:'a',serviceKey:'a'}))});
