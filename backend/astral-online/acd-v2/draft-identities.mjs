// Advisory ID/revision assignment. Never imports player data, writes a registry, or publishes.
const KEY=/^[a-z0-9][a-z0-9-]{0,62}$/;
const ID=/^CHR-[0-9]{6}$/;
const MAX_REV=2147483647;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const fail=code=>{throw Error(code)};
const validRevision=n=>Number.isInteger(n)&&n>=0&&n<=MAX_REV;
function parseRegistry(rows){
 if(!Array.isArray(rows)||rows.length>100000)fail('INVALID_REGISTRY');
 const ids=new Map(),keys=new Map();
 for(const row of rows){
  if(!row||typeof row.characterId!=='string'||!ID.test(row.characterId)||
   !validRevision(row.revision)||!['published','retired','reserved'].includes(row.status)||
   (row.status==='reserved'?row.revision!==0:row.revision===0)||
   !(row.key===null||typeof row.key==='string'&&KEY.test(row.key))||
   ids.has(row.characterId)||(row.key!==null&&keys.has(row.key)))fail('INVALID_REGISTRY');
  const fixed={characterId:row.characterId,revision:row.revision,status:row.status,key:row.key};
  ids.set(row.characterId,fixed);
  if(row.key!==null)keys.set(row.key,fixed);
 }
 return {ids,keys};
}
export function assignDraftIdentities({requests,registry,first,last}){
 if(!Number.isInteger(first)||!Number.isInteger(last)||first<1||last>999999||first>last||
   !Array.isArray(requests)||requests.length<1||requests.length>100)fail('INVALID_REQUEST');
 const {ids,keys}=parseRegistry(registry);
 const seenKeys=new Set(),seenIds=new Set(),pending=[];
 for(const req of requests){
  if(!req||typeof req.key!=='string'||!KEY.test(req.key)||seenKeys.has(req.key)||
   !(req.legacyId===undefined||typeof req.legacyId==='string'&&ID.test(req.legacyId)))fail('INVALID_REQUEST');
  seenKeys.add(req.key);
  const mapped=keys.get(req.key);
  const legacy=req.legacyId?ids.get(req.legacyId):undefined;
  // An existing unbound legacy ID can only be adopted by an explicit import.
  if(req.legacyId&&(!legacy||(legacy.key!==null&&legacy.key!==req.key)||
     (mapped&&mapped.characterId!==req.legacyId)))fail('LEGACY_ID_CONFLICT');
  const current=mapped||legacy;
  if(current&&(current.status==='retired'||current.revision===MAX_REV))fail('IDENTITY_NOT_RELEASABLE');
  if(current&&seenIds.has(current.characterId))fail('DUPLICATE_IDENTITY');
  if(current)seenIds.add(current.characterId);
  pending.push({key:req.key,current});
 }
 let next=first;
 const roles=pending.sort((a,b)=>cmp(a.key,b.key)).map(({key,current})=>{
  let characterId=current?.characterId;
  if(!characterId){
   while(next<=last){
    const candidate='CHR-'+String(next++).padStart(6,'0');
    if(!ids.has(candidate)&&!seenIds.has(candidate)){characterId=candidate;break}
   }
   if(!characterId)fail('ID_RANGE_EXHAUSTED');
   seenIds.add(characterId);
  }
  const expectedRevision=current?.revision??0;
  return {key,characterId,expectedRevision,revision:expectedRevision+1,
   mode:expectedRevision?'increment':'new'};
 });
 return {schema:'acd-draft-identities/2',roles,productionMutation:false,requiresRegistryReservation:true};
}
