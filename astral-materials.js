/* AMI: public material catalog, never an inventory authority. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AstralMaterials=api})(globalThis,function(){
'use strict';
const names=['中级魔导书','高级魔导书','特级魔导书','最后的遗愿','虹石','中级强化石','高级强化石','特级强化石','魔力回路','魔力回路Ⅱ','通用型缇娅','智能型缇娅MKⅡ','全能型缇娅MKⅢ'];
const quality=['蓝✦✦✦','紫✦✦✦✦','金✦✦✦✦✦','金✦✦✦✦✦','金✦✦✦✦✦','蓝✦✦✦','紫✦✦✦✦','金✦✦✦✦✦','金✦✦✦✦✦','金✦✦✦✦✦','紫✦✦✦✦','金✦✦✦✦✦','红✦✦✦✦✦✦'];
const xp={ '001':8000,'002':12000,'003':25000,'006':100,'007':500,'008':2000 };
const kinds=['character-xp','character-xp','character-xp','skill','weapon-ascension','weapon-xp','weapon-xp','weapon-xp','reserved-cap','reserved-cap','magic-rank','magic-rank','magic-rank'];
function validate(doc){
 if(doc?.version!=='AMI-1.1-art-candidate'||!Array.isArray(doc.materials)||doc.materials.length!==13)throw Error('AMI manifest');
 const rows=doc.materials.map((m,i)=>{
 const id=String(i+1).padStart(3,'0');
 if(m?.id!==id||m.name!==names[i]||m.quality!==quality[i]||m.image!=='icons/'+id+'.png'||!/^[a-f0-9]{64}$/.test(m.sha256)||!Number.isSafeInteger(m.bytes)||m.bytes<57||m.bytes>2000000||['source','effect','description'].some(k=>typeof m[k]!=='string'||!m[k].trim())||(i<3&&!m.effect.includes(String(xp[id])+'角色经验值')))throw Error('AMI material '+id);
 const effect=kinds[i]==='weapon-xp'?'使用后可提供 '+xp[id].toLocaleString('zh-CN')+' 点武器经验。':m.effect;
 return Object.freeze({...m,effect,kind:kinds[i],xp:xp[id]||0,icon:'assets/materials/'+m.image});
 });
 return Object.freeze(rows);
}
async function load(fetcher=globalThis.fetch){const response=await fetcher('assets/materials/materials.json',{cache:'no-store'});if(!response.ok)throw Error('AMI resource unavailable');return validate(await response.json())}
// World Records also includes designs that are not yet enabled in account inventory.
function validateWorld(base,docs){
 const ids=new Set(base.map(m=>m.id)), names=new Set(base.map(m=>m.name));
 const extra=docs.flatMap(doc=>{
  if(doc?.schema!==1||!Array.isArray(doc.materials))throw Error('World material manifest');
  return doc.materials.map(m=>{
   if(!m||typeof m.id!=='string'||!/^\d{3}$/.test(m.id)||m.id==='000'||ids.has(m.id)||names.has(m.name)||
     !['绿','蓝','金'].includes(m.color)||!Number.isInteger(m.rarity)||m.rarity<1||m.rarity>6||
     typeof m.image!=='string'||!/^icons\/(?:contract|ascension|magic-gear)\/[\p{L}\p{N}-]+\.png$/u.test(m.image)||
     ['name','source','effect','description','category'].some(k=>typeof m[k]!=='string'||!m[k].trim()))throw Error('World material '+m?.id);
   ids.add(m.id); names.add(m.name);
   return Object.freeze({...m,quality:m.color+'✦'.repeat(m.rarity),icon:'assets/materials/'+m.image});
  });
 });
 return Object.freeze([...base,...extra]);
}
async function loadWorld(fetcher=globalThis.fetch){
 const [base,...docs]=await Promise.all([load(fetcher),...['world-items.json','magic-gear-materials.json'].map(async file=>{
  const response=await fetcher('assets/materials/'+file,{cache:'no-store'});
  if(!response.ok)throw Error('World material resource unavailable');
  return response.json();
 })]);
 return validateWorld(base,docs);
}
function catalogItems(rows){return rows.map(m=>({name:m.name,category:'材料',tab:'材料',qty:'',source:m.source,note:m.effect+'\n\n'+m.description+'\n\n获取途径：'+m.source,image:m.icon,quality:m.quality,materialId:m.id,kind:m.kind,catalogOnly:true}))}
return Object.freeze({validate,load,validateWorld,loadWorld,catalogItems});
});
