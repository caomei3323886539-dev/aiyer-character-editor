import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createBountyHandler} from '../backend/astral-online/bounty-edge.mjs';
const number='00000000-0000-4000-8000-000000000001';
test('valid user and account RPC failures are distinguished, and unavailable data never starts a battle',async()=>{
 const calls=[];
 const handle=createBountyHandler({url:'https://example.invalid',anonKey:'public',serviceKey:'isolated-fixture',fetcher:async(url,req)=>{
  const route=new URL(url).pathname;calls.push([route,req.body]);
  if(route.endsWith('/user'))return Response.json({id:number});
  if(route.endsWith('/astral_bounty'))return Response.json({message:'INVENTORY_FORBIDDEN'},{status:403});
  throw Error('unexpected route');
 }});
 const result=await handle(new Request('https://example.invalid',{
  method:'POST',headers:{Authorization:'Bearer isolated-fixture'},body:JSON.stringify({action:'start',requestId:number,direction:'character_exp',tier:1})
 }));
 assert.equal(result.status,400);
 assert.deepEqual(await result.json(),{code:'BOUNTY_ACCOUNT_UNAVAILABLE'});
 assert.equal(calls.length,2);
 assert.equal(JSON.parse(calls.find(([r])=>r.endsWith('/astral_bounty'))[1]).p_action,'read');
});
