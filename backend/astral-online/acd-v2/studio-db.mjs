import {studioStatements,makeStoredAcceptanceStudio} from './studio-storage.mjs';

const projectRef='ertlbibrsblzyhlijmir';
const workerLogin='astral_acd_studio_login';
const allowed=new Set(Object.values(studioStatements));

// Pool is the Node PostgreSQL driver loaded by the staging host; pass no
// raw URL or environment-based connection defaults. TLS verifies the host.
export function makeStagingStudioConnection({Pool,host,user,password,ca}){
 const direct=host==='db.'+projectRef+'.supabase.co'&&user===workerLogin;
 const pooler=typeof host==='string'&&/^aws-[0-9]+-ap-southeast-1\.pooler\.supabase\.com$/.test(host)&&
  user===workerLogin+'.'+projectRef;
 if(typeof Pool!=='function'||(!direct&&!pooler)||typeof password!=='string'||!password||
    typeof ca!=='string'||!ca.includes('-----BEGIN CERTIFICATE-----'))throw Error('STUDIO_STAGING_TLS_CONFIG_REQUIRED');
 const pool=new Pool({host,user,password,port:5432,database:'postgres',ssl:{ca,rejectUnauthorized:true,servername:host},
  max:2,connectionTimeoutMillis:6500,idleTimeoutMillis:10000});
 return {
  close:()=>pool.end(),
  async query(sql,values){
   if(!allowed.has(sql)||!Array.isArray(values))throw Error('STUDIO_DB_STATEMENT_NOT_ALLOWED');
   const client=await pool.connect();
   let discard=false;
   try{
    await client.query('begin');
    await client.query("set local statement_timeout='15s'");
    await client.query("set local lock_timeout='4s'");
    await client.query('set local role astral_acd_studio_worker');
    const result=await client.query(sql,values);
    await client.query('commit');
    return result;
   }catch(e){
    try{await client.query('rollback')}catch{discard=true}
    throw e;
   }finally{client.release(discard)}
  },
 };
}

export function makeHostedAcceptanceStudio({database,origin,candidates,auth,ci,recruitment,authorityPublicKey,clock}){
 const connection=makeStagingStudioConnection(database);
 return {handle:makeStoredAcceptanceStudio({projectRef,query:connection.query,origin,candidates,auth,ci,recruitment,authorityPublicKey,clock}),
  close:connection.close};
}
