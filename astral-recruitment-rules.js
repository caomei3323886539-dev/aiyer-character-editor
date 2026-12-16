(function(root,factory){
 const rules=factory();
 if(typeof module==='object'&&module.exports)module.exports=rules;
 else root.AstralRecruitmentRules=rules;
})(globalThis,function(){
 'use strict';
 function groups(config,pool,draw=1){
  const delta=pool.pity.soft_start?Math.max(0,draw-pool.pity.soft_start+1)*pool.pity.increment_bp:0;
  return pool.groups.map((group,i)=>({
   weight:group.weight_bp+(i===0?delta:i===pool.groups.length-1?-delta:0),
   roles:group.character_keys.map(key=>{
    const role=config.roster.find(r=>r.key===key);
    if(!role)throw Error('卡池名单无效');
    return role;
   })
  }));
 }
 function entries(config,pool){
  return groups(config,pool).flatMap(group=>group.roles.map(role=>({...role,weight:group.weight/group.roles.length})));
 }
 // Reference settlement for server tests. The client never uses it to award items.
 function settle(config,pool,state,count,drawInt){
  if(count!==1&&count!==10)throw Error('仅支持单抽或十连');
  const roster=entries(config,pool),featured=pool.pity.qualifying_character_key;
  const qualifies=role=>featured?role.key===featured:role.rarity===pool.pity.eligible_rarity;
  const guaranteed=roster.filter(qualifies);
  if(!guaranteed.length)throw Error('保底名单为空');
  const next={misses:state.misses,total:state.total,milestoneGranted:state.milestoneGranted,owned:new Set(state.owned)};
  const draws=[];
  function roll(limit){
   const n=drawInt(limit);
   if(!Number.isInteger(n)||n<0||n>=limit)throw Error('抽取随机数超界');
   return n;
  }
  for(let i=0;i<count;i++){
   const pity=next.misses>=pool.pity.draw-1;
   let role;
   if(pity)role=guaranteed[roll(guaranteed.length)];
   else {
    let cursor=roll(10000);
    const group=groups(config,pool,next.misses+1).find(r=>(cursor-=r.weight)<0);
    role=group.roles.length===1?group.roles[0]:group.roles[roll(group.roles.length)];
   }
   const duplicate=next.owned.has(role.key);
   next.owned.add(role.key);
   next.misses=qualifies(role)?0:next.misses+1;
   next.total++;
   const rewards=duplicate?[{character:role.key,quantity:config.duplicate.by_rarity[role.rarity],reason:'duplicate'}]:[];
   const milestone=pool.milestone;
   if(milestone&&!next.milestoneGranted&&next.total===milestone.total_draws){
    rewards.push({character:milestone.character_key,quantity:milestone.quantity,reason:'milestone'});
    next.milestoneGranted=true;
   }
   draws.push({character:role.key,pity,duplicate,rewards});
  }
  return {cost:config.prices[count],state:next,draws};
 }
 return Object.freeze({groups,entries,settle});
});
