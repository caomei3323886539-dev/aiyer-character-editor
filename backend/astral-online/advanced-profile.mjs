// Alpha 3B.2 — explicit APB advanced attributes, no clamping or invented defaults.
import {DYNAMIC_ENGINE,validateDynamic} from './dynamic-profile.mjs';
import {GROWTH_ENGINE,growthSelection} from './growth-profile.mjs';
export const ELEMENTS=Object.freeze(['火','水','风','雷','冰','草','地','光','暗','空数']);
export const ENGINE='APB-1.0-RC1-static-v2';
const bounds={critRate:[0,100],critDamage:[100,10000],energyEfficiency:[0,10000],healingBonus:[0,10000]};
const elementBounds={elementDamage:[-100,10000],elementResistance:[-100,100],elementPen:[0,1e9],neutralResistance:[0,100]};
function exact(x,keys,p){if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).length!==keys.length||keys.some(k=>!Object.hasOwn(x,k)))throw Error('Invalid advanced '+p)}
function number(x,[lo,hi],p){if(typeof x!=='number'||!Number.isFinite(x)||x<lo||x>hi)throw Error('Invalid advanced '+p)}
export function validateAdvanced(a){
 exact(a,[...Object.keys(bounds),'elements'],'profile');
 for(const [k,v] of Object.entries(bounds))number(a[k],v,k);
 exact(a.elements,ELEMENTS,'elements');
 for(const e of ELEMENTS){exact(a.elements[e],Object.keys(elementBounds),e);for(const [k,v] of Object.entries(elementBounds))number(a.elements[e][k],v,e+'/'+k)}
 return structuredClone(a);
}
export function advancedFromSettlement(c,snapshot,settlement,element){
 if(!ELEMENTS.includes(element))throw Error('Invalid advanced innate element');
 const a=Object.fromEntries(Object.keys(bounds).map(k=>[k,snapshot.advanced[k]]));
 const model={...c,element};
 a.elements=Object.fromEntries(ELEMENTS.map(e=>[e,Object.fromEntries(Object.keys(elementBounds).map(k=>{
  const v=settlement.advanced(model,k,e);
  if(typeof v.total!=='number'||!Number.isFinite(v.total)||typeof v.base!=='number'||!Number.isFinite(v.base))throw Error('Invalid settlement '+e+'/'+k);
  return [k,v.total-(e!==element&&['elementDamage','elementResistance'].includes(k)?v.base:0)];
 }))]));
 return validateAdvanced(a);
}
export function battleInputs(b,element,{equipWeapon=false,level=1,breakthrough=0}={}){
 if(![ENGINE,DYNAMIC_ENGINE,GROWTH_ENGINE].includes(b.engine)||!ELEMENTS.includes(element))throw Error('Official advanced battle configuration required');
 if(b.engine===ENGINE&&equipWeapon)throw Error('No official weapon loadout');
 if(b.engine!==GROWTH_ENGINE&&(level!==1||breakthrough!==0))throw Error('Growth profile required');
 const d=[DYNAMIC_ENGINE,GROWTH_ENGINE].includes(b.engine)?validateDynamic(b.dynamic,ELEMENTS,l=>{exact(l,['base','advanced','regen','skills'],'weapon loadout');validateAdvanced(l.advanced)}):{talents:[],weapon:null};
 if(equipWeapon&&!d.weapon)throw Error('No official weapon loadout');
 const reference=equipWeapon?d.weapon.loadout:b,selected=b.engine===GROWTH_ENGINE?growthSelection(b,{level,breakthrough,equipWeapon}):reference,a=validateAdvanced(reference.advanced),w=equipWeapon?d.weapon:null;
 return {base:structuredClone(selected.base),config:{regen:selected.regen,skills:selected.skills.map(k=>({...structuredClone(k),enabled:true,issues:[]})),synergy:{energyEfficiency:a.energyEfficiency,healingBonus:a.healingBonus,talents:d.talents.map(({source,...t})=>t),weapon:w?{element:w.element,inherentBonus:w.inherentBonus,rules:w.rules}:{rules:[],inherentBonus:0,element:''}}},elemental:{element,defaultElement:false,critRate:a.critRate,critDamage:a.critDamage,elements:a.elements}};
}
