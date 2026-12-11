// Explicit reviewed per-skill effect multipliers. No default scaling or inferred level cap.
export function applyReviewedSkillLevels(config,levels,review){
 const fail=p=>{throw Error('Skill growth review: '+p)};
 if(!Array.isArray(levels)||levels.length!==4||!Array.isArray(config.skills)||config.skills.length!==4)fail('four slots required');
 if(review!==undefined&&(!Array.isArray(review)||review.length!==4))fail('four reviewed tables required');
 const out=structuredClone(config);
 for(let i=0;i<4;i++){
  const L=levels[i].total,table=review?.[i];
  if(!Number.isSafeInteger(L)||L<1||L>999)fail('effective level');
  if(table!==undefined){
   if(!table||typeof table!=='object'||Array.isArray(table)||Object.keys(table).some(k=>!/^[1-9][0-9]{0,2}$/.test(k))||table['1']!==1||Object.values(table).some(v=>typeof v!=='number'||!Number.isFinite(v)||v<1||v>100))fail('invalid reviewed table '+i);
   const entries=Object.entries(table).sort((a,b)=>Number(a[0])-Number(b[0]));if(entries.some(([k,v],j)=>Number(k)!==j+1||(j&&v<entries[j-1][1])))fail('noncontiguous or decreasing table '+i);
  }
  if(L===1)continue;
  if(!table||!Object.hasOwn(table,String(L)))return null;
  for(const e of out.skills[i].effects){
   if(!['damage','heal','shield'].includes(e.type))continue;
   const key=Object.hasOwn(e,'value')?'value':'percent';e[key]*=table[String(L)];
   if(!Number.isFinite(e[key])||e[key]>(key==='value'?1e12:100000))fail('scaled effect out of range');
  }
 }
 return out;
}
