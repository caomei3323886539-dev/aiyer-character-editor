/* APB 0.7 — presentation only; consumes immutable combat events. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AstralBattleVfx=api})(globalThis,function(){
'use strict';
const keys=['火','水','风','雷','冰','草','地','光','暗','空数','neutral','heal','shield','buff','mana'];
const frames=Object.freeze(Object.fromEntries(keys.map((k,i)=>[k,Object.freeze({file:'assets/battle-vfx-v1/atlas-'+Math.floor(i/5)+'.png',cell:i%5})])));
const timings=Object.freeze({'-1':[0,140],0:[150,270],1:[240,420],2:[300,500],3:[420,680]});
const supportKeys={heal:'heal',shield:'shield',buff:'buff',manaGain:'mana'};
function plan(slot,event={},mode='normal',reduced=false){
 const attack=!!event.elemental||Number(event.damage)>0||Number(event.absorbed)>0;
 const element=frames[event.elemental?.element]&&keys.indexOf(event.elemental.element)<10?event.elemental.element:'neutral';
 const support=Array.isArray(event.support)?event.support.filter(e=>supportKeys[e.type]&&Number(e.amount)>0).slice(0,20).map(e=>({id:e.id,type:supportKeys[e.type]})):[];
 if(!support.length){if(event.heal>0)support.push({type:'heal'});if(event.shield>0)support.push({type:'shield'});if(event.buffs?.length)support.push({type:'buff'});if(event.manaGain>0&&!attack)support.push({type:'mana'})}
 const simple=reduced||mode==='simple',speed=mode==='fast'?2:1,t=timings[slot]||timings[0];
 const sound=attack?(slot===3?'battleUltimate':element==='neutral'?'battleHit':'battleElement'):support.some(x=>x.type==='heal')?'battleHeal':support.some(x=>x.type==='shield')?'battleShield':support.length?'battleBuff':'';
 return {slot,attack,element,support,sound,prepare:simple?0:Math.round(t[0]/speed),recover:simple?0:Math.round(t[1]/speed),simple,critical:event.elemental?.critical===true,weak:!!event.elemental?.element&&event.elemental.resistance<0,skill:String(event.skill||'').slice(0,100)};
}
function mount(board){
 const doc=board.ownerDocument,layer=doc.createElement('div');layer.className='apb-vfx-layer';layer.setAttribute('aria-hidden','true');board.append(layer);
 let serial=0,dead=false;const animations=new Set();
 const images=[...new Set(Object.values(frames).map(f=>f.file))].map(src=>{const im=doc.createElement('img');im.src=src;return im});
 function clear(){serial++;for(const a of animations)try{a.cancel()}catch{}animations.clear();layer.replaceChildren()}
 function point(target){if(!target||!target.isConnected)return null;const r=target.getBoundingClientRect(),b=board.getBoundingClientRect();if(!r.width||!r.height)return null;return {x:r.left+r.width/2-b.left,y:r.top+r.height/2-b.top,size:Math.max(24,Math.min(180,r.width*.9,r.height*.88))}}
 function sprite(key,from,to,ms,phase,scale=1){
  if(dead||layer.childElementCount>=18)return;
  const f=frames[key]||frames.neutral,p=point(from),q=point(to)||p;if(!p||!q)return;
  const n=doc.createElement('span');n.className='apb-vfx-sprite';n.style.backgroundImage='url("'+f.file+'")';n.style.backgroundPosition=(f.cell*25)+'% center';n.style.left=p.x+'px';n.style.top=p.y+'px';const size=Math.min(210,p.size*scale);n.style.width=size+'px';n.style.height=size+'px';layer.append(n);
  if(typeof n.animate!=='function'){n.style.opacity='.65';return}
  const dx=q.x-p.x,dy=q.y-p.y,at=(x,y,s)=>'translate(-50%,-50%) translate('+x+'px,'+y+'px) scale('+s+')';
  const k=phase==='travel'?[{transform:at(0,0,.35),opacity:.15},{transform:at(dx*.22,dy*.22,.72),opacity:.85,offset:.3},{transform:at(dx,dy,.95),opacity:.9}]:phase==='charge'?[{transform:at(0,0,.35),opacity:.1},{transform:at(0,0,.85),opacity:.8}]:[{transform:at(0,0,.48),opacity:.25},{transform:at(0,0,1),opacity:.9,offset:.23},{transform:at(0,-size*.12,1.28),opacity:0}];
  const a=n.animate(k,{duration:Math.max(1,ms),easing:phase==='travel'?'ease-in':'ease-out',fill:'forwards'});animations.add(a);a.onfinish=()=>{animations.delete(a);n.remove()};a.oncancel=()=>{animations.delete(a);n.remove()}
 }
 function safe(fn){try{return fn()}catch{return undefined}}
 function begin(p,attacker,target){clear();const id=serial;if(dead||p.simple||!p.prepare)return id;safe(()=>{if(p.skill&&p.slot!==-1){const label=doc.createElement('div');label.className='apb-vfx-name';label.textContent=p.skill;layer.append(label)}
  if(p.attack)sprite(p.element,attacker,target,p.prepare,'travel',p.slot===3?1.25:.85);else if(p.support.length)sprite(p.support[0].type,attacker,attacker,p.prepare,'charge',.95)
 });return id}
 function impact(p,id,attacker,target,findSupport){if(dead||id!==serial||p.simple)return;safe(()=>{if(p.attack)sprite(p.element,target,target,p.recover,'impact',p.critical||p.slot===3?1.45:p.weak?1.2:1);for(const e of p.support){const t=(e.id&&findSupport?.(e.id))||attacker;sprite(e.type,t,t,p.recover,'impact',.9)}})}
 function current(id){return !dead&&serial===id}
 function destroy(){dead=true;clear();layer.remove();for(const im of images)im.removeAttribute('src')}
 return Object.freeze({begin,impact,current,clear,destroy});
}
return Object.freeze({frames,plan,mount});
});
