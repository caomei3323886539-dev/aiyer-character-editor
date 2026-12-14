;(()=>{
'use strict'
window.AstralSoulTrial=root=>{
 const p=AstralMechanisms.compile(window.AstralSoulR1),art=window.AstralSoulArt
 let game,initial,url,ended=false,selected=0,duo=true
 const stop=new AbortController()
 function add(parent,tag,label,cls,fn){
  const n=document.createElement(tag)
  if(cls)n.className=cls
  if(label)n.textContent=label
  if(fn){n.type='button';n.onclick=fn}
  parent.append(n);return n
 }
 root.replaceChildren()
 const scene=add(root,'section','','sl-scene'),left=add(scene,'aside'),right=add(scene,'article')
 const image=add(left,'img');image.alt='';image.hidden=true
 const info=add(left,'div')
 add(info,'small','CHR-900002　/　R1')
 add(info,'h2',p.name)
 add(info,'span','暗　·　'+p.role+'　·　模拟作战')
 const load=add(info,'button','下载战斗立绘 · 2.2 MB','',async()=>{
  load.disabled=true;load.textContent='下载中…'
  const timeout=setTimeout(()=>stop.abort(),25000)
  try{
   const r=await fetch(art.url,{credentials:'omit',signal:stop.signal})
   if(!r.ok)throw Error()
   const bytes=await r.arrayBuffer()
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')
   if(hash!==art.hash||ended)throw Error()
   url=URL.createObjectURL(new Blob([bytes],{type:'image/png'}))
   image.src=url;await image.decode();image.hidden=false;load.remove()
  }catch{load.textContent='立绘未载入 · 重新进入可重试'}finally{clearTimeout(timeout)}
 })
 function btn(host,t,fn,active=false){return add(host,'button',t,active?'sl-active':'',fn)}
 function setup(){
  right.replaceChildren()
  add(right,'strong','出战编队　/　菲莉娅主控')
  const row=add(right,'div','','sl-row')
  btn(row,'单人',()=>{duo=false;setup()},!duo)
  btn(row,'＋ 斯蕾缇娅',()=>{duo=true;setup()},duo)
  const l=add(row,'select');l.setAttribute('aria-label','试战等级')
  for(const lv of [1,50,90])add(l,'option','Lv. '+lv).value=lv
  add(right,'p','专属天赋　·　仅本次模拟')
  const grid=add(right,'div','','sl-grid')
  const slots=p.talents.map(t=>{
   const label=add(grid,'label');label.title=t.effect
   const input=add(label,'input');input.type='checkbox';label.append(t.name);return input
  })
  add(right,'p','队友自动普攻 · 不消耗材料，不计入讨伐进度或奖励。')
  btn(right,'开始试战 ›',()=>{
   initial={profile:p,battleId:'trial',options:AstralReplay.scenario(+l.value,slots.flatMap((x,i)=>x.checked?[i]:[]),duo?'duo':'solo')}
   game=AstralFormation.play(initial);selected=0;draw()
  },true)
 }
 function draw(){
  const s=game.view(),choices=game.choices()
  const names=[p.name,...duo?['斯蕾缇娅']:[],'敌方 A','敌方 B']
  right.replaceChildren()
  const top=add(right,'div','','sl-row')
  add(top,'strong','行动 '+s.tick+'　·　魔力 '+s.units[0].mp+'/'+s.units[0].maxMp)
  btn(top,'重新编队',setup)
  const units=add(right,'div','','sl-grid')
  for(const u of s.units){
   const card=add(units,'div','',u.id<s.split?'sl-ally':'sl-enemy')
   add(card,'b',names[u.id]+'　'+u.hp+'/'+u.maxHp)
   const bar=add(card,'progress');bar.max=u.maxHp;bar.value=u.hp
   add(card,'small',[u.mark?'印记 ×'+u.mark:'',u.shield?'护盾 '+u.shield:'',s.link?.id===u.id?'转移 '+s.link.ratio+'%':'',s.share?.id===u.id?'共享':'',...u.buffs.map(x=>(x.stat==='attack'?'攻击':'防御')+x.amount+'%')].filter(Boolean).join('　'))
  }
  if(s.outcome){
   const verified=AstralReplay.adjudicate(initial,game.request())
   add(right,'h3',({win:'胜利',lose:'失败',draw:'平局'})[verified.outcome]+'　·　本机重放通过')
   btn(right,'再战一次',()=>{game=AstralFormation.play(initial);selected=0;draw()},true);return
  }
  const skills=add(right,'div','','sl-skills')
  p.skills.forEach((skill,i)=>{
   const wait=s.cd[i]-s.round
   const suffix=wait>0?' · '+wait:i===3&&s.used?' · 已用':''
   const button=btn(skills,skill.name+suffix,()=>{selected=i;draw()},selected===i)
   button.disabled=!choices.some(c=>c.slot===i)
  })
  const targets=add(right,'div','','sl-row')
  add(targets,'small','目标')
  for(const c of choices.filter(c=>c.slot===selected)){
   btn(targets,c.target===-1?'敌方全体':names[c.target],()=>{if(!targets.isConnected)return;game.act(c);selected=0;draw()},true)
  }
  add(right,'p',p.skills[selected].effect)
 }
 setup()
 return ()=>{ended=true;stop.abort();if(url)URL.revokeObjectURL(url);scene.remove()}
}
})()
