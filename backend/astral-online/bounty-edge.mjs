import weapons from '../../astral-weapon-growth.js';
import catalog from '../../astral-official-catalog.js';
import skills from '../../astral-portrait-skills.js';
import elements from '../../astral-portrait-elements.js';
import combat from '../../astral-portrait-team.js';
import { R2_PROTOCOL } from './slaytia-release-compat.mjs';
import { bountyEncounter } from './bounty-encounters.mjs';
import { replayBountyState } from './bounty-replay.mjs';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const directions = new Set(['character_exp','weapon_exp','contract_exp','character_ascension','weapon_ascension','magic_gear']);
const androidOrigin = 'https://appassets.androidplatform.net';
const error = code => Object.assign(new Error(code), { code });

async function ownedTeam(rows, collection, actor, rpc) {
  const ownership = catalog.ownership({state:'ready',rows:collection});
  if (ownership.state !== 'ready') throw error('BOUNTY_ROSTER_UNAVAILABLE');
  const row = catalog.readRows(rows).find(character =>
    ownership.levels.has(character.id) && catalog.validateSlaytiaRelease(character));
  if (!row) throw error('BOUNTY_ROSTER_REQUIRED');
  let character=row;
  let snapshot;
  if(row.revision===2){
    const [growth,bond,weapon]=await Promise.all([
      rpc('astral_character_growth',{p_character:row.id}),
      rpc('astral_bond',{p_character:row.id,p_action:'read'}),
      rpc('astral_weapon_growth',{p_action:'read'}).catch(e=>{if(e.code==='WEAPON_RPC_MISSING')return null;throw e})
    ]);
    try{
      const battle=catalog.slaytiaR2Battle(row,growth,bond,actor);
      character={...row,level:battle.level,combat:battle.combat,slaytiaRules:battle.slaytiaRules};
      snapshot=weapons.applyBattle(character,battle.snapshot,weapon?weapons.check(weapon,actor).weapon:null);
    }catch{throw error('BOUNTY_ROSTER_UNAVAILABLE')}
  }else{
    // Older clients keep the historical R1 battle rules.
    const level=ownership.levels.get(row.id);
    const base=catalog.slaytiaStats(level);
    character={...row,level,combat:{level,baseAttributes:Object.fromEntries(
      Object.entries(base).map(([key,total])=>[key,{total}])
    )}};
    snapshot={base,advanced:{}};
  }
  const {base}=snapshot;
  return [{ name: character.name, characterId:row.id, revision:row.revision, base, config: skills.compile(character,snapshot),
    elemental: elements.archive(character,snapshot) }];
}

function replay(record, commands = record.commands) {
  return replayBountyState({ ...record.snapshot,enemies:bountyEncounter(record.tier) },commands);
}

function present(requestId, record) {
  const state = replay(record);
  const units = list => list.map(({ id,name,hp,maxHp,mp,maxMp,slaytiaRifts,slaytiaResonance })=>({
    id,name,hp,maxHp,mp,maxMp,...(slaytiaRifts?{rifts:Object.values(slaytiaRifts).filter(m=>m.stacks>0)}:{}),
    ...(slaytiaResonance?{resonance:slaytiaResonance}:{})
  }));
  const finished = record.receipt || state.result;
  return { requestId, index:record.commands.length, turns:state.turn, result:state.result,
    receipt:record.receipt, allies:units(state.allies), enemies:units(state.enemies),
    skills:finished?[]:[...state.skillset.map((s,slot)=>({ name:s.name,slot,reason:combat.reason(state,slot) })),
      { name:'待机',slot:-1,reason:combat.reason(state,-1) }] };
}

