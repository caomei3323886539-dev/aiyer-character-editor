
;(function(module,require){

globalThis.AstralMechanismTemplates=[
  {
    "schema": "soul-link-v1",
    "passive": {
      "schema": "soul-link-v1",
      "mark": {
        "name": "灵魂印记",
        "durationTurns": 3,
        "refresh": true,
        "maxStacks": 3,
        "damageBonusPctPerStack": 4,
        "sourceOnly": true,
        "resonanceAt": 3
      },
      "resonance": "灵魂共振",
      "links": {
        "rangeM": 50,
        "breakOnDeath": true,
        "transferCanRetrigger": false,
        "sharedStatusCanRetrigger": false
      },
      "talentUnlock": "心魂石",
      "initialUnlocked": [],
      "skillLevels": [
        1,
        1,
        1,
        1
      ],
      "equipmentIncluded": false
    },
    "skills": [
      {
        "slot": "普通攻击",
        "percent": 108,
        "costPct": 0,
        "cooldown": 0,
        "mode": "damage",
        "gain": 6,
        "buff": 0,
        "rules": {
          "target": "enemy",
          "hits": 3,
          "hitPct": 36,
          "resonanceBeforeAttackBonusPct": 40,
          "markAfterAttack": 1,
          "restoreMaxMpPct": 6
        }
      },
      {
        "slot": "主力技能",
        "percent": 286,
        "costPct": 5,
        "cooldown": 3,
        "mode": "damage",
        "gain": 0,
        "buff": 0,
        "rules": {
          "target": "enemy",
          "requireMarks": 1,
          "durationTurns": 2,
          "transferPctByStack": [
            0,
            30,
            40,
            50
          ],
          "capPct": 50,
          "phase": "afterMitigation",
          "recursive": false
        }
      },
      {
        "slot": "衍生技能",
        "percent": 0,
        "costPct": 10,
        "cooldown": 3,
        "mode": "soulShare",
        "gain": 0,
        "buff": 0,
        "rules": {
          "target": "otherLivingAlly",
          "durationTurns": 2,
          "equalize": "sumCurrentHp/sumMaxHp",
          "conserveTotalHp": true,
          "positiveCopyPct": 50,
          "negativeSplitPct": 50,
          "healingReceivedPct": 15,
          "recursive": false,
          "exclude": [
            "stun",
            "freeze",
            "death",
            "revive",
            "invincible",
            "special"
          ]
        }
      },
      {
        "slot": "绝招",
        "percent": 864,
        "costPct": 100,
        "cooldown": 0,
        "mode": "damage",
        "gain": 0,
        "buff": 0,
        "rules": {
          "target": "allEnemies",
          "includeIntangible": true,
          "visual": "灵魂雷电",
          "element": "暗",
          "diameterM": 50,
          "usesPerBattle": 1,
          "minMpPct": 80,
          "costBasis": "allCurrentMp",
          "scale": "currentMpBeforeCast/maxMp",
          "perMarkPct": 48,
          "consumeMarksAfterHit": true,
          "breakAllLinks": true,
          "skipTurns": 1,
          "recoverMaxMpPct": 20
        }
      }
    ],
    "talents": [
      {
        "basicHitPct": 42,
        "marksPerBasic": 2,
        "damageBonusPctPerStack": 6
      },
      {
        "onTransferShieldMaxMpPct": 25,
        "shieldTurns": 2,
        "transferTurns": 3,
        "onLinkedEnemyDeathRestorePct": 10
      },
      {
        "positiveCopyPct": 70,
        "damageReductionPct": 12,
        "onEndHealMaxHpPct": 10
      },
      {
        "ultimatePct": 960,
        "perMarkPct": 60,
        "resonanceCritPoints": 15,
        "recoverMaxMpPct": 35
      }
    ]
  }
];
(function(root,factory){
 const node=typeof module==='object'&&module.exports
 const api=factory(node?require('../vendor/astral-portrait-elements.js'):root.AstralPortraitElements,node?require('./templates.json'):root.AstralMechanismTemplates)
 if(node)module.exports=api;else root.AstralMechanisms=api
})(globalThis,function(X,templates){
'use strict'
const check=(b,m)=>{if(!b)throw Error(m)},nat=(x,min=0,max=1e8)=>Number.isSafeInteger(x)&&x>=min&&x<=max
const copy=x=>JSON.parse(JSON.stringify(x))
const key=x=>Array.isArray(x)?'['+x.map(key).join(',')+']':x&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+key(x[k])).join(',')+'}':JSON.stringify(x)
const stats=['hp','mp','attack','defense','speed']
const pct=(n,p)=>Math.round(n*p/100)
const exact=(o,ks)=>o&&typeof o==='object'&&!Array.isArray(o)&&key(Object.keys(o).sort())===key([...ks].sort())
const text=(s,n=100)=>typeof s==='string'&&s.trim()&&s.length<=n&&!/[<>\x00-\x1f]/.test(s)
const protocol='APB-extension/1'
function advanced(a){
 check(exact(a,['critRate','critDamage','healingBonus','energyEfficiency','elements']),'进阶字段异常')
 for(const [k,min,max] of [['critRate',0,100],['critDamage',100,10000],['healingBonus',0,10000],['energyEfficiency',0,10000]])check(Number.isFinite(a[k])&&a[k]>=min&&a[k]<=max,'进阶数值异常')
 check(exact(a.elements,X.ELEMENTS),'元素表错误')
 for(const row of Object.values(a.elements)){
 check(exact(row,['elementDamage','elementPen','elementResistance','neutralResistance']),'元素属性错误')
 for(const [k,min,max] of [['elementDamage',-100,10000],['elementPen',0,1e9],['elementResistance',-100,100],['neutralResistance',0,100]])check(Number.isFinite(row[k])&&row[k]>=min&&row[k]<=max,'元素数值异常')
 }
}
function register(defs){
 const map=new Map()
 for(const def of defs){
 check(/^[a-z][a-z0-9-]+-v[1-9][0-9]*$/.test(def.id)&&!map.has(def.id)&&['validate','create','step','available'].every(k=>typeof def[k]==='function'),'机制未注册或标识重复')
 map.set(def.id,Object.freeze({...def}))
 }
 const get=id=>{check(map.has(id),'不支持的专属机制，禁止降级');return map.get(id)}
 return Object.freeze({ids:[...map.keys()],get,compile(a){
 const id=a.mechanismId||a.soulRules?.schema,def=get(id)
 check(/^CHR-[0-9]{6}$/.test(a.id)&&nat(a.rev,1)&&text(a.name)&&text(a.desc,1000)&&text(a.race)&&X.ELEMENTS.includes(a.element)&&['辅助','输出','治疗','坦克','召唤'].includes(a.role),'角色信息不完整')
 check([a.base,a.inc].every(v=>exact(v,stats)&&stats.every(k=>nat(v[k],v===a.inc||k==='defense'?0:1,1000000)))&&a.inc.speed===2,'成长参数错误')
 check(a.skills.length===4&&a.talents.length===4&&[...a.skills,...a.talents].every(x=>text(x.name)&&text(x.effect,1000)),'须填写四项技能与四项天赋')
 advanced(a.adv);def.validate(a)
 return copy({protocol,mechanism:id,id:a.id,revision:a.rev,name:a.name,element:a.element,role:a.role,base:a.base,inc:a.inc,adv:a.adv,skills:a.skills,talents:a.talents,rules:a.soulRules||a.mechanismRules,exploration:a.exploration})
 }})
}
function validate(a){
 const t=templates.find(x=>x.schema==='soul-link-v1')
 check(key(a.soulRules)===key(t.passive)&&a.element==='暗','印记、链接或元素规则与模板不符')
 check(key(a.skills.map(({name,effect,...x})=>x))===key(t.skills),'技能参数偏离当前受审模板')
 check(a.talents.every((x,i)=>x.source==='talent-'+i&&x.unlocked===false&&key(x.rules)===key(t.talents[i])),'天赋规则不符或预置解锁')
 check(a.exploration?.costSoulPct===5&&a.exploration.cooldown===2&&a.exploration.diameterM===25&&a.exploration.boardNodes===3,'探索参数不符')
}
function unit(x,i){
 check(stats.every(k=>nat(x[k],['hp','attack','speed'].includes(k)?1:0,1e9)),'单位属性异常')
 const hp=x.currentHp??x.hp,mp=x.currentMp??x.mp
 check(nat(hp,1,x.hp)&&nat(mp,0,x.mp),'战斗初态错误')
 return {id:i,hp,mp,maxHp:x.hp,maxMp:x.mp,attack:x.attack,defense:x.defense,speed:x.speed,next:Math.max(1,Math.round(1e7/x.speed)),shield:0,buffs:[],elemental:X.normalize(x.adv),mark:0,until:0}
}
function create(p,opt){
 check(p.protocol===protocol&&p.mechanism==='soul-link-v1','战斗版本不匹配')
 validate({...p,soulRules:p.rules})
 const {level,talents,seed,enemies,allies=[]}=opt
 check(nat(level,1,90)&&nat(seed,1,4294967295)&&Array.isArray(talents)&&new Set(talents).size===talents.length&&talents.every(x=>nat(x,0,3)),'等级、天赋或种子异常')
 check(enemies.length&&enemies.length<=8&&allies.length<=3,'阵容异常')
 const raw=Object.fromEntries(stats.map(k=>[k,p.base[k]+(level-1)*p.inc[k]]))
 const hero=unit({...raw,adv:{...p.adv,element:p.element}},0)
 return {events:copy(opt.events||[]),mechanism:p.mechanism,units:[hero,...allies.map((a,i)=>unit(a,i+1)),...enemies.map((e,i)=>unit(e,i+1+allies.length))],split:1+allies.length,round:0,tick:0,seed,cd:[0,0,0,0],used:false,rest:false,link:null,share:null,shieldEnd:0,t:talents.map(i=>p.talents[i].rules),log:[],outcome:null}
}
const talent=(s,k)=>s.t.find(t=>Object.hasOwn(t,k))?.[k]
const actor=s=>s.units.filter(u=>u.hp>0).sort((a,b)=>a.next-b.next||a.id-b.id)[0]
const mana=(u,p)=>u.mp=Math.min(u.maxMp,u.mp+pct(u.maxMp,p))
const heal=(u,p)=>{if(u.hp)u.hp=Math.min(u.maxHp,u.hp+pct(u.maxHp,p))}
function endShare(s){
 if(!s.share)return
 const amount=talent(s,'onEndHealMaxHpPct')||0
 for(const i of [0,s.share.id])heal(s.units[i],amount)
 s.share=null
}
function status(s,id,stat,amount,turns){
 check(['attack','defense'].includes(stat)&&Number.isFinite(amount)&&Math.abs(amount)<=100&&nat(turns,1,20)&&s.units[id]?.hp,'不可共享的状态')
 const partner=s.share&&(id===0?s.share.id:id===s.share.id?0:null)
 const push=(i,v)=>s.units[i].buffs.push({stat,amount:v,until:s.round+turns})
 if(partner==null)return push(id,amount)
 push(id,amount<0?amount/2:amount)
 push(partner,amount<0?amount/2:amount*(talent(s,'positiveCopyPct')||50)/100)
}
function effective(u,k){return Math.max(0,u[k]*(1+u.buffs.filter(x=>x.stat===k).reduce((n,x)=>n+x.amount,0)/100))}
function hit(s,a,b,mul,crit=0){
 if(!b.hp)return
 const rate=a.id===0?1+b.mark*(talent(s,'damageBonusPctPerStack')||4)/100:1
 const res=X.settle(effective(a,'attack')*mul/100*rate,effective(b,'defense'),{...a.elemental,critRate:(a.elemental?.critRate||0)+crit},b.elemental,a.id===0?'暗':'innate',s.seed)
 s.seed=res.seed
 let n=res.hit
 if(s.share&&(b.id===0||b.id===s.share.id))n-=pct(n,talent(s,'damageReductionPct')||0)
 let shield=Math.min(n,b.shield);b.shield-=shield;n-=shield
 let redirected=0
 if(b.id===0&&s.link){
 const dest=s.units[s.link.id]
 redirected=Math.min(dest.hp,pct(n,s.link.ratio));dest.hp-=redirected;n-=redirected
 }
 const loss=Math.min(b.hp,n);b.hp-=loss
 s.log.push({event:'hit',from:a.id,to:b.id,loss,shield,redirected,crit:res.critical})
 if(s.link&&!s.units[s.link.id].hp){s.link=null;mana(s.units[0],talent(s,'onLinkedEnemyDeathRestorePct')||0)}
 if(s.share&&(!s.units[s.share.id].hp||!s.units[0].hp))endShare(s)
}
function available(s){
 if(s.outcome)return []
 const u=actor(s),h=s.units[0]
 if(u.id!==0||s.rest)return [{slot:-1,target:u.id}]
 const choices=[]
 for(const b of s.units)if(b.id>=s.split&&b.hp){
 choices.push({slot:0,target:b.id})
 if(b.mark&&s.round>=s.cd[1]&&h.mp>=pct(h.maxMp,5))choices.push({slot:1,target:b.id})
 }else if(b.id&&b.hp&&s.round>=s.cd[2]&&h.mp>=pct(h.maxMp,10))choices.push({slot:2,target:b.id})
 if(!s.used&&h.mp*5>=h.maxMp*4)choices.push({slot:3,target:-1})
 return choices
}
function step(prev,cmd){
 check(exact(cmd,['slot','target'])&&available(prev).some(x=>x.slot===cmd.slot&&x.target===cmd.target),'非法行动、目标、冷却或魔力')
 const s={...copy({...prev,log:[]}),log:prev.log.slice()},u=actor(s),h=s.units[0],b=s.units[cmd.target],i=cmd.slot
 s.tick++;u.next+=Math.max(1,Math.round(1e7/u.speed))
 s.log.push({event:'turn',actor:u.id,...cmd})
 if(u.id!==0){
 const target=u.id>=s.split?h:s.units.find(x=>x.id>=s.split&&x.hp)
 hit(s,u,target,100)
 }else{
 s.round++
 if(i===-1){s.rest=false;mana(h,talent(s,'recoverMaxMpPct')||20)}
 if(i===0){
 const extra=b.mark===3
 for(let j=0;j<3;j++)hit(s,h,b,talent(s,'basicHitPct')||36)
 if(extra)hit(s,h,b,40)
 if(b.hp){b.mark=Math.min(3,b.mark+(talent(s,'marksPerBasic')||1));b.until=s.round+3}
 mana(h,6)
 }
 if(i===1){
 h.mp-=pct(h.maxMp,5);s.cd[1]=s.round+3
 hit(s,h,b,286)
 if(b.hp){
 s.link={id:b.id,ratio:20+10*b.mark,end:s.round+(talent(s,'transferTurns')||2)}
 if(talent(s,'shieldTurns')){h.shield=pct(h.maxMp,25);s.shieldEnd=s.round+2}
 }}
 if(i===2){
 h.mp-=pct(h.maxMp,10);s.cd[2]=s.round+3
 const total=h.hp+b.hp
 h.hp=Math.max(1,Math.min(total-1,Math.round(total*h.maxHp/(h.maxHp+b.maxHp))));b.hp=total-h.hp
 s.share={id:b.id,end:s.round+2}
 }
 if(i===3){
 const ratio=h.mp/h.maxMp;h.mp=0;s.used=true;s.rest=true;s.link=null;endShare(s)
 for(const v of s.units.slice(s.split))if(v.hp){
 hit(s,h,v,ratio*((talent(s,'ultimatePct')||864)+v.mark*(talent(s,'perMarkPct')||48)),v.mark===3?talent(s,'resonanceCritPoints')||0:0)
 v.mark=0;v.until=0
 }}
 if(s.link?.end<=s.round)s.link=null
 if(s.share?.end<=s.round)endShare(s)
 if(s.shieldEnd<=s.round)h.shield=0
 for(const v of s.units){if(v.until<=s.round)v.mark=0;v.buffs=v.buffs.filter(x=>x.until>s.round)}
 }
 for(const event of s.events.filter(x=>x.tick===s.tick)){
 if(!s.units[event.id]?.hp)continue
 if(event.kind==='heal')soul.receiveHeal(s,event.id,event.amount)
 else if(event.kind==='buff')status(s,event.id,event.stat,event.amount,event.turns)
 else throw Error('未知事件')
 s.log.push({event:event.kind,to:event.id,amount:event.amount})
 }
 s.outcome=!h.hp?'lose':!s.units.slice(s.split).some(v=>v.hp)?'win':s.tick>=200?'draw':null
 return s
}
const soul={id:'soul-link-v1',validate,create,available,step,status,receiveHeal(s,id,n){
 const u=s.units[id];check(u?.hp&&nat(n),'治疗参数错误')
 const amount=s.share&&(id===0||id===s.share.id)?pct(n,115):n
 u.hp=Math.min(u.maxHp,u.hp+amount)
}}
return Object.freeze({...register([soul]),register,protocol,canonical:key})
})
;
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
;
(function(root){
 const base=root.AstralPortraitCombat,M=root.AstralMechanisms
 if(!base||!M)throw Error('请先加载 APB 和机制注册表')
 const special=s=>s?.mechanism?M.get(s.mechanism):null
 root.AstralPortraitCombat=Object.freeze({...base,
 create(a,b,c,options={}){
 if(!c?.mechanism&&!c?.protocol)return base.create(a,b,c,options)
 return M.get(c.mechanism).create(c,options)
 },
 step(s,input){const mod=special(s);return mod?mod.step(s,input):base.step(s,input)},
 available(s,input){const mod=special(s);return mod?mod.available(s).some(x=>x.slot===input?.slot&&x.target===input?.target):base.available(s,input)},
 actor(s){const mod=special(s);if(!mod)return base.actor(s);return s.outcome?null:s.units.filter(u=>u.hp).sort((a,b)=>a.next-b.next||a.id-b.id)[0].id},
 mechanismChoices(s){return M.get(s.mechanism).available(s)}
 })
})(globalThis)
;(function(root){
 const M=root.AstralMechanisms
 function roster(ids){
 if(!Array.isArray(ids)||!ids.length||ids.length>4||new Set(ids).size!==ids.length||ids.some(x=>typeof x!=='string'||!/^CHR-\d{6}$/.test(x)))throw Error('编队须为 1～4 个不同的官方角色')
 return ids.slice()
 }
 function play({battleId,profile,options}){
 const mod=M.get(profile.mechanism),commands=[]
 let state=mod.create(profile,options)
 function advance(c){
 const next=mod.step(state,c)
 commands.push({...c});state=next
 }
 function auto(){
 while(!state.outcome){
 const c=mod.available(state)[0]
 if(c?.slot!==-1)break
 advance(c)
 }
 }
 auto()
 return {view:()=>JSON.parse(JSON.stringify(state)),choices:()=>mod.available(state),
 act(c){if(c.slot===-1)throw Error('系统回合不可手动指定');advance(c);auto()},
 request:()=>({battleId,revision:profile.revision,commands:commands.map(c=>({...c}))})}
 }
 function mount(el,snapshot,names,onFinish){
 const game=play(snapshot)
 function render(){
 const s=game.view(),nodes=[]
 function add(tag,label,fn){
 const n=el.ownerDocument.createElement(tag);n.textContent=label
 if(fn){n.type='button';n.onclick=fn}
 nodes.push(n)
 }
 add('strong',s.outcome||'第 '+(s.round+1)+' 次行动')
 for(const u of s.units)add('p',(names[u.id]||'#'+u.id)+'　HP '+u.hp+'/'+u.maxHp+'　MP '+u.mp+'　盾 '+u.shield+'　印记 '+u.mark+(s.link?.id===u.id?'　转移 '+s.link.ratio+'%':'')+(s.share?.id===u.id?'　共享':''))
 for(const c of game.choices())add('button',snapshot.profile.skills[c.slot].name+' · '+(c.target<0?'全体':names[c.target]),()=>{game.act(c);render()})
 el.replaceChildren(...nodes)
 if(s.outcome)onFinish(game.request())
 }
 render();return game
 }
 function choose(el,list,start,finish){
 const doc=el.ownerDocument,buttons=[],selected=[],note=doc.createElement('p')
 let pending=false
 for(const item of list){
 roster([item.id])
 const button=doc.createElement('button')
 button.type='button'
 buttons.push(button)
 button.onclick=()=>{
 if(pending)return
 const i=selected.indexOf(item.id)
 if(i>=0)selected.splice(i,1)
 else if(selected.length<4&&(selected.length?item.support:item.leader))selected.push(item.id)
 if(i===0)selected.length=0
 update()
 }
 }
 const go=doc.createElement('button')
 go.type='button';go.textContent='开始战斗'
 function update(){
 note.textContent=selected.length?'已选 '+selected.length+' / 4 · 取消主控会清空编队':'先选主控角色，再选最多三名普攻队友'
 buttons.forEach((b,i)=>{
 const a=list[i],pos=selected.indexOf(a.id)
 b.disabled=pending||(pos<0&&(selected.length===4||!(selected.length?a.support:a.leader)))
 b.textContent=(pos===0?'主控 · ':pos>0?'队友 '+pos+' · ':'')+a.name
 })
 go.disabled=pending||!selected.length
 }
 go.onclick=async()=>{
 if(pending||!selected.length)return
 pending=true;update()
 try{
 const ids=roster(selected),snap=await start(ids)
 if(snap.profile.id!==ids[0]||snap.options.allies.length!==ids.length-1)throw Error('编队不匹配')
 mount(el,snap,ids.map(id=>list.find(x=>x.id===id).name).concat(snap.options.enemies.map((_,i)=>'敌方 '+(i+1))),finish)
 }catch(e){pending=false;update();note.textContent=e.message}
 }
 el.replaceChildren(note,...buttons,go);update()
 }
 root.AstralFormation=Object.freeze({roster,play,mount,choose})
})(globalThis)

})(undefined,undefined);
