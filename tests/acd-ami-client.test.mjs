import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
import client from '../astral-account-client.js';
const user_id='20000000-1234-4321-8222-123456789abc';
const id='30000000-1234-4321-8222-123456789abc';
const materials=Array.from({length:13},(_,i)=>({id:String(i+1).padStart(3,'0'),amount:i}));
const receipt={id,kind:'MAIL_CLAIM',label:'测试',changes:{'001':3}};
async function setup(handler){
 const api=client.create({fetcher:async(url,opt)=>{
  if(url.includes('/auth/v1/token'))return Response.json({access_token:'test',refresh_token:'test',expires_in:3600});
  if(url.endsWith('/v1/account'))return Response.json({account:{user_id,uid:10000001,nickname:'test',authority:'player',status:'active'}});
  assert.equal(opt.headers.Authorization,'Bearer test');
  return handler(url,JSON.parse(opt.body));
 }});
 await api.login('qa@example.invalid','test');
 return api;
}
test('backpack compiles and catalog loads first',()=>{
 const html=readFileSync('android-landscape.html','utf8');
 assert.match(html,/src="astral-materials.js".*src="android-backpack.js"/s);
 new Script(readFileSync('android-backpack.js','utf8'));
});
test('AMI sends no user, prices or inventory mutations',async()=>{
 const requests=[];
 const api=await setup((url,data)=>{
  requests.push(data);
  if(url.endsWith('/astral_bounty_inventory'))return Response.json({},{status:404});
  return Response.json({schemaVersion:1,user_id,materials,enabled:false,actions:[receipt],history:[],receipt});
 });
 assert.deepEqual(await api.materialInventory(),materials);
 assert.deepEqual((await api.materialActions()).actions,[]);
 await assert.rejects(api.materialExecute('not-an-id'));
 assert.deepEqual(await api.materialExecute(id),receipt);
 assert.deepEqual(requests,[{},{},{},{p_action:id}]);
});
test('extended backpack reads the seven registered bounty materials',async()=>{
 const expanded=Array.from({length:20},(_,i)=>({id:String(i+1).padStart(3,'0'),amount:i}));
 const api=await setup((url,data)=>{
  assert.match(url,/\/astral_bounty_inventory$/);
  assert.deepEqual(data,{});
  return Response.json({schemaVersion:2,user_id,materials:expanded});
 });
 assert.deepEqual(await api.materialInventory(),expanded);
});
test('reject invalid response, wrong account and revoked session',async()=>{
 for(const bad of [{user_id:id},{materials:materials.slice(1)},{materials:materials.map(m=>({...m,amount:-1}))}]){
  const api=await setup(url=>url.endsWith('/astral_bounty_inventory')?Response.json({},{status:404}):Response.json({schemaVersion:1,user_id,materials,...bad}));
  await assert.rejects(api.materialInventory(),/INVALID_RESPONSE/);
 }
 const api=await setup(()=>Response.json({},{status:403}));
 await assert.rejects(api.materialInventory());
 assert.equal(api.state().mode,'guest');
 await assert.rejects(api.materialActions(),/AUTH_REQUIRED/);
});
