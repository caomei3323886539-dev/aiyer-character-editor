import test from 'node:test';
import assert from 'node:assert/strict';
import {makeStagingStudioConnection} from './studio-db.mjs';
import {studioStatements} from './studio-storage.mjs';

const settings={host:'db.ertlbibrsblzyhlijmir.supabase.co',user:'astral_acd_studio_login',
 password:'test-only',ca:'-----BEGIN CERTIFICATE-----\nfixture'};
function driver({bad=false,badRollback=false}={}){
 const calls=[];
 class Pool {
  constructor(config){calls.push(config)}
  async connect(){return {
   query:async(sql,params)=>{
    calls.push([sql,params]);
    if((bad&&sql===studioStatements.snapshot)||(badRollback&&sql==='rollback'))throw Error('fixture database error');
    return {rows:[]};
   },
   release:destroy=>calls.push(['release',destroy]),
  }}
  async end(){calls.push('end')}
 }
 return {calls,Pool};
}
test('staging database pins project, user, session port and verified TLS',async()=>{
 const {Pool,calls}=driver();
 for(const patch of [{host:'db.pzpqkcaqqkkglvbatosc.supabase.co'},
  {user:'postgres'},{host:'127.0.0.1'},{host:'db.ertlbibrsblzyhlijmir.supabase.co.example.com'},
  {host:'aws-0-ap-southeast-1.pooler.supabase.com',user:'astral_acd_studio_login.pzpqkcaqqkkglvbatosc'},
  {ca:''}])assert.throws(()=>makeStagingStudioConnection({Pool,...settings,...patch}),/STUDIO_STAGING_TLS_CONFIG_REQUIRED/);
 const conn=makeStagingStudioConnection({Pool,...settings});
 const {ssl,port,database,user}=calls[0];
 assert.deepEqual(ssl,{ca:settings.ca,rejectUnauthorized:true,servername:settings.host});
 assert.equal(port,5432);
 assert.equal(database,'postgres');
 assert.equal(user,settings.user);
 const args=['00000000-0000-4000-8000-000000000099'];
 await assert.rejects(conn.query('select current_user',[]),/STUDIO_DB_STATEMENT_NOT_ALLOWED/);
 await conn.query(studioStatements.snapshot,args);
 await conn.close();
 assert.deepEqual(calls.slice(1),[['begin',undefined],["set local statement_timeout='15s'",undefined],
  ["set local lock_timeout='4s'",undefined],['set local role astral_acd_studio_worker',undefined],
  [studioStatements.snapshot,args],['commit',undefined],['release',false],'end']);
 const pooled=makeStagingStudioConnection({Pool,...settings,host:'aws-0-ap-southeast-1.pooler.supabase.com',
  user:'astral_acd_studio_login.ertlbibrsblzyhlijmir'});
 await pooled.close();
});
test('failed transactions roll back before the connection can be reused',async()=>{
 for(const badRollback of [false,true]){
  const {Pool,calls}=driver({bad:true,badRollback});
  const conn=makeStagingStudioConnection({Pool,...settings});
  await assert.rejects(conn.query(studioStatements.snapshot,['fixture']),/fixture database error/);
  assert.deepEqual(calls.slice(-2),[['rollback',undefined],['release',badRollback]]);
 }
});
