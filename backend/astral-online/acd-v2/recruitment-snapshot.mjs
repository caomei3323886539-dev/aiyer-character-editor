// Read-only adapter for the approved, closed season-one configuration.
// An approved source descriptor comes from server release configuration, never
// uploaded character data, the browser, or a mutable default branch.
import {createHash} from 'node:crypto';
const root='https://raw.githubusercontent.com/caomei3323886539-dev/aiyer-character-editor/';
const file='assets/recruitment/season-one.json';
const maxBytes=131_072;
const SHA=/^[a-f0-9]{64}$/;
const REF=/^[a-f0-9]{40}$/;
const ID=/^CHR-(?!000000)[0-9]{6}$/;
const KEY=/^[a-z0-9][a-z0-9-]{0,99}$/;
const matches=(re,x)=>typeof x==='string'&&re.test(x);
const count=(x,max)=>Array.isArray(x)&&x.length>0&&x.length<=max;
const error=code=>{throw Error(code)};
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const size=(x,lo,hi)=>Number.isSafeInteger(x)&&x>=lo&&x<=hi;

function sourceDescriptor(source){
 if(!object(source)||!matches(REF,source.commit)||!matches(SHA,source.sha256)||!size(source.revision,1,2147483647))
  error('RECRUITMENT_SOURCE_NOT_APPROVED');
 return {commit:source.commit,revision:source.revision,sha256:source.sha256};
}

export function indexApprovedRecruitment(bytes,source){
 const approved=sourceDescriptor(source);
 if(!Buffer.isBuffer(bytes)||!size(bytes.length,1,maxBytes))error('INVALID_RECRUITMENT_CONFIG');
 if(createHash('sha256').update(bytes).digest('hex')!==approved.sha256)error('RECRUITMENT_CONFIG_CHANGED');
 let raw;
 try{raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}catch{error('INVALID_RECRUITMENT_CONFIG')}
 if(!object(raw)||raw.schema_version!==1||raw.weight_total_bp!==10000||
    !count(raw.roster,1000)||!count(raw.pools,100)||!count(raw.first_period?.pool_ids,100))
  error('INVALID_RECRUITMENT_CONFIG');
 if(raw.recruitment_enabled!==false||raw.paid_currency_enabled!==false||raw.status!=='awaiting_authorized_roster')
  error('RECRUITMENT_CONFIG_NOT_CLOSED');
 const roster=new Map(),seenIds=new Set(),pools=new Map(),notices=new Map();
 for(const r of raw.roster){
  if(!object(r)||!matches(KEY,r.key)||roster.has(r.key)||!size(r.rarity,1,5)||
     (r.official_id!==null&&(!matches(ID,r.official_id)||seenIds.has(r.official_id))))
   error('INVALID_RECRUITMENT_ROSTER');
  if(r.official_id!==null)seenIds.add(r.official_id);
  roster.set(r.key,r);
 }
 for(const p of raw.pools){
  if(!object(p)||!matches(KEY,p.id)||pools.has(p.id)||!count(p.groups,20))error('INVALID_RECRUITMENT_POOL');
  if(p.enabled!==false)error('RECRUITMENT_CONFIG_NOT_CLOSED');
  const members=new Set(), ids=[], waiting=[];
  let total=0;
  for(const g of p.groups){
   if(!object(g)||!size(g.weight_bp,1,10000)||!count(g.character_keys,1000))error('INVALID_RECRUITMENT_GROUP');
   total+=g.weight_bp;
   for(const k of g.character_keys){
    if(!roster.has(k)||members.has(k))error('INVALID_RECRUITMENT_MEMBERSHIP');
    members.add(k);
    const r=roster.get(k);
    if(r.official_id!==null)ids.push(r.official_id);
    if(r.official_id===null||r.id_status==='reserved_pending_publication')waiting.push(k);
   }
  }
  if(total!==raw.weight_total_bp)error('INVALID_RECRUITMENT_WEIGHT_TOTAL');
  const featured=p.pity?.qualifying_character_key;
  if(!object(p.pity)||!size(p.pity.draw,1,10000)||
     (featured!==undefined&&(!members.has(featured)||roster.get(featured).official_id===null))||
     (p.milestone!==null&&(!object(p.milestone)||p.milestone.character_key!==featured||!members.has(featured))))
   error('INVALID_RECRUITMENT_REWARD_TARGET');
  pools.set(p.id,{allowedCharacterIds:ids.sort(),revision:approved.revision,configSha256:approved.sha256,status:'browse-only'});
  notices.set(p.id,{unresolvedConfigSlots:waiting.sort(),slotCount:members.size});
 }
 if(new Set(raw.first_period.pool_ids).size!==pools.size||raw.first_period.pool_ids.length!==pools.size||
    raw.first_period.pool_ids.some(k=>!pools.has(k)))
  error('INVALID_RECRUITMENT_PERIOD');
 return {source:approved,pools,notices};
}

export function makeApprovedRecruitmentReader({getApprovedSource,fetcher=fetch}){
 return async function read(){
  const approved=sourceDescriptor(await getApprovedSource());
  const response=await fetcher(root+approved.commit+'/'+file,{redirect:'error',signal:AbortSignal.timeout(10_000)});
  if(!response.ok||!response.body)error('RECRUITMENT_SOURCE_UNAVAILABLE');
  const reader=response.body.getReader(), chunks=[];
  let total=0;
  try{
   while(true){
    const {value,done}=await reader.read();
    if(done)break;
    total+=value.byteLength;
    if(total>maxBytes){await reader.cancel();error('INVALID_RECRUITMENT_CONFIG')}
    chunks.push(Buffer.from(value));
   }
  }finally{reader.releaseLock()}
  return indexApprovedRecruitment(Buffer.concat(chunks,total),approved);
 };
}
