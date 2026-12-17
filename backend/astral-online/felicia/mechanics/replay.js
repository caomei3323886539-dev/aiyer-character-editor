(function(root,build){
 if(typeof module==='object'&&module.exports)module.exports=build(require('./engine.js'))
 else root.AstralReplay=build(root.AstralMechanisms)
})(globalThis,function(M){
'use strict'
const ensure=(ok,msg)=>{if(!ok)throw Error(msg)}
function scenario(level,talents,formation="standard"){
 const n=level-1
 const npc=(hp,attack,speed)=>({hp,attack,defense:40+n,mp:100,speed})
 ensure(['standard','solo','duo','full'].includes(formation),'未知阵型')
 const allies=[{...npc(950+70*n,70+n,90),currentHp:210+12*n}]
 const slaytia={hp:677+68*n,mp:726+12*n,attack:720+30*n,defense:36+5*n,speed:126+2*n}
 if(formation==='solo')allies.length=0
 if(formation==='duo')allies[0]=slaytia
 if(formation==='full')allies.push(slaytia,npc(1200+70*n,45+n,80))
 return {level,talents,seed:93821,events:allies.length?[{tick:2,kind:'buff',stat:'attack',id:1,amount:20,turns:2},{tick:3,kind:'buff',stat:'defense',id:0,amount:-10,turns:2},{tick:4,kind:'heal',id:1,amount:60}]:[],allies,enemies:[npc(12500+420*n,55+4*n,103),npc(7800+185*n,32+n,84)]}
}
function replay(p,opt,commands,registry=M){
 ensure(Array.isArray(commands)&&commands.length<=200,'指令数量错误')
 const core=registry.get(p.mechanism)
 let state=core.create(p,opt)
 for(const cmd of commands)state=core.step(state,cmd)
 return state
}
function summary(state){
 return {tick:state.tick,outcome:state.outcome,units:state.units.map(u=>[u.id,u.hp,u.mp,u.shield,u.mark]),rest:state.rest,used:state.used}
}
// Only server-owned context may contain package, stats, unlocks and encounter.
// The caller must load it by authenticated user and battle id from its trusted store.
function adjudicate(trusted,request,registry=M){
 ensure(request&&Object.keys(request).sort().join(',')==='battleId,commands,revision','拒绝客户端结算字段')
 ensure(trusted&&trusted.battleId===request.battleId&&trusted.profile.revision===request.revision&&trusted.battleId,'战斗或版本不匹配')
 const state=replay(trusted.profile,trusted.options,request.commands,registry)
 ensure(state.outcome,'战斗未结束')
 return summary(state)
}
function inspect(input,registry=M){
 ensure(input&&['commands,level,profile,talents','commands,formation,level,profile,talents'].includes(Object.keys(input).sort().join(',')),'审查请求格式错误')
 const p=registry.compile(input.profile)
 const state=replay(p,scenario(input.level,input.talents,input.formation),input.commands,registry)
 return {mode:'simulation',rewards:false,summary:summary(state),canonical:registry.canonical(state)}
}
return Object.freeze({scenario,replay,summary,adjudicate,inspect})
})
