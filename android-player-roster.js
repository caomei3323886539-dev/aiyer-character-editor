/* Player data is the intersection of the public release and this account's collection.
 * Legacy storage is never used as a fallback for either source.
 */
(()=>{
 'use strict';
 const issued=new WeakSet();
 let generation=0,pending=null;
 window.addEventListener('astral-account-change',()=>{generation++;pending=null});
 const owner=()=>window.AstralAccountUI?.state()?.account?.user_id||null;
 const current=r=>r?.generation===generation&&r?.owner===owner();
 const dataUrl=blob=>new Promise((resolve,reject)=>{
  const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);
 });
 // Public, verified artwork only; no ownership or account data is cached here.
 const artCache=new Map();
 function officialArt(c,kind){
  const asset=c.assets[kind];if(!asset)return Promise.resolve('');
  const key=asset.path+':'+asset.sha256+':'+asset.bytes;
  if(artCache.has(key))return artCache.get(key);
  const catalog=window.AstralOfficialCatalog;
  const pending=(async()=>{
   if(location.hostname==='appassets.androidplatform.net'&&c.id==='CHR-900001'&&c.revision===1){
    try{return await dataUrl(await catalog.verifiedPortrait(asset))}catch{}
   }
   return dataUrl(await catalog.verifiedPortrait(asset,{fetcher:(path,init)=>fetch(catalog.assetLocation(path,location),init)}));
  })().catch(()=>{if(artCache.get(key)===pending)artCache.delete(key);return ''});
  if(artCache.size>=8)artCache.delete(artCache.keys().next().value);
  artCache.set(key,pending);
  return pending;
 }
 async function sync(stamp){
  const result=(state,message,roster=[])=>Object.freeze({...stamp,state,message,roster:Object.freeze(roster)});
  if(!stamp.owner)return result('guest','登录并持有正式角色后即可编队。');
  try{
   const catalog=window.AstralOfficialCatalog;
   const [rows,collection]=await Promise.all([
    window.AstralAccountClient.create().worldCatalog(),
    window.AstralAccountUI.readCatalogOwnership()
   ]);
   const owned=catalog.ownership(collection);
   if(!current(stamp)||owned.state!=='ready')throw Error('collection');
   const released=catalog.readRows(rows).filter(c=>owned.levels.has(c.id));
   // Bound parallel art requests; one broken optional portrait never grants access.
   const portraits=new Map(released.slice(0,4).map(c=>[c.id,officialArt(c,'portrait')]));
   const bonds=new Map();
   if(window.AstralAccountUI.bond){
    for(const c of released.filter(c=>catalog.validateSlaytiaRelease(c))){
     if(!current(stamp))throw Error('account changed');
     try{bonds.set(c.id,await window.AstralAccountUI.bond(c.id))}
     catch(error){if(error.status!==404)throw error}
    }
   }
   const roster=[];
   for(let i=0;i<released.length;i+=4){
    if(!current(stamp))throw Error('account changed');
    roster.push(...await Promise.all(released.slice(i,i+4).map(async c=>{
     const canBattle=catalog.validateSlaytiaRelease(c);
     const level=owned.levels.get(c.id);
     const [portrait,battlePortrait,growth]=await Promise.all([
      portraits.get(c.id)||officialArt(c,'portrait'),canBattle?officialArt(c,'battle-portrait'):null,
      canBattle&&c.revision===2?window.AstralAccountUI.characterGrowth(c.id):null
     ]);
     const bond=bonds.get(c.id);
     if(canBattle&&c.revision===2&&(growth?.characterId!==c.id||!Array.isArray(growth.talents)))throw Error('R2 growth unavailable');
     const active=new Set(growth?.talents||[]);
     const player=Object.freeze({id:c.id,revision:c.revision,name:c.name,element:c.element,
      level,race:c.race,role:c.role,rarity:c.rarity,portrait,battlePortrait:battlePortrait||portrait,
      ...(canBattle?{...(c.revision===2?{slaytiaRules:'slaytia-r2/1'}:{}),combat:{level,...(growth?{talents:catalog.slaytiaTalents.map((t,i)=>({...t,active:active.has(i+1)}))}:{}),baseAttributes:Object.fromEntries(Object.entries(catalog.slaytiaStats(level)).map(([k,total])=>[k,{total:total+(bond?.[k]??0)}]))}}:{})});
     if(canBattle)issued.add(player);
     return player;
    })));
   }
   if(!current(stamp))throw Error('account changed');
   const message=!roster.length?'当前账号尚未持有已发行角色。':!roster.some(c=>issued.has(c))?'已持有角色的战斗配置尚未开放。':'';
   return result('ready',message,roster);
  }catch{return result('unavailable','暂时无法同步官方角色，请重试。')}
 }
 function load(){
  const stamp={generation,owner:owner()};
  if(pending&&current(pending))return pending.promise;
  const ticket={...stamp};pending=ticket;
  ticket.promise=sync(stamp).finally(()=>{if(pending===ticket)pending=null});return ticket.promise;
 }
 window.AstralPlayerRoster=Object.freeze({load,current,canBattle:c=>issued.has(c)});
})();
