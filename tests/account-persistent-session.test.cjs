const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {create}=require('../astral-account-client.js');
const uid='00000000-0000-4000-8000-000000000001';
const other='00000000-0000-4000-8000-000000000002';
const json=(value,status=200)=>new Response(JSON.stringify(value),{status});
function fixtures(){
 let saved=null,rotation=0;
 const opts={authority:'player',current:uid,mode:'ready'};
 const vault={read:async()=>saved,save:async v=>{saved={...v}},clear:async()=>{saved=null}};
 const calls=[];
 const fetcher=async (url,req)=>{
  const u=new URL(url);calls.push(u.pathname+u.search);
  if(opts.mode==='offline')throw Error('offline');
  if(u.pathname.endsWith('/auth/v1/token')){
   const data=JSON.parse(req.body);
   if(u.search.includes('refresh_token')){
    if(opts.mode==='revoked')return json({error_code:'refresh_token_not_found'},400);
    assert.equal(data.refresh_token,saved?.refresh);
   }
   return json({access_token:'fixture-access',refresh_token:'fixture-refresh-'+(++rotation),expires_in:3600});
  }
  if(u.pathname.endsWith('/v1/account')){
   if(opts.mode==='profile_down')return json({code:'UPSTREAM_UNAVAILABLE'},503);
   return json({account:{user_id:opts.current,uid:10000001,nickname:'测试账号',authority:opts.authority,status:'active'}});
  }
  if(u.pathname.endsWith('/rpc/astral_internal_testing'))return json(opts.internalTester===true);
  if(u.pathname.endsWith('/rpc/astral_account_level_play'))return json(opts.level);
  if(u.pathname.endsWith('/v1/logout'))return new Response(null,{status:204});
  throw Error('Unexpected fixture request '+u.pathname);
 };
 return {opts,vault,calls,fetcher,get saved(){return saved}};
}
test('initial player login saves only a bound refresh token; a cold client restores without password',async()=>{
 const f=fixtures();let c=create(f);
 assert.deepEqual(await c.restore(),{outcome:'empty'});
 await c.login('user@example.invalid','not-a-saved-password');
 assert.deepEqual(f.saved,{uid,refresh:'fixture-refresh-1'});
 c=create(f);assert.deepEqual(await c.restore(),{outcome:'restored'});
 assert.equal(c.state().account.user_id,uid);
 assert.deepEqual(f.saved,{uid,refresh:'fixture-refresh-2'});
 assert.equal(f.calls.filter(p=>p.includes('grant_type=password')).length,1);
 f.opts.mode='offline';const status=await c.logout();assert.equal(status.savedCleared,true);assert.equal(status.revoked,false);
 assert.equal(f.saved,null);assert.equal((await create(f).restore()).outcome,'empty');
});
test('offline retains the credential; refresh rotation is durable if the profile endpoint fails',async()=>{
 const f=fixtures();await create(f).login('user@example.invalid','password');
 f.opts.mode='offline';let c=create(f);assert.equal((await c.restore()).outcome,'offline');assert.equal(f.saved.refresh,'fixture-refresh-1');
 f.opts.mode='profile_down';c=create(f);assert.equal((await c.restore()).outcome,'offline');assert.equal(f.saved.refresh,'fixture-refresh-2');
 f.opts.mode='ready';assert.equal((await create(f).restore()).outcome,'restored');
});
test('revoked refresh, wrong account binding and privileged sessions never restore or persist',async()=>{
 const f=fixtures();await create(f).login('user@example.invalid','password');
 f.opts.mode='revoked';assert.equal((await create(f).restore()).outcome,'invalid');assert.equal(f.saved,null);
 f.opts.mode='ready';await create(f).login('user@example.invalid','password');
 f.opts.current=other;assert.equal((await create(f).restore()).outcome,'invalid');assert.equal(f.saved,null);
 f.opts.authority='owner';let c=create(f);assert.equal((await c.login('owner@example.invalid','password')).remembered,false);assert.equal(f.saved,null);
});
test('native session vault is confined to the real main frame and backed by Android Keystore, not web storage',()=>{
 const native=readFileSync('android/app/src/main/java/com/aiyer/astralarchive/AccountSessionVault.kt','utf8');
 const bridge=readFileSync('android-account-vault.js','utf8');
 assert.match(native,/AndroidKeyStore/);assert.match(native,/AES\/GCM\/NoPadding/);
 assert.match(native,/noBackupFilesDir/);assert.match(native,/!isMainFrame/);
 assert.match(native,/url.path != "\/assets\/android-landscape.html"/);
 assert.doesNotMatch(bridge,/localStorage|sessionStorage|indexedDB|password/);
});

test('account level reads server progress independently of operator authority',async()=>{
 const f=fixtures();
 f.opts.authority='owner';
 f.opts.level={schemaVersion:1,user_id:uid,level:10,xp:2900,levelStartXp:2700,nextLevelXp:3300,storyStep:3,rewardClaims:[]};
 const client=create(f);
 await assert.rejects(client.accountLevel(),/AUTH_REQUIRED/);
 await client.login('user@example.invalid','password');
 assert.deepEqual(await client.accountLevel(),f.opts.level);
 f.opts.level={...f.opts.level,user_id:other};
 await assert.rejects(client.accountLevel(),/INVALID_RESPONSE/);
 f.opts.level={schemaVersion:1,user_id:uid,level:42,xp:112200,levelStartXp:112200,nextLevelXp:null,storyStep:3,rewardClaims:[]};
 assert.equal((await client.accountLevel()).level,42);
});

test('allowlisted owner can restore on Android while keeping owner authority',async()=>{
 const f=fixtures();
 f.opts.authority='owner';
 f.opts.internalTester=true;
 const first=create(f);
 assert.equal((await first.login('owner@example.invalid','test-password')).remembered,true);
 const restored=create(f);
 assert.equal((await restored.restore()).outcome,'restored');
 assert.equal(restored.state().account.authority,'owner');
 assert.equal(restored.state().account.internalTester,true);
 f.opts.internalTester=false;
 const revoked=create(f);
 assert.equal((await revoked.restore()).outcome,'invalid');
 assert.equal(f.saved,null);
});
