import './runtime.js';
import {handler} from './handler.mjs';
import {flow,identity} from './common.mjs';
import pins from './pins.json' with {type:'json'};
const M=globalThis.AstralMechanisms,R=globalThis.AstralReplay;
async function hash(data){
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(M.canonical(data)))),x=>x.toString(16).padStart(2,'0')).join('');
}
function check(v,e){if(!v)throw Error(e)}
const stageEnemies=[{hp:6800,mp:100,attack:110,defense:32,speed:70,adv:{element:'冰'}}];
function service(who){
 async function read(ids){
  const st=await flow(who,'owned',{ids});
  check(st?.length===ids.length,'unapproved');
  for(const [i,r] of st.entries())check(r.id===ids[i]&&r.revision===1&&pins[r.id]===r.pin&&r.pin===await hash([r.revision,r.battle_config]),'unapproved');
  return st;
 }
 return {
 async available(){try{await read(['CHR-900002']);return true}catch(e){if(['STAGE_FORBIDDEN','ACCOUNT_NOT_PROVISIONED','unapproved'].includes(e.message))return false;throw e}},
 async start(_, {ids}){
  check(Array.isArray(ids)&&ids[0]==='CHR-900002'&&(ids.length===1||(ids.length===2&&ids[1]==='CHR-900001')),'unapproved');
  const stamp=await read(ids);
  const profile=M.compile(stamp[0].battle_config.extension);
  const options={level:stamp[0].level,talents:[],seed:crypto.getRandomValues(new Uint32Array(1))[0]||1,
    allies:stamp.slice(1).map(x=>({...x.battle_config.base,adv:{element:x.element}})),enemies:stageEnemies};
  const battleId=crypto.randomUUID();
  await flow(who,'start',{ids,battleId,stamp,data:{profile,options,ids}});
  return {battleId,profile,options};
 },
 async finish(_, command){
  const {battleId}=command, digest=await hash(command);
  const row=await flow(who,'read',{battleId}).catch(()=>{throw Error('owner')});
  if(row.receipt){check(row.command_hash===digest,'conflict');return row.receipt}
  check(Date.parse(row.expires_at)>Date.now(),'expired');
  const result=R.adjudicate({...row.data,battleId},command);
  const receipt={battleId,result,pending:false,credited:false};
  try{return (await flow(who,'finish',{battleId,hash:digest,receipt})).receipt}
  catch(e){if(e.message==='STAGE_EXPIRED')throw Error('expired');if(e.message==='STAGE_STALE')throw Error('stale');throw e}
 }
 };
}
Deno.serve(async req=>{
 let who;
 try{who=await identity(req.headers.get('authorization'))}catch{return Response.json({code:'UPSTREAM_UNAVAILABLE'},{status:503})}
 return handler({authorize:async()=>who?{id:who.id,tester:true}:null,api:service(who)})(req);
});
