const {test}=require('node:test');
const assert=require('node:assert/strict');
const {create}=require('../astral-account-client.js');
const uid='00000000-0000-4000-8000-000000000001';
const json=(data,status=200)=>Response.json(data,{status});
async function harness(){
 let version=0, saved=null;
 const calls=[];
 const mode={growth:null,bounty:null,catalog:null,revoked:false};
 const vault={read:async()=>saved,save:async x=>{saved=x},clear:async()=>{saved=null}};
 const fetcher=async (url,req)=>{
  const u=new URL(url),path=u.pathname;
  calls.push({path,grant:u.searchParams.get('grant_type'),body:req.body&&JSON.parse(req.body)});
  if(path.endsWith('/token')){
   if(mode.revoked)return json({error_code:'refresh_token_not_found'},400);
   return json({access_token:'access-'+(++version),refresh_token:'renew-'+version,expires_in:3600});
  }
  if(path.endsWith('/account'))return json({account:{user_id:uid,uid:10000001,nickname:'QA',authority:'player',status:'active'}});
  if(path.endsWith('/world-catalog'))return mode.catalog?mode.catalog():json({schema:1,characters:[{id:'CHR-900001'}]});
  if(path.endsWith('/astral_character_growth'))return mode.growth();
  if(path.endsWith('/astral-bounty')||path.endsWith('/astral_bounty'))return mode.bounty();
  throw Error(path);
 };
 let now=0;
 const client=create({fetcher,vault,now:()=>now,buildCode:297});
 await client.login('qa@example.invalid','test-password');
 return {client,calls,mode,saved:()=>saved,advance:t=>{now+=t}};
}
const requestId='00000000-0000-4000-8000-000000000002';
test('growth permission rejection is not logout and does not rotate the session',async()=>{
 const h=await harness();
 h.mode.growth=()=>json({code:'42501',message:'GROWTH_NOT_OWNED'},403);
 await assert.rejects(h.client.characterGrowth('CHR-900001'),/GROWTH_NOT_OWNED/);
 assert.equal(h.client.state().mode,'account');
 assert.equal(h.saved().refresh,'renew-1');
 assert.equal(h.calls.filter(x=>x.grant==='refresh_token').length,0);
});
test('bounty can recover after a rejected token with exact same request and protocol',async()=>{
 const h=await harness();
 let tries=0;
 h.mode.bounty=()=>++tries===1?json({code:'INVALID_SESSION'},401):json({receipt:null});
 await h.client.bounty('start',{requestId,direction:'character_exp',tier:1});
 assert.equal(h.saved().refresh,'renew-2');
 assert.equal(h.client.state().mode,'account');
 const bodies=h.calls.filter(x=>x.path.endsWith('/astral-bounty')).map(x=>x.body);
 assert.equal(bodies.length,2);assert.deepEqual(bodies[0],bodies[1]);
 assert.equal(bodies[0].protocol,'slaytia-r2/1');
});
test('only confirmed revoked credentials clear state; uncertain battle write is not retried',async()=>{
 const h=await harness();
 h.mode.bounty=()=>{throw Error('network')};
 await assert.rejects(h.client.bounty('start',{requestId}),/NETWORK_ERROR/);
 assert.equal(h.client.state().mode,'account');assert.equal(h.saved().refresh,'renew-1');
 assert.equal(h.calls.filter(x=>x.path.endsWith('/astral-bounty')).length,1);
 h.mode.revoked=true;h.mode.bounty=()=>json({code:'INVALID_SESSION'},401);
 await assert.rejects(h.client.bounty('start',{requestId}),/CREDENTIAL_REVOKED/);
 assert.equal(h.client.state().mode,'guest');assert.equal(h.saved(),null);
});
test('public catalog deduplicates concurrent reads, retries weak network once and expires',async()=>{
 const h=await harness();
 let tries=0;
 h.mode.catalog=()=>{if(++tries===1)throw Error('timeout');return json({schema:1,characters:[{id:'CHR-900001'}]})};
 const [x,y]=await Promise.all([h.client.worldCatalog(),h.client.worldCatalog()]);
 x[0].id='changed';assert.equal(y[0].id,'CHR-900001');assert.equal(tries,2);
 await h.client.worldCatalog();assert.equal(tries,2);
 h.advance(15001);await h.client.worldCatalog();assert.equal(tries,3);
});
test('a background read retries transient errors without reporting guest mode',async()=>{
 const h=await harness();
 let tries=0;
 h.mode.bounty=()=>++tries===1?json({code:'BOUNTY_UPSTREAM'},503):json({enabled:true});
 assert.equal((await h.client.bounty('read')).enabled,true);
 assert.equal(tries,2);assert.equal(h.client.state().mode,'account');
});
