/* ACD official read model. Trust boundary: authenticated server catalog and collection.
 * Never reads localStorage, imported archives or ACP packages. No local ownership grants.
 * Server must enforce publication signatures, ownership and battle authorization.
 */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AstralOfficialRegistry=api})(globalThis,function(){
'use strict';
const id=/^CHR-[0-9]{6}$/,digest=/^[a-f0-9]{64}$/,elements=['火','水','风','雷','冰','草','地','光','暗','空数'],roles=['输出','坦克','辅助','治疗','召唤'];
const clone=x=>JSON.parse(JSON.stringify(x)),integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
function catalogRow(x){if(!x||!id.test(x.character_id)||!integer(x.revision,1,2147483647)||x.schema_version!==1||typeof x.display_name!=='string'||!x.display_name.trim()||!elements.includes(x.element)||!roles.includes(x.role)||!x.profile||typeof x.profile.race!=='string'||typeof x.profile.description!=='string'||!x.battle_config||!Array.isArray(x.battle_config.skills)||x.battle_config.skills.length!==4||!Array.isArray(x.asset_manifest)||x.asset_manifest.length!==3)throw Error('Invalid official catalog row');
const kinds=new Set();for(const a of x.asset_manifest){if(!a||!['portrait','battle-portrait','avatar'].includes(a.kind)||kinds.has(a.kind)||a.path!=='assets/character/official/'+x.character_id+'/r'+x.revision+'/'+a.kind+'.png'||!digest.test(a.sha256)||!integer(a.bytes,57,20*1024*1024))throw Error('Invalid official asset');kinds.add(a.kind)}
return clone(x)}
function create(client){if(!client||typeof client.catalog!=='function'||typeof client.collection!=='function'||typeof client.state!=='function')throw Error('Official account client required');let epoch=0,rows=[],owned=[],actor=null;
function clear(){epoch++;rows=[];owned=[];actor=null}
function identity(){const s=client.state();return s?.mode==='account'&&typeof s.account?.user_id==='string'?s.account.user_id:null}
function check(){if(actor!==identity())clear()}
async function refresh(){clear();const token=epoch,user=identity();const raw=await client.catalog();if(!Array.isArray(raw)||raw.length>1000)throw Error('Invalid catalog');const next=raw.map(catalogRow),map=new Map(next.map(x=>[x.character_id,x]));if(map.size!==next.length)throw Error('Duplicate official ID');const collection=user?await client.collection():[];if(!Array.isArray(collection)||collection.length>1000)throw Error('Invalid collection');const seen=new Set(),joined=[];for(const x of collection){if(!x||!id.test(x.character_id)||seen.has(x.character_id)||!integer(x.level,1,90)||!integer(x.breakthrough,0,9))throw Error('Invalid ownership row');seen.add(x.character_id);const c=map.get(x.character_id);if(c)joined.push({character:clone(c),level:x.level,breakthrough:x.breakthrough})}if(token!==epoch||identity()!==user)throw Error('Stale account response');rows=next;owned=joined;actor=user;return read()}
function read(){check();return {catalog:clone(rows),owned:clone(owned),accountId:actor}}
function getOwned(characterId){check();const x=owned.find(x=>x.character.character_id===characterId);return x?clone(x):null}
return Object.freeze({refresh,read,getOwned,clear})}
return Object.freeze({create});
});