export function createBountyHandler({ url, anonKey, serviceKey, fetcher=fetch, random=crypto }) {
  return async function handle(req) {
    const origin=req.headers.get('origin');
    const allowed=!origin||origin===androidOrigin||origin==='https://caomei3323886539-dev.github.io';
    const headers={ 'Content-Type':'application/json','Cache-Control':'no-store',Vary:'Origin',
      'Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS' };
    if(allowed&&origin)headers['Access-Control-Allow-Origin']=origin;
    const send=(value,status=200)=>new Response(JSON.stringify(value),{status,headers});
    if(!allowed)return send({code:'ORIGIN_DENIED'},403);
    if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
    if(req.method!=='POST')return send({code:'METHOD_NOT_ALLOWED'},405);
    const access=req.headers.get('authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1];
    if(!access)return send({code:'AUTH_REQUIRED'},401);
    async function get(path, options={}, admin=false) {
      const key=admin?serviceKey:anonKey;
      const response=await fetcher(url+path,{...options,headers:{apikey:key,
        Authorization:'Bearer '+(admin?serviceKey:access),'Content-Type':'application/json'}});
      const body=await response.json();
      if(!response.ok) {
        const message=body?.message;
        if(path.endsWith('/astral_weapon_growth')&&response.status===404)throw error('WEAPON_RPC_MISSING');
        if(response.status===403&&['GROWTH_NOT_OWNED','BOND_NOT_OWNED'].includes(message))
          throw error('BOUNTY_ROSTER_UNAVAILABLE');
        if(!admin&&(response.status===401||path==='/auth/v1/user'&&response.status===403))throw error('INVALID_SESSION');
        if(response.status===403&&message==='INVENTORY_FORBIDDEN')throw error('BOUNTY_ACCOUNT_UNAVAILABLE');
        if(typeof message==='string'&&/^(BOUNTY_[A-Z_]+|STA_INSUFFICIENT)$/.test(message))throw error(message);
        throw error('BOUNTY_UPSTREAM');
      }
      return body;
    }
    const rpc=(name,data,admin=false)=>get('/rest/v1/rpc/'+name,{method:'POST',body:JSON.stringify(data)},admin);
    try{
      const raw=await req.text();
      if(raw.length>2048)throw error('BOUNTY_INVALID_REQUEST');
      let input;
      try{input=JSON.parse(raw)}catch{throw error('BOUNTY_INVALID_REQUEST')}
      if(!input||!['start','turn','resume'].includes(input.action)||!uuid.test(input.requestId??''))
        throw error('BOUNTY_INVALID_REQUEST');
      const [gate,user]=await Promise.all([rpc('astral_bounty',{p_action:'read'}),get('/auth/v1/user')]);
      if(!uuid.test(user?.id??''))throw error('INVALID_SESSION');
      const state=(p_action,extra={})=>rpc('astral_bounty_battle_state',
        {p_user:user.id,p_request:input.requestId,p_action,...extra},true);
      let record;
      if(input.action==='start'){
        if(!gate.enabled)throw error('BOUNTY_DISABLED');
        if(!directions.has(input.direction)||![1,2,3].includes(input.tier))throw error('BOUNTY_INVALID_REQUEST');
        if(input.protocol!==undefined && input.protocol!==R2_PROTOCOL)throw error('BOUNTY_INVALID_REQUEST');
        const catalogRoute=input.protocol===R2_PROTOCOL?'/v2/world-catalog':'/v1/world-catalog';
        const [world,collection]=await Promise.all([
          get('/functions/v1/astral-account'+catalogRoute),
          rpc('astral_collection',{})
        ]);
        const allies=await ownedTeam(world.characters,collection,user.id,rpc);
        await rpc('astral_bounty',{p_action:'challenge',p_request:input.requestId,p_direction:input.direction,p_tier:input.tier});
        const seed=random.getRandomValues(new Uint32Array(1))[0]||1;
        record=await state('init',{p_snapshot:{allies,seed}});
      }else record=await state('read');
      if(!record.snapshot)throw error('BOUNTY_INVALID_SNAPSHOT');
      if(input.action==='turn'&&!record.receipt){
        if(!Number.isInteger(input.index)||input.index<0||input.index>record.commands.length||
          !Number.isInteger(input.slot)||input.slot< -1||input.slot>3||
          typeof input.target!=='string'||!/^enemy[0-3]$/.test(input.target))throw error('BOUNTY_INVALID_COMMAND');
        const command={slot:input.slot,target:input.target};
        if(input.index<record.commands.length){
          const prior=record.commands[input.index];
          if(prior.slot!==command.slot||prior.target!==command.target)throw error('BOUNTY_REQUEST_CONFLICT');
        }else{
          const outcome=replay(record,[...record.commands,command]).result;
          record=await state('advance',{p_index:input.index,p_command:command,p_result:outcome});
        }
      }else if(!record.receipt){
        const outcome=replay(record).result;
        if(outcome)record=await state('advance',{p_index:record.commands.length,p_result:outcome});
      }
      return send(present(input.requestId,record));
    }catch(e){
      const code=e.code||(typeof e.message==='string'&&/^BOUNTY_[A-Z_]+$/.test(e.message)?e.message:'BOUNTY_UPSTREAM');
      return send({code},code==='INVALID_SESSION'?401:code==='BOUNTY_UPSTREAM'?503:400);
    }
  };
}
