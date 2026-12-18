const { test }=require('node:test');
const assert=require('node:assert/strict');
const {create}=require('../astral-account-client.js');
const actor='00000000-0000-4000-8000-000000000001';
const role='CHR-900001';
const response=(value,status=200)=>new Response(JSON.stringify(value),{status});
const growth={schemaVersion:1,user_id:actor,characterId:role,level:20,stage:2,xp:0,skills:[2,1,1,1],talents:[1],materials:{'004':3},inmana:'3000'};
const dimensions={schemaVersion:1,growth,revision:2,skillPrices:[null,null,null,null],talentPrices:[null,null,null,null],magicPrices:{},gear:{},heartstones:0,hourglasses:8};
test('PostgREST account dimensions response validation and known business errors',async()=>{
 let reply=response(dimensions);
 const client=create({fetcher:async(url,options)=>{
  if(url.includes('/auth/v1/token'))return response({access_token:'fixture',refresh_token:'fixture',expires_in:3600});
  if(url.endsWith('/v1/account'))return response({account:{user_id:actor,authority:'player',status:'active',uid:10000001,nickname:'Fixture'}});
  assert.ok(url.endsWith('/rpc/astral_character_dimensions_v2'));assert.equal(options.headers.Authorization,'Bearer fixture');
  assert.equal(JSON.parse(options.body).p_character,role);
  return reply;
 }});
 await assert.rejects(client.characterDimensions(role),{code:'AUTH_REQUIRED'});
 await client.login('a@example.com','test-password',false);
 assert.deepEqual(await client.characterDimensions(role),dimensions);
 const decimal={...dimensions,gear:{attack:{equipped:false,locks:[0],affixes:[
   {key:'critRate',label:'暴击率',value:4.1,quality:1,unit:'%'},
   {key:'skillLevel1',label:'主力等级',value:1,quality:4,unit:'级'},
   {key:'mp',label:'魔力',value:132,quality:1,unit:''}
 ]}}};
 reply=response(decimal);
 assert.deepEqual((await client.characterDimensions(role)).gear,decimal.gear);
 reply=response({code:'P0001',message:'DIM_STALE'},400);
 await assert.rejects(client.characterDimensions(role,'lock'),{code:'DIM_STALE'});
 reply=response({code:'P0001',message:'unrecognized info'},400);
 await assert.rejects(client.characterDimensions(role,'lock'),{code:'REQUEST_FAILED'});
 reply=response({...dimensions,growth:{...growth,user_id:'00000000-0000-4000-8000-000000000002'}});
 await assert.rejects(client.characterDimensions(role),{code:'INVALID_RESPONSE'});
 reply=response({...dimensions,gear:{attack:{equipped:true,affixes:[],locks:[]}}});
 await assert.rejects(client.characterDimensions(role),{code:'INVALID_RESPONSE'});
});
