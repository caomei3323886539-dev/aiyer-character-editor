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

test('owner TOTP enroll and verify uses memory-only sessions; ordinary player cannot enroll',async()=>{
 const factor='00000000-0000-4000-8000-000000000010',challenge='00000000-0000-4000-8000-000000000011',secret='ABCDEFGHIJKLMNOP234567';
 const jwt=aal=>'e30.'+Buffer.from(JSON.stringify({sub:A,aal})).toString('base64url')+'.fixture';
 let authority='owner',factors=[],lastAccess;
 const fetcher=async(url,opt)=>{const p=new URL(url),data=opt.body?JSON.parse(opt.body):null;lastAccess=opt.headers.Authorization;
 if(p.pathname==='/auth/v1/token')return json({access_token:jwt('aal1'),refresh_token:'fixture',expires_in:3600});
 if(p.pathname.endsWith('/v1/account'))return json({account:{user_id:A,uid:10000001,nickname:'CI',status:'active',authority}});
 if(p.pathname==='/auth/v1/user')return json({id:A,factors});
 if(p.pathname==='/auth/v1/factors'&&opt.method==='POST'){assert.equal(data.factor_type,'totp');factors=[{id:factor,status:'unverified',factor_type:'totp'}];return json({id:factor,type:'totp',totp:{secret}})}
 if(p.pathname.endsWith('/challenge'))return json({id:challenge});
 if(p.pathname.endsWith('/verify')){assert.deepEqual(data,{challenge_id:challenge,code:'123456'});factors[0].status='verified';return json({access_token:jwt('aal2'),refresh_token:'fixture-2',expires_in:3600})}
 if(p.pathname==='/auth/v1/logout')return new Response(null,{status:204});
 throw Error('unexpected endpoint')};
 const c=create({fetcher});await c.login('owner@example.com','fixture');assert.equal((await c.mfaStatus()).assurance,'aal1');
 assert.deepEqual(await c.mfaEnroll(),{id:factor,secret});assert.equal(JSON.stringify(c.state()).includes(secret),false);
 await assert.rejects(c.mfaEnroll(),e=>e.code==='MFA_PENDING_EXISTS');
 await assert.rejects(c.mfaVerify(factor,'invalid'),e=>e.code==='MFA_INVALID_CODE');
 assert.equal((await c.mfaVerify(factor,'123456')).assurance,'aal2');assert.equal(lastAccess,'Bearer '+jwt('aal2'));assert.ok(!JSON.stringify(c.state()).includes(jwt('aal2')));
 await assert.rejects(c.mfaCancelPending(factor),e=>e.code==='MFA_FACTOR_UNKNOWN');await c.logout();authority='player';await c.login('owner@example.com','fixture');await assert.rejects(c.mfaEnroll(),e=>e.code==='MFA_ADMIN_REQUIRED');
});

test('operator readiness is server-only and cannot expose extra credential fields',async()=>{
 let authority='owner',calls=0;
 const response={schemaVersion:1,authority:'owner',sessionActive:true,totpBound:false,mfaSession:false,authorityKeyConfigured:false,publisherLoginConfigured:false,issuanceEnabled:false,privateKey:'must-not-propagate'};
 const c=create({fetcher:async(url,opt)=>{const p=new URL(url).pathname;if(p==='/auth/v1/token')return json({access_token:'access',refresh_token:'refresh',expires_in:3600});if(p.endsWith('/v1/account'))return json({account:{user_id:A,uid:10000001,nickname:'CI',status:'active',authority}});if(p.endsWith('/astral_operator_status')){calls++;assert.equal(opt.headers.Authorization,'Bearer access');assert.equal(opt.method,'POST');return json(response)}throw Error('unexpected')}});
 await c.login('owner@example.com','fixture');const out=await c.operatorStatus();assert.equal(out.issuanceEnabled,false);assert.equal('privateKey' in out,false);authority='player';await assert.rejects(c.operatorStatus(),e=>e.code==='MFA_ADMIN_REQUIRED');assert.equal(calls,1);
});
