import Skills from '../../../../astral-portrait-skills.js';
import Combat from '../../../../astral-portrait-team.js';
import {replayBountyState} from '../../../../backend/astral-online/bounty-replay.mjs';
const PROJECT='https://ertlbibrsblzyhlijmir.supabase.co';
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i, ROLE='CHR-900001';
const base={hp:20000,mp:1000,attack:100,defense:0,speed:100};
const config=Skills.compile({id:ROLE,revision:2,slaytiaRules:'slaytia-r2/1'},{base});
const sequence=[1,0,0,1,2,3].map(slot=>({slot,target:'enemy0'}));
const snapshot={seed:301,allies:[{name:'斯蕾缇娅 · R2',base,config}],enemies:[{
 name:'空域验收假人',base:{...base,attack:1,speed:1}
}]};
function present(row){
 const s=replayBountyState(snapshot,sequence.slice(0,row.index));
 const done=row.index===6;
 const pack=(u)=>({id:u.id,name:u.name,hp:u.hp,maxHp:u.maxHp,mp:u.mp,maxMp:u.maxMp,
  ...(u.slaytiaResonance?{resonance:u.slaytiaResonance}:{}),
  ...(u.slaytiaRifts?{rifts:Object.values(u.slaytiaRifts)}:{})});
 const log=s.log.filter(t=>t.side==='ally'),hits=log.map(t=>t.hits);
 const pass=done&&row.resumed===true&&hits.join(',')==='5,1,1,6,1,3'&&s.ally.mp===250&&
   !s.ally.slaytiaResonance&&Object.keys(s.enemy.slaytiaRifts||{}).length===0;
 return {requestId:row.request_id,index:row.index,turns:s.turn,result:done?'win':null,accepted:pass,
  receipt:done?{state:'qa-only',rewards:{}}:null,allies:s.allies.map(pack),enemies:s.enemies.map(pack),
  skills:done?[]:s.skillset.map((k,i)=>({name:k.name,slot:i,
    reason:i!==sequence[row.index].slot?'按本次验收顺序使用技能':row.index===5&&!row.resumed?'请先同步战斗，验证共鸣与裂痕保留':Combat.reason(s,i)})),
  hits,resumed:row.resumed===true};
}
export function createStage({url,anon,secret,fetcher=fetch}){
 if(url!==PROJECT||!anon||!secret||anon===secret)throw Error('STAGE_ONLY');
 async function call(path,{access,method='GET',body,service=false,prefer}={}){
  const h={apikey:service?secret:anon,'Content-Type':'application/json'};
  if(access)h.Authorization='Bearer '+access;
  if(service&&!secret.startsWith('sb_secret_'))h.Authorization='Bearer '+secret;
  if(prefer)h.Prefer=prefer;
  const r=await fetcher(url+path,{method,headers:h,body:body&&JSON.stringify(body),signal:AbortSignal.timeout(6500)});
  return {status:r.status,data:await r.json().catch(()=>null)};
 }
 return async req=>{
  const origin=req.headers.get('origin'),allowed=['https://appassets.androidplatform.net'];
  const h={'Cache-Control':'no-store',Vary:'Origin','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info',
   'Access-Control-Allow-Methods':'POST, OPTIONS'};
  if(origin&&allowed.includes(origin))h['Access-Control-Allow-Origin']=origin;
  const send=(x,status=200)=>Response.json(x,{status,headers:h});
  if(origin&&!allowed.includes(origin))return send({code:'ORIGIN_DENIED'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:h});
  if(req.method!=='POST')return send({code:'METHOD_NOT_ALLOWED'},405);
  const access=req.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9._~-]{20,8192})$/)?.[1];
  if(!access)return send({code:'AUTH_REQUIRED'},401);
  try{
   const raw=await req.text();
   if(raw.length>2048)return send({code:'INVALID_INPUT'},400);
   let x;try{x=JSON.parse(raw)}catch{return send({code:'INVALID_INPUT'},400)}
   if(!x||!['read','start','turn','resume'].includes(x.action))return send({code:'INVALID_INPUT'},400);
   const u=await call('/auth/v1/user',{access});
   const user=u.data;
   if(u.status!==200||!UUID.test(user?.id)||user.role!=='authenticated'||user.is_anonymous===true||
      !Number.isFinite(Date.parse(user.email_confirmed_at)))return send({code:'INVALID_SESSION'},401);
   const roster=await call('/rest/v1/rpc/astral_collection',{access,method:'POST',body:{}});
   if(roster.status!==200||!Array.isArray(roster.data))return send({code:'QA_OUTAGE'},503);
   if(!roster.data.some(r=>r.character_id===ROLE))return send({code:'BOUNTY_ROSTER_REQUIRED'},409);
   const table='/rest/v1/astral_slaytia_r2_qa',filter=table+'?user_id=eq.'+user.id;
   const read=async()=>{
    const r=await call(filter,{service:true});
    if(r.status!==200||!Array.isArray(r.data))throw Error('QA_STORE');
    return r.data[0]||null;
   };
   const now=Date.now();
   let row=await read();
   const active=!!row&&Date.parse(row.expires_at)>now;
   if(x.action==='read')return send({enabled:true,clears:[],battle:active?present(row):null});
   if(!UUID.test(x.requestId))return send({code:'INVALID_INPUT'},400);
   if(x.action==='start'){
    if(active&&row.index<6&&row.request_id!==x.requestId)return send({code:'BOUNTY_REQUEST_CONFLICT'},409);
    if(active&&row.request_id===x.requestId)return send(present(row));
    const entry={user_id:user.id,request_id:x.requestId,index:0,resumed:false,expires_at:new Date(now+7*86400000).toISOString()};
    const r=await call(row?filter+'&request_id=eq.'+row.request_id+'&index=eq.'+row.index:table,
     {service:true,method:row?'PATCH':'POST',body:entry,prefer:'return=representation'});
    return r.data?.[0]?send(present(r.data[0])):send({code:'BOUNTY_REQUEST_CONFLICT'},409);
   }
   if(!active||row.request_id!==x.requestId)return send({code:'BOUNTY_REQUEST_CONFLICT'},409);
   const change=async(body)=>{
    const r=await call(filter+'&request_id=eq.'+row.request_id+'&index=eq.'+row.index,
      {service:true,method:'PATCH',body,prefer:'return=representation'});
    return r.data?.[0]||null;
   };
   if(x.action==='resume'){
    if(row.index===5&&!row.resumed)row=await change({resumed:true})||await read();
    return row?.request_id===x.requestId?send(present(row)):send({code:'BOUNTY_REQUEST_CONFLICT'},409);
   }
   if(!Number.isInteger(x.index)||x.index<0||x.index>=6||x.target!=='enemy0'||
      x.slot!==sequence[x.index]?.slot||x.index>row.index)return send({code:'INVALID_INPUT'},400);
   if(x.index<row.index)return send(present(row));
   if(row.index===5&&!row.resumed)return send({code:'BOUNTY_REQUEST_CONFLICT'},409);
   const next=await change({index:row.index+1})||await read();
   return next?.request_id===x.requestId&&next.index>x.index?send(present(next)):send({code:'BOUNTY_REQUEST_CONFLICT'},409);
  }catch{return send({code:'QA_OUTAGE'},503)}
 };
}
if(typeof Deno!=='undefined')Deno.serve(createStage({url:Deno.env.get('SUPABASE_URL'),
 anon:Deno.env.get('SUPABASE_ANON_KEY'),secret:Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}));
