import test from 'node:test';
import assert from 'node:assert/strict';
import {acceptCatalog} from '../world-catalog-acceptance.mjs';
const fixture=(opts={})=>async(url,init)=>{
 const p=new URL(url).pathname,origin=init.headers.Origin;
 assert.equal(init.method,'GET');assert.equal(init.headers.Authorization,undefined);
 const headers={'cache-control':'no-store','access-control-allow-origin':origin};
 const respond=(status,data)=>new Response(JSON.stringify(data),{status,headers});
 if(p.endsWith('/collection'))return respond(opts.publicCollection?200:401,{error:'AUTH_REQUIRED'});
 if(origin.endsWith('.invalid'))return respond(403,{error:'ORIGIN_DENIED'});
 if(p.endsWith('/v1/catalog'))return respond(200,{characters:[]});
 if(p.endsWith('/world-catalog')){
  const characters=opts.rows??[];
  return respond(200,{schema:1,characters});
 }
 return respond(404,{error:'NOT_FOUND'});
};
test('acceptance separates reachable empty catalog from published role acceptance',async()=>{
 const result=await acceptCatalog({fetcher:fixture()});
 assert.equal(result.publicConnectivity,'pass');assert.equal(result.publishedCount,0);
 assert.equal(result.roleAcceptance,'not-requested');assert.equal(result.privateCollection,'denied');
 await assert.rejects(acceptCatalog({fetcher:fixture(),expected:{id:'CHR-900001',revision:1}}),/not present/);
});
test('acceptance refuses public account ownership or unexpected battle fields',async()=>{
 await assert.rejects(acceptCatalog({fetcher:fixture({publicCollection:true})}),/collection read was not rejected/);
 await assert.rejects(acceptCatalog({fetcher:fixture({rows:[{battle_config:{base:{hp:1}}}]})}),/Private battle fields/);
});
