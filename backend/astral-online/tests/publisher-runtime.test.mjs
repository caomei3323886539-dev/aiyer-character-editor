import test from 'node:test';import assert from 'node:assert/strict';import {makeAuth,makeDatabase,makeArtifactLoader} from '../publisher-runtime.mjs';
const user={id:'00000000-0000-4000-8000-000000000001',role:'authenticated',is_anonymous:false,email_confirmed_at:'2026-12-10T00:00:00Z'};
const token='test-token-012345678901234567890',key='sb_publishable_fixture';
test('real Auth API shape, verified identity and authoritative account role',async()=>{let paths=[];const fetcher=async(url,opt)=>{paths.push(url);assert.equal(opt.headers.Authorization,'Bearer '+token);assert.equal(opt.headers.apikey,key);return new Response(JSON.stringify(url.endsWith('/user')?user:{user_id:user.id,status:'active',authority:'admin'}))};assert.equal((await makeAuth({publicKey:key,fetcher})(token)).id,user.id);assert.equal(paths.length,2);for(const a of [{user_id:user.id,status:'active',authority:'player'},{user_id:user.id,status:'suspended',authority:'admin'},{user_id:'other',status:'active',authority:'owner'}])await assert.rejects(makeAuth({publicKey:key,fetcher:async url=>new Response(JSON.stringify(url.endsWith('/user')?user:a))})(token),/administrator/);await assert.rejects(makeAuth({publicKey:key,fetcher:async()=>new Response('{}',{status:401})})(token));assert.throws(()=>makeAuth({publicKey:'sb_secret_bad'}))});
test('runtime rejects unrestricted DB and nonlocal test configuration',()=>{assert.throws(()=>makeDatabase({host:'localhost',user:'postgres',password:'test'}));assert.throws(()=>makeDatabase({host:'localhost',user:'astral_publisher_login',password:'test'}));assert.throws(()=>makeDatabase({host:'remote',user:'astral_publisher_login',database:'astral_test',password:'test',localTest:true}));});
test('artifact loader rejects malformed approvals before reading local or remote files',async()=>{await assert.rejects(makeArtifactLoader({gitDir:'/missing',approvalRoot:'/missing'})({approvalId:'../escape'}),/context/)});
test('restricted actual PostgreSQL connection, approved issuance, replay rejection',{skip:process.env.ASTRAL_RUNTIME_DB_TEST!=='1'},async()=>{
 const db=makeDatabase({host:'localhost',database:'astral_test',user:'astral_publisher_login',password:'ci-runtime-only-password',localTest:true});
 const a=await db.getApproval('runtime-approval-01');assert.equal(a.characterId,'CHR-000001');assert.equal(await db.getApproval('missing-approval'),null);
 const payload=JSON.parse(process.env.ASTRAL_RUNTIME_FIXTURE);
 const input={...a,payload};await assert.rejects(db.issue({...input,payload:{...payload,display_name:'tampered'}}));assert.equal(await db.issue(input),1);await assert.rejects(db.issue(input));
});

test('production MFA requires validated aal2 token and verified TOTP factor',async()=>{
 const session_id='00000000-0000-4000-8000-000000000099',claims={sub:user.id,aal:'aal2',session_id,exp:Math.floor(Date.now()/1000)+300};
 const jwt=x=>'e30.'+Buffer.from(JSON.stringify(x)).toString('base64url')+'.fixture';
 const make=u=>makeAuth({publicKey:key,requireMfa:true,fetcher:async url=>new Response(JSON.stringify(url.endsWith('/user')?u:url.endsWith('/astral_operator_status')?{schemaVersion:1,authority:'admin',sessionActive:true,mfaSession:true,totpBound:true}:{user_id:user.id,status:'active',authority:'admin'}))});
 const u={...user,factors:[{factor_type:'totp',status:'verified'}]};
 assert.equal((await make(u)(jwt(claims))).id,user.id);
 for(const x of [{...claims,aal:'aal1'},{...claims,sub:'other'},{...claims,session_id:'bad'},{...claims,exp:1}])await assert.rejects(make(u)(jwt(x)),/MFA/);
 await assert.rejects(make(user)(jwt(claims)),/MFA/);
});

test('publisher denies stale or revoked server session even for otherwise valid aal2 token',async()=>{
 const claims={sub:user.id,aal:'aal2',session_id:'00000000-0000-4000-8000-000000000099',exp:Math.floor(Date.now()/1000)+300},jwt='e30.'+Buffer.from(JSON.stringify(claims)).toString('base64url')+'.fixture';
 const u={...user,factors:[{factor_type:'totp',status:'verified'}]};
 for(const o of [{schemaVersion:1,authority:'admin',sessionActive:false,mfaSession:true,totpBound:true},{schemaVersion:1,authority:'admin',sessionActive:true,mfaSession:false,totpBound:true},null]){
 const fetcher=async url=>url.endsWith('/astral_operator_status')?(o===null?new Response('{}',{status:403}):new Response(JSON.stringify(o))):new Response(JSON.stringify(url.endsWith('/user')?u:{user_id:user.id,status:'active',authority:'admin'}));
 await assert.rejects(makeAuth({publicKey:key,fetcher,requireMfa:true})(jwt));
 }
});

test('production DB configuration admits only direct or regional session pooler for this project',()=>{
 const base={host:'db.pzpqkcaqqkkglvbatosc.supabase.co',user:'astral_publisher_login',password:'fixture-only',rootCert:'/fixture/ca.crt'};
 const pool={...base,host:'aws-0-ap-southeast-1.pooler.supabase.com',user:'astral_publisher_login.pzpqkcaqqkkglvbatosc'};
 assert.doesNotThrow(()=>makeDatabase(base));assert.doesNotThrow(()=>makeDatabase(pool));
 for(const config of [{...pool,port:6543},{...pool,host:'aws-0-ap-southeast-1.pooler.supabase.com.invalid'},{...pool,host:'aws-0-ap-northeast-1.pooler.supabase.com'},{...pool,user:base.user},{...base,user:pool.user},{...pool,user:'astral_publisher_login.otherproject'},{...pool,rootCert:''},{...base,database:'astral_test'},{...base,port:6543}])assert.throws(()=>makeDatabase(config));
});
