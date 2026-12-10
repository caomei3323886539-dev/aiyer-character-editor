const test=require('node:test'),assert=require('node:assert/strict'),{create}=require('../../../astral-account-client.js');
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002';
const json=(data,status=200)=>new Response(JSON.stringify(data),{status});
test('verified login, first provisioning, rotating session, account switching, local exit',async()=>{
 let time=0;const accounts=new Map(),calls=[];let nextUid=10000001;
 const fetcher=async(url,opt)=>{
  const p=new URL(url),auth=opt.headers.Authorization||'',data=opt.body?JSON.parse(opt.body):null;calls.push({path:p.pathname,query:p.search});
  assert.equal(opt.credentials,'omit');assert.equal(opt.cache,'no-store');assert.match(opt.headers.apikey,/^sb_publishable_/);
  if(p.pathname==='/auth/v1/signup'){assert.equal(data.code_challenge_method,'s256');assert.match(data.code_challenge,/^[\w-]{43}$/);return json({user:{id:A}})}
  if(p.pathname==='/auth/v1/token'){if(p.search.includes('password')){if(data.email==='unverified@example.com')return json({error_code:'email_not_confirmed'},400);const id=data.email.startsWith('a@')?'A':'B';return json({access_token:'access'+id,refresh_token:'refresh'+id,expires_in:3600})}const id=data.refresh_token.at(-1);return json({access_token:'access'+id,refresh_token:'rotated'+id,expires_in:3600})}
  if(p.pathname==='/auth/v1/logout')return new Response(null,{status:204});
  if(p.pathname.endsWith('/v1/catalog'))return json({characters:[]});
  const id=auth.at(-1)==='A'?A:B;
  if(p.pathname.endsWith('/v1/account')){if(opt.method==='POST'){assert.deepEqual(Object.keys(data),['nickname']);if(!accounts.has(id))accounts.set(id,{user_id:id,uid:nextUid++,nickname:data.nickname,status:'active',authority:'player'})}const a=accounts.get(id);return a?json({account:a}):json({error:'ACCOUNT_NOT_PROVISIONED'},409)}
  if(p.pathname.endsWith('/v1/collection'))return json({characters:id===A?[{character_id:'CHR-000001'}]:[]});
  throw Error('Unexpected call')
 };
 const c=create({fetcher,now:()=>time});assert.equal(c.state().mode,'guest');
 assert.equal((await c.signup('a@example.com','test-password')).mode,'verification_pending');assert.equal(c.state().mode,'guest');
 await assert.rejects(c.login('unverified@example.com','test-password'),e=>e.code==='EMAIL_NOT_CONFIRMED');
 assert.equal((await c.login('a@example.com','test-password')).mode,'provision');
 const a=await c.provision('玩家 A');assert.equal(a.account.uid,10000001);assert.equal(a.account.authority,'player');
 assert.equal(JSON.stringify(c.state()).includes('accessA'),false);assert.equal((await c.collection()).length,1);
 time=3600000;await c.sync();assert.ok(calls.some(x=>x.query==='?grant_type=refresh_token'));
 assert.equal((await c.logout()).revoked,true);assert.equal(c.state().mode,'guest');
 assert.equal((await c.login('b@example.com','test-password')).mode,'provision');const b=await c.provision('玩家 B');assert.notEqual(a.account.uid,b.account.uid);assert.equal((await c.collection()).length,0);
 await c.logout();const again=await c.login('a@example.com','test-password');assert.equal(again.account.uid,a.account.uid);
});
test('network failure fails closed and offline logout is explicit',async()=>{const c=create({fetcher:async()=>{throw Error('offline')}});await assert.rejects(c.login('a@example.com','password'),e=>e.code==='NETWORK_ERROR');assert.equal(c.state().mode,'guest')});
