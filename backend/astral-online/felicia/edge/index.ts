import pg from 'npm:pg@8.16.3';
import {service,engineDigest} from '../mechanics/match.mjs';
import {handler} from './handler.mjs';
const env=(key:string)=>Deno.env.get(key)||'';
const hex=/^[a-f0-9]{64}$/;
function configure(){
 // Certification build only. No fallback to the live database or local saves.
 if(env('ASTRAL_FELICIA_MODE')!=='isolated-acceptance')return;
 const config=JSON.parse(env('ASTRAL_FELICIA_CANDIDATE_POLICY'));
 const db=env('ASTRAL_FELICIA_STAGE_DB');
 const host=new URL(env('SUPABASE_URL')).hostname;
 if(host==='pzpqkcaqqkkglvbatosc.supabase.co'||!db||!config.enemies?.length||config.enemies.length>4)throw Error('staging project required');
 for(const id of ['CHR-900001','CHR-900002']){
  if(!hex.test(config.catalog?.[id]?.digest)||!hex.test(config.catalog?.[id]?.envelope))throw Error('missing signed stage allowlist');
 }
 const pool=new pg.Pool({connectionString:db,max:3,statement_timeout:5000,connectionTimeoutMillis:5000});
 const tx=async (run:(client:pg.PoolClient)=>Promise<unknown>)=>{
  const c=await pool.connect();let discard=false;
  try{await c.query('begin');const result=await run(c);await c.query('commit');return result}
  catch(e){try{await c.query('rollback')}catch{discard=true}throw e}
  finally{c.release(discard)}
 };
 return service(tx,{'01-01':{enabled:true,engine:engineDigest,catalog:config.catalog,enemies:config.enemies}});
}
const api=configure();
const authorize=async (token:string)=>{
 const base=env('SUPABASE_URL'),key=env('SUPABASE_ANON_KEY');
 const headers={Authorization:token,apikey:key,'Content-Type':'application/json'};
 const user=await fetch(base+'/auth/v1/user',{headers,redirect:'error',signal:AbortSignal.timeout(5000)});
 if(user.status===401||user.status===403)return null;
 if(!user.ok)throw Error('auth');
 const u=await user.json();
 if(u.is_anonymous!==false||typeof u.email_confirmed_at!=='string')return null;
 const gate=await fetch(base+'/rest/v1/rpc/astral_felicia_stage_access',{method:'POST',headers,body:'{}',redirect:'error',signal:AbortSignal.timeout(5000)});
 if(!gate.ok)throw Error('authorization');
 return {id:u.id,tester:(await gate.json())===true};
};
Deno.serve(handler({api,authorize}));
