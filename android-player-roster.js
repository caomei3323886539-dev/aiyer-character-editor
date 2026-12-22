/* Player data is the intersection of the public release and this account's collection.
 * Legacy storage is never used as a fallback for either source.
 */
(()=>{
 'use strict';
 const issued=new WeakMap();
 let generation=0,pending=null;
 window.addEventListener('astral-account-change',()=>{generation++;pending=null});
 const owner=()=>window.AstralAccountUI?.state()?.account?.user_id||null;
 const current=r=>r?.generation===generation&&r?.owner===owner();
 const canBattle=c=>current(issued.get(c));
 const dataUrl=blob=>new Promise((resolve,reject)=>{
  const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);
 });
 const cacheApi=()=>window.AstralAccountClient||{};
 // Public, verified artwork only; no ownership or account data is cached here.
 const artCache=new Map();
 function officialArt(c,kind){
  const asset=c.assets[kind];if(!asset)return Promise.resolve('');
  const key=asset.path+':'+asset.sha256+':'+asset.bytes;
  if(artCache.has(key))return artCache.get(key);
  const catalog=window.AstralOfficialCatalog;
  const pendingArt=(async()=>dataUrl(await catalog.verifiedPortrait(asset,{location})))().catch(()=>{if(artCache.get(key)===pendingArt)artCache.delete(key);return ''});
  if(artCache.size>=8)artCache.delete(artCache.keys().next().value);
  artCache.set(key,pendingArt);
  return pendingArt;
 }
 function readSnapshot(accountId){
  try{return cacheApi().loadOwnedRosterSnapshot?.(accountId)||null}catch{return null}
 }
 function writeSnapshot(accountId,snapshot){
  try{cacheApi().saveOwnedRosterSnapshot?.(accountId,snapshot)}catch{}
 }
 async function assemble(stamp,rows,collection,cached){
  const catalog=window.AstralOfficialCatalog;
  const owned=catalog.ownership(collection);
  if(!current(stamp)||owned.state!=='ready')throw Error('collection');
  const released=catalog.readRows(rows).filter(c=>owned.levels.has(c.id));
  const portraits=new Map(released.slice(0,4).map(c=>[c.id,officialArt(c,'portrait')]));
  const bonds=new Map(),growths=new Map();
  if(window.AstralAccountUI.bond){
   for(const c of released.filter(c=>catalog.validateSlaytiaRelease(c))){
    if(!current(stamp))throw Error('account changed');
    try{bonds.set(c.id,await window.AstralAccountUI.bond(c.id))}
    catch(error){
     if(cached?.bond?.[c.id])bonds.set(c.id,cached.bond[c.id]);
     else if(error.status!==404)throw error;
    }
   }
  }else if(cached?.bond){
   for(const [id,bond] of Object.entries(cached.bond))bonds.set(id,bond);
  }
  const roster=[];
  for(let i=0;i<released.length;i+=4){
   if(!current(stamp))throw Error('account changed');
   roster.push(...await Promise.all(released.slice(i,i+4).map(async c=>{
    const canBattle=catalog.validateSlaytiaRelease(c);
    const collectionLevel=owned.levels.get(c.id);
    let growth=null,weapon=null;
    if(canBattle&&c.revision===2){
     try{growth=await window.AstralAccountUI.characterGrowth(c.id)}
     catch(error){
      growth=cached?.growth?.[c.id]||null;
      if(!growth)throw error;
     }
     if(window.AstralAccountUI.weaponGrowth){
      try{weapon=(await window.AstralAccountUI.weaponGrowth()).weapon??null}
      catch(error){if(!cached?.growth?.[c.id])throw error}
     }
    }
    const [portrait,battlePortrait]=await Promise.all([
     portraits.get(c.id)||officialArt(c,'portrait'),canBattle?officialArt(c,'battle-portrait'):null
    ]);
    const bond=bonds.get(c.id);
    const battle=canBattle&&c.revision===2?catalog.slaytiaR2Battle(c,growth,bond,stamp.owner):null;
    if(battle)battle.snapshot=window.AstralWeaponGrowth?.applyBattle(c,battle.snapshot,weapon)??battle.snapshot;
    if(growth)growths.set(c.id,growth);
    const level=battle?.level??collectionLevel;
    const combat=canBattle?battle?.combat??{level,baseAttributes:Object.fromEntries(
     Object.entries(catalog.slaytiaStats(level)).map(([key,total])=>[key,{total:total+(bond?.[key]??0)}])
    )}:null;
    const player=Object.freeze({id:c.id,revision:c.revision,name:c.name,element:c.element,
     level,race:c.race,role:c.role,rarity:c.rarity,portrait,battlePortrait:battlePortrait||portrait,
     ...(combat?{combat}:{}),...(battle?{slaytiaRules:battle.slaytiaRules}:{})});
    if(canBattle)issued.set(player,{...stamp,snapshot:battle?.snapshot});
    return player;
   })));
  }
  if(!current(stamp))throw Error('account changed');
  const message=!roster.length?'当前账号尚未持有已发行角色。':!roster.some(c=>issued.has(c))?'已持有角色的战斗配置尚未开放。':'';
  return {message,roster,bonds,growths,released};
 }
 async function sync(stamp){
  const result=(state,message,roster=[])=>Object.freeze({...stamp,state,message,roster:Object.freeze(roster)});
  if(!stamp.owner)return result('guest','登录并持有正式角色后即可编队。');
  const cached=readSnapshot(stamp.owner);
  try{
   const catalog=window.AstralOfficialCatalog;
   const [rows,collection]=await Promise.all([
    window.AstralAccountClient.create().worldCatalog(),
    window.AstralAccountUI.readCatalogOwnership()
   ]);
   const owned=catalog.ownership(collection);
   if(!current(stamp)||owned.state!=='ready')throw Error('collection');
   const built=await assemble(stamp,rows,collection,cached);
   writeSnapshot(stamp.owner,{
    worldCatalog:rows,
    collection:collection.rows,
    bond:Object.fromEntries(built.bonds),
    growth:Object.fromEntries(built.growths),
    updatedAt:Date.now()
   });
   return result('ready',built.message,built.roster);
  }catch{
   if(!Array.isArray(cached?.worldCatalog)||!cached.worldCatalog.length||!Array.isArray(cached?.collection))return result('unavailable','暂时无法同步官方角色，请重试。');
   try{
    const built=await assemble(stamp,cached.worldCatalog,{state:'ready',rows:cached.collection},cached);
    return result('ready',built.message,built.roster);
   }catch{return result('unavailable','暂时无法同步官方角色，请重试。')}
  }
 }
 function load(){
  const stamp={generation,owner:owner()};
  if(pending&&current(pending))return pending.promise;
  const ticket={...stamp};pending=ticket;
  ticket.promise=sync(stamp).finally(()=>{if(pending===ticket)pending=null});return ticket.promise;
 }
 window.AstralPlayerRoster=Object.freeze({load,current,canBattle,battleSnapshot:c=>canBattle(c)?issued.get(c).snapshot:null});
})();
