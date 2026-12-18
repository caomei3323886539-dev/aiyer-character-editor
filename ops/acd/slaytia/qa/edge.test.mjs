import assert from 'node:assert/strict';
import test from 'node:test';
import {createStage} from './edge.mjs';
const url='https://ertlbibrsblzyhlijmir.supabase.co', 
 A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002',
 req='00000000-0000-4000-8000-000000000003', A_TOKEN='fixture-owner-session-token', B_TOKEN='fixture-player-session-token';
const user=t=>t===A_TOKEN?A:t===B_TOKEN?B:null;
function fixtures(){
 let rows={};
 const field=(u,k)=>u.searchParams.get(k)?.slice(3);
 const mock=async (path,init)=>{
  const u=new URL(path),action=u.pathname;
  const data=init.body?JSON.parse(init.body):null;
  const who=user(init.headers.Authorization?.slice(7));
  if(action==='/auth/v1/user')return Response.json(who?{id:who,role:'authenticated',is_anonymous:false,email_confirmed_at:'2026-12-18T00:00:00Z'}:{},{status:who?200:401});
  if(action==='/rest/v1/rpc/astral_collection')return Response.json(who===A?[{character_id:'CHR-900001',level:90}]:[]);
  assert.equal(init.headers.apikey,'test-server-only');
  const owner=field(u,'user_id'),request=field(u,'request_id'),index=field(u,'index');
  if(init.method==='GET')return Response.json(rows[owner]?[rows[owner]]:[]);
  if(init.method==='POST'){if(rows[data.user_id])return Response.json([],{status:409});
   rows[data.user_id]=data;return Response.json([data],{status:201})}
  if(!rows[owner]||rows[owner].request_id!==request||rows[owner].index!==+index)return Response.json([]);
  rows[owner]={...rows[owner],...data};
  return Response.json([rows[owner]]);
 };
 const handler=createStage({url,anon:'test-publishable',secret:'test-server-only',fetcher:mock});
 const act=async (action,token=A_TOKEN,fields={})=>{
  const r=await handler(new Request(url,{method:'POST',headers:token?{authorization:'Bearer '+token}:{},
   body:JSON.stringify({action,requestId:req,...fields})}));
  return {status:r.status,...await r.json()};
 };
 return {act,rows:()=>rows};
}
test('account-gated R2 rehearsal is resumable and requires observed five-stack resume',async()=>{
 const {act}=fixtures();
 assert.equal((await act('read',null)).status,401);
 assert.equal((await act('start',B_TOKEN)).code,'BOUNTY_ROSTER_REQUIRED');
 assert.equal((await act('start')).index,0);
 for(const [index,slot] of [1,0,0,1,2].entries()){
  const r=await act('turn',A_TOKEN,{index,slot,target:'enemy0'});
  assert.equal(r.index,index+1);
 }
 const current=await act('read');
 assert.equal(current.battle.enemies[0].rifts[0].stacks,5);
 assert.equal(current.battle.allies[0].resonance,18);
 assert.equal((await act('turn',A_TOKEN,{index:5,slot:3,target:'enemy0'})).status,409);
 const resumed=await act('resume');assert.equal(resumed.resumed,true);
 const end=await act('turn',A_TOKEN,{index:5,slot:3,target:'enemy0'});
 assert.equal(end.accepted,true);assert.deepEqual(end.hits,[5,1,1,6,1,3]);
 assert(!end.enemies[0].rifts?.length);assert.equal(end.allies[0].mp,250);
 assert.deepEqual(end.receipt,{state:'qa-only',rewards:{}});
 assert.deepEqual(await act('turn',A_TOKEN,{index:5,slot:3,target:'enemy0'}),end);
 assert.equal((await act('start',B_TOKEN)).status,409);
});
test('runtime refuses non-staging environments',()=>assert.throws(()=>createStage({
 url:'https://production.invalid',anon:'x',secret:'y'
}),/STAGE_ONLY/));
