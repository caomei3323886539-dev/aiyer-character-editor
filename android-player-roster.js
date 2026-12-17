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
 async function officialArt(c,kind){
  const asset=c.assets[kind];if(!asset)return '';
  const catalog=window.AstralOfficialCatalog;
  try{
   if(location.hostname==='appassets.androidplatform.net'&&c.id==='CHR-900001'&&c.revision===1){
    try{return await dataUrl(await catalog.verifiedPortrait(asset))}catch{}
   }
   return await dataUrl(await catalog.verifiedPortrait(asset,{fetcher:(path,init)=>fetch(catalog.assetLocation(path,location),init)}));
  }catch{return ''}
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
   const bonds=new Map();
   if(window.AstralAccountUI.bond){
    for(const c of released.filter(c=>catalog.validateSlaytiaRelease(c))){
     if(!current(stamp))throw Error('account changed');
     try{bonds.set(c.id,await window.AstralAccountUI.bond(c.id))}
     catch(error){if(error.status!==404)throw error}
    }
   }
   const candidate=released.find(c=>c.id==='CHR-900002'&&c.revision===1&&c.element==='暗'&&c.assets['battle-portrait']?.sha256==='6871203b44acd6bd06d599d1c2d19b87f8bb29e3a4ae807e021cc8de5fa93cfa');
   // Opt-in for server-verified released R1 only; no trial/local or generic skill fallback.
   const soulAccess=candidate&&await Promise.resolve().then(()=>window.AstralAccountUI.feliciaBattle('available')).catch(()=>null);
   const roster=[];
   for(let i=0;i<released.length;i+=4){
    if(!current(stamp))throw Error('account changed');
    roster.push(...await Promise.all(released.slice(i,i+4).map(async c=>{
     const soul=c===candidate&&soulAccess?.available===true;
     const canBattle=catalog.validateSlaytiaRelease(c);
     const level=owned.levels.get(c.id);
     const [portrait,battlePortrait]=await Promise.all([officialArt(c,'portrait'),canBattle||soul?officialArt(c,'battle-portrait'):null]);
     const bond=bonds.get(c.id);
     const player=Object.freeze({id:c.id,revision:c.revision,name:c.name,element:c.element,
      level,race:c.race,role:c.role,rarity:c.rarity,portrait,battlePortrait:battlePortrait||portrait,
      ...(soul&&battlePortrait?{mechanism:'soul-link-v1'}:{}),
      ...(canBattle?{combat:{level,baseAttributes:Object.fromEntries(Object.entries(catalog.slaytiaStats(level)).map(([k,total])=>[k,{total:total+(bond?.[k]??0)}]))}}:{})});
     if(canBattle||player.mechanism)issued.add(player);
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
