/* AMI: public material catalog, never an inventory authority. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AstralMaterials=api})(globalThis,function(){
'use strict';
const names=['中级魔导书','高级魔导书','特级魔导书','最后的遗愿','虹石','中级强化石','高级强化石','特级强化石','魔力回路','魔力回路Ⅱ','通用型缇娅','智能型缇娅MKⅡ','全能型缇娅MKⅢ'];
const quality=['蓝✦✦✦','紫✦✦✦✦','金✦✦✦✦✦','金✦✦✦✦✦','金✦✦✦✦✦','蓝✦✦✦','紫✦✦✦✦','金✦✦✦✦✦','金✦✦✦✦✦','金✦✦✦✦✦','紫✦✦✦✦','金✦✦✦✦✦','红✦✦✦✦✦✦'];
const xp={ '001':8000,'002':12000,'003':25000,'006':2000,'007':7500,'008':20000 };
const kinds=['character-xp','character-xp','character-xp','skill','weapon-ascension','weapon-xp','weapon-xp','weapon-xp','reserved-cap','reserved-cap','magic-rank','magic-rank','magic-rank'];
function validate(doc){
 if(doc?.version!=='AMI-1.1-art-candidate'||!Array.isArray(doc.materials)||doc.materials.length!==13)throw Error('AMI manifest');
 const rows=doc.materials.map((m,i)=>{
 const id=String(i+1).padStart(3,'0');
 if(m?.id!==id||m.name!==names[i]||m.quality!==quality[i]||m.image!=='icons/'+id+'.png'||!/^[a-f0-9]{64}$/.test(m.sha256)||!Number.isSafeInteger(m.bytes)||m.bytes<57||m.bytes>2000000||['source','effect','description'].some(k=>typeof m[k]!=='string'||!m[k].trim())||(xp[id]&&!m.effect.includes(String(xp[id])+(i<3?'角色经验值':'武器经验值'))))throw Error('AMI material '+id);
 return Object.freeze({...m,kind:kinds[i],xp:xp[id]||0,icon:'assets/materials/'+m.image});
 });
 return Object.freeze(rows);
}
async function load(fetcher=globalThis.fetch){const response=await fetcher('assets/materials/materials.json',{cache:'no-store'});if(!response.ok)throw Error('AMI resource unavailable');return validate(await response.json())}
function catalogItems(rows){return rows.map(m=>({name:m.name,category:'材料',tab:'材料',qty:'',source:m.source,note:m.effect+'\n\n'+m.description+'\n\n获取途径：'+m.source,image:m.icon,quality:m.quality,materialId:m.id,kind:m.kind,catalogOnly:true}))}
return Object.freeze({validate,load,catalogItems});
});
