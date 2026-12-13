const SlaytiaR1=(()=>{
 const id='CHR-900001',keys=['hp','mp','attack','defense','speed']
 const initial=[677,726,720,36,126],step=[68,12,30,5,2]
 function stats(level){
 if(!Number.isInteger(level)||level<1||level>90)throw RangeError('等级必须在 1 到 90 之间')
 return Object.fromEntries(keys.map((k,i)=>[k,initial[i]+step[i]*(level-1)]))}
 const skills=[
 ['空之镰·裁断',100,0,0,'恢复最大魔力的 5%'],
 ['空域魔枪',325,15,3,'五段，每段 65%'],
 ['虚空置换',180,5,2,'下次行动攻击提高 18%，不叠加'],
 ['神羽天击',1021,50,8,'消耗最大魔力的一半']
 ].map(([name,percent,costPct,cooldown,effect],i)=>({name,percent,costPct,cooldown,effect,slot:['普攻','主力','衍生','绝招'][i]}))
 const talents=[['星间回响','置换后的攻击加成由 18% 提高至 25%'],['天羽谐律','每次行动结束恢复 10 点基础魔力，受获取效率影响'],['空枢行迹','魔枪的魔力消耗降低 15%'],['裂界神辉','神羽天击伤害额外提高 20%']].map(([name,effect])=>({name,effect}))
 function matches(c){return c?.id===id&&c.revision===1&&c.name==='斯蕾缇娅'&&c.element==='空数'&&c.race==='天翼族'&&c.role==='输出'&&c.assets?.portrait?.sha256==='913421b7f6854193502189125a90e5625e82dec369e764dc8a94806e9379111a'&&skills.every((s,i)=>c.skills?.[i]?.name===s.name)}
 function start(level,unlocked=[]){
 if(!Array.isArray(unlocked)||unlocked.some(n=>!Number.isInteger(n)||n<1||n>4))throw RangeError('天赋槽无效')
 const base=stats(level);return {level,mp:base.mp,turn:1,ready:[1,1,1,1],unlocked:[...new Set(unlocked)],bonus:0}}
 function cast(s,i){
 const a=skills[i],base=stats(s.level),has=x=>s.unlocked.includes(x)
 if(!Number.isInteger(i)||!a||s.turn<s.ready[i])throw Error('技能冷却中')
 const cost=Math.round(base.mp*a.costPct*(i===1&&has(3)?85:100)/10000)
 if(s.mp<cost)throw Error('魔力不足')
 const pct=Math.round(a.percent*(100+s.bonus)*(i===3&&has(4)?120:100)/100)/100
 const hits=i===1?5:1
 const ready=s.ready.slice();ready[i]=s.turn+Math.max(1,a.cooldown)
 const regen=(i===0?Math.round(base.mp*.05):0)+(has(2)?12:0)
 return {...s,turn:s.turn+1,mp:Math.min(base.mp,s.mp-cost+regen),ready,bonus:i===2?(has(1)?25:18):0,
 last:{name:a.name,cost,pct,hits,preMitigation:Math.round(base.attack*pct/100)}}}
 return {id,initial,step,stats,skills,talents,matches,start,cast}
})()
export default SlaytiaR1;
