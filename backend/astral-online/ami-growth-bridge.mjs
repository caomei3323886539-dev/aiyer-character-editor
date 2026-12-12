// AMI deterministic preview only. Trusted server must recompute from approved policies.
const EXP=Object.freeze({ '001':8000,'002':12000,'003':25000,'006':2000,'007':7500,'008':20000 });
const allowed=Object.freeze({character:['001','002','003'],weapon:['006','007','008']});
export function experience(kind,quantities){
 if(!Object.hasOwn(allowed,kind)||!quantities||typeof quantities!=='object'||Array.isArray(quantities)||Object.keys(quantities).length===0)throw Error('AMI invalid selection');
 let total=0;
 for(const [id,n] of Object.entries(quantities)){
  if(!allowed[kind].includes(id)||!Number.isSafeInteger(n)||n<=0)throw Error('AMI invalid material');
  total+=EXP[id]*n;if(!Number.isSafeInteger(total))throw Error('AMI experience overflow');
 }
 return total;
}
export function weaponCap(stage){if(!Number.isInteger(stage)||stage<0||stage>2)throw Error('AMI invalid stage');return 30+10*stage;}
export function nextWeaponAscension(level,stage){const cap=weaponCap(stage);if(stage===2||level!==cap)throw Error('AMI weapon gate');return {level,stage:stage+1,cap:weaponCap(stage+1),materialId:'005'};}
export function rankMaterial(stars){if(!Number.isInteger(stars)||stars<1||stars>6)throw Error('AMI rarity');return stars<=4?'011':stars===5?'012':'013';}
