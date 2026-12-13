import {battleInputs} from '../advanced-profile.mjs'
import {minimumBreakthrough} from '../growth-profile.mjs'
export function project(p,level,unlocked,breakthrough=minimumBreakthrough(level)){
 if(p.characterId!=='CHR-900001'||p.revision!==1||!Array.isArray(unlocked)||unlocked.some(i=>!Number.isInteger(i)||i<1||i>4))throw Error('Unexpected projection')
 const x=battleInputs(p.battleConfig,p.element,{level,breakthrough})
 const {skills}=x.config,has=i=>unlocked.includes(i)
 skills[0].effects[1]={type:'manaGain',target:'self',value:Math.round(x.base.mp*.05)/1.2}
 if(has(1))skills[2].effects[1].percent=25
 if(has(2))x.config.regen=10
 if(has(3))skills[1].cost=Math.round(x.base.mp*1275/10000)
 if(has(4))skills[3].effects[0].percent=1225.2
 return x
}
