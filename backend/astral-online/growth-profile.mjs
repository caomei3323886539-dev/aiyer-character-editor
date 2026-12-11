// Alpha 3B.4: explicit level projections from the real archive settlement.
export const GROWTH_ENGINE='APB-1.0-RC1-growth-v4';
const keys=['hp','mp','attack','defense','speed'];
const fail=p=>{throw Error('Invalid growth '+p)};
const exact=(x,k,p)=>{if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).length!==k.length||k.some(y=>!Object.hasOwn(x,y)))fail(p)};
const finite=x=>['number','string'].includes(typeof x)&&String(x).trim()!==''&&Number.isFinite(Number(x));
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function validateProgress(level,breakthrough){
 if(!Number.isInteger(level)||level<1||level>90||!Number.isInteger(breakthrough)||breakthrough<0||breakthrough>8||level>10*(breakthrough+1)||level<Math.max(1,10*breakthrough))fail('level/breakthrough gate');
 return {level,breakthrough};
}
export function minimumBreakthrough(level){if(!Number.isInteger(level)||level<1||level>90)fail('level');return Math.floor((level-1)/10)}
export function validateGrowth(b,validateRow){
 const g=b.growth;exact(g,['policy','skillLevels','levels'],'profile');
 if(g.policy!=='actual-core-3.5.4-cap-only-v1'||!Array.isArray(g.skillLevels)||g.skillLevels.length!==4||g.skillLevels.some(v=>v!==1)||!Array.isArray(g.levels)||g.levels.length!==90)fail('policy/levels');
 const initial={base:b.base,skills:b.skills,regen:b.regen},w=b.dynamic.weapon?.loadout;
 for(const [i,row] of g.levels.entries()){
  exact(row,['level','bare','weapon'],'row');
  if(row.level!==i+1||(row.weapon===null)!==!w)fail('row order/loadout');
  for(const [v,ref] of [[row.bare,initial],...(w?[[row.weapon,w]]:[])]){
   exact(v,['base','skills','regen'],'loadout');validateRow(v);
   if(i===0&&(!eq(v.base,ref.base)||!eq(v.skills,ref.skills)||v.regen!==ref.regen))fail('level one mismatch');
   if(i>0){const prior=v===row.bare?g.levels[i-1].bare:g.levels[i-1].weapon;for(const k of keys)if(v.base[k]<prior.base[k])fail('nonmonotonic '+k)}
   for(let j=0;j<4;j++){const skill=v.skills[j],original=ref.skills[j];if(!eq({...skill,cost:0},{...original,cost:0}))fail('unreviewed skill scaling')}
   if(v.regen!==ref.regen)fail('unreviewed regen scaling');
  }
 }
 return structuredClone(g);
}
export function growthSelection(b,{level=1,breakthrough=0,equipWeapon=false}={}){
 validateProgress(level,breakthrough);if(b.engine!==GROWTH_ENGINE)fail('engine');
 const row=b.growth.levels[level-1];if(row?.level!==level)fail('missing level');
 const v=equipWeapon?row.weapon:row.bare;if(!v)fail('no weapon loadout');
 return structuredClone(v);
}
export function projectGrowth(c,bare,b,engine,compile){
 const n=c.combat?.numericDesign;
 if(!n||keys.some(k=>!finite(n.stats?.[k]?.base)||Number(n.stats[k].base)<0))fail('original five base values required');
 if(finite(n.stagePercent)&&Number(n.stagePercent)!==0)fail('preview breakthrough multiplier differs from actual combat; explicit review required');
 const g=n.growth833;
 if(g?.enabled===true)for(const k of keys){if(!finite(g.coefficients?.[k])||Number(g.coefficients[k])<.5||Number(g.coefficients[k])>1.5||!['linear','early','late'].includes(g.curves?.[k]))fail('growth coefficient/curve '+k)}
 const skillLevels=Array.from({length:4},(_,i)=>{const raw=c.skills[i]?.level??1;if(!finite(raw)||Number(raw)!==1)fail('skill-level scaling not implemented');return 1});
 const levels=[];
 function project(source,L,expected){
  const a=structuredClone(source);a.combat.level=L;a.combat.numericDesign.previewStage=minimumBreakthrough(L);
  const snap=engine.snapshot(a),cfg=compile(a,snap);
  if(snap.skills.some(k=>k.total!==1)||cfg.skills.some(k=>!k.enabled)||cfg.synergy.pending.length)fail('unsupported skill or effect at '+L);
  if(!eq(snap.advanced,expected.advanced)||!eq(cfg.synergy,expected.synergy))fail('unreviewed advanced/dynamic scaling at '+L);
  return {base:Object.fromEntries(keys.map(k=>[k,Number(snap.base[k])])),regen:cfg.regen,skills:cfg.skills.map(({slot,name,cost,cooldown,minAction,effects})=>({slot,name,cost,cooldown,minAction,effects:structuredClone(effects)}))};
 }
 const reference=source=>{const s=engine.snapshot(source);return {advanced:s.advanced,synergy:compile(source,s).synergy}};
 const br=reference(bare),wr=b.dynamic.weapon?reference(c):null;
 for(let L=1;L<=90;L++)levels.push({level:L,bare:project(bare,L,br),weapon:wr?project(c,L,wr):null});
 return {policy:'actual-core-3.5.4-cap-only-v1',skillLevels,levels};
}
