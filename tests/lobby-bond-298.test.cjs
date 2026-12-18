const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const {create}=require('../astral-account-client.js');
const uid='00000000-0000-4000-8000-000000000001';
const slaytia='CHR-900001';
const respond=(x,status=200)=>Response.json(x,{status});
async function login(){
 let now=0,sessions=0,refreshes=0,inFlight=0,peak=0;
 const calls=[],overrides=new Map();
 const base={schemaVersion:1,user_id:uid};
 const responses={
  astral_wallet:{...base,balances:{inmana:'3800',starstone:'150'},entries:[]},
  astral_stamina:{...base,serverAt:'2026-12-19T00:00:00Z',timeZone:'Asia/Shanghai',pendingLevelRefills:0,
    supplements:[30,60,120].map((restore,i)=>({tier:i+1,restore,name:'补给',amount:0})),naturalCap:240,storageCap:999,
    reserveCap:720,amount:170,reserve:0,held:0,purchases:0,nextPrice:30,noonAvailable:false,eveningAvailable:false,nextAt:null},
  astral_account_level_play:{...base,storyStep:0,rewardClaims:[],level:1,xp:0,levelStartXp:0,nextLevelXp:100},
  astral_bond:{...base,character_id:slaytia,level:1,xp:50,hp:0,attack:0,talkedToday:true,claimed:[]},
  astral_commissions:{...base,unlocked:false,claimed:[],progress:Array(5).fill(0),activity:0,pendingMail:0},
 };
 const api=create({now:()=>now,fetcher:async(url,opts)=>{
  const u=new URL(url);const name=u.pathname.split('/').at(-1);
  if(name==='token'){
   if(u.searchParams.get('grant_type')==='refresh_token')refreshes++;
   return respond({access_token:'access-'+(++sessions),refresh_token:'refresh-'+sessions,expires_in:3600});
  }
  if(name==='account')return respond({account:{user_id:uid,uid:10000001,nickname:'QA',authority:'player',status:'active'}});
  if(name==='logout')return new Response(null,{status:204});
  calls.push(name);peak=Math.max(peak,++inFlight);
  await new Promise(resolve=>setTimeout(resolve,10));inFlight--;
  assert.ok(responses[name],name);
  return overrides.get(name)?.(JSON.parse(opts.body))??respond(responses[name]);
 }});
 await api.login('qa@example.invalid','password');
 return {api,calls,overrides,expire:()=>{now=3590000},refreshes:()=>refreshes,peak:()=>peak};
}
test('simultaneous lobby warmup and bond loads all finish and rotate one shared token',async()=>{
 const {api,calls,expire,refreshes,peak}=await login();
 expire();
 const [wallet,stamina,level,bond]=await Promise.all([
  api.wallet(),api.stamina(),api.accountLevel(),api.bond(slaytia),api.commissions()
 ]);
 assert.deepEqual(wallet.balances,{inmana:'3800',starstone:'150'});
 assert.equal(stamina.amount,170);assert.equal(level.level,1);assert.equal(bond.xp,50);
 assert.deepEqual(calls,['astral_wallet','astral_stamina','astral_account_level_play','astral_bond','astral_commissions']);
 assert.equal(peak(),1);assert.equal(refreshes(),1);
});
test('failed bond read retries once, does not blank the queue or retry an unclear mutation',async()=>{
 const {api,calls,overrides}=await login();
 let reads=0;
 overrides.set('astral_bond',({p_action})=>{
  if(p_action!=='read')return respond({},503);
  if(++reads===1)return respond({},503);
 });
 assert.equal((await api.bond(slaytia)).xp,50);
 await assert.rejects(api.bond(slaytia,'talk'),e=>e.status===503);
 assert.equal(calls.filter(n=>n==='astral_bond').length,3);
 assert.equal((await api.stamina()).amount,170);
 assert.equal(api.state().mode,'account');
});
test('same-tick logout prevents a waiting request from reaching the server',async()=>{
 const {api,calls}=await login();
 const pending=api.wallet();
 const rejected=assert.rejects(pending,/INVALID_SESSION/);
 await api.logout();await rejected;
 assert.deepEqual(calls,[]);
});
test('permission errors from bond do not clear the login',async()=>{
 const {api,overrides}=await login();
 overrides.set('astral_bond',()=>respond({code:'42501',message:'BOND_NOT_OWNED'},403));
 await assert.rejects(api.bond(slaytia),e=>e.code==='BOND_NOT_OWNED');
 assert.equal(api.state().mode,'account');
});
test('wallet HUD automatically hydrates on login, preserves snapshot on errors, clears on logout',async()=>{
 const ctx={};let user=null,requests=0,online=true;
 const events=new Map();
 ctx.window=ctx;ctx.addEventListener=(name,fn)=>events.set(name,fn);
 ctx.AstralAccountUI={state:()=>({account:user?{user_id:user}:null}),readWallet:async()=>{
  requests++;return online?{state:'ready',wallet:{balances:{inmana:'3800',starstone:'150'}}}:{state:'unavailable'};
 }};
 vm.runInNewContext(readFileSync('android-wallet.js','utf8'),ctx);
 const values=[];ctx.AstralWallet.subscribe(v=>values.push(v?.starstone??null));
 assert.equal(requests,0);
 user=uid;events.get('astral-account-change')();
 await new Promise(setImmediate);assert.equal(requests,1);assert.equal(values.at(-1),'150');
 online=false;await ctx.AstralWallet.refresh();assert.equal(values.at(-1),'150');
 user=null;events.get('astral-account-change')();assert.equal(values.at(-1),null);
});
