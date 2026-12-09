/* APB 0.8: independent cinematic presentation; never writes combat state. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AstralBattleCinematic=api})(globalThis,function(){
'use strict';
const COLORS=Object.freeze({'火':'#e98664','水':'#5ba6e1','风':'#55c8bc','雷':'#9b82de','冰':'#83d3f1','草':'#78c78b','地':'#bf9d67','光':'#e5c265','暗':'#a085cc','空数':'#899be9'});
const MANIFEST='assets/battle-cinematic-v1/config.json',BASE='assets/battle-cinematic-v1/';
const FALLBACK='assets/character/hunt/skybridge-cover.png';
const local=v=>typeof v==='string'&&/^assets\/battle-cinematic-v1\/[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}\.(?:png|webp|jpg|jpeg)$/.test(v)?v:'';
const bounded=(v,lo,hi,def)=>typeof v==='number'&&Number.isFinite(v)?Math.min(hi,Math.max(lo,v)):def;
const data=v=>typeof v==='string'&&v.length<=18000000&&/^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=\s]+$/i.test(v)?v:'';
function normalize(raw){
 const out=Object.create(null);if(raw?.schema!==1||!Array.isArray(raw.characters))return out;
 for(const c of raw.characters.slice(0,1000)){if(!c||typeof c.id!=='string'||!c.id||c.id.length>160||Object.hasOwn(out,c.id))continue;
  out[c.id]=Object.freeze({scene:local(c.scene),portrait:local(c.portrait),foreground:local(c.foreground),background:local(c.background),focusX:bounded(c.focusX,0,100,50),focusY:bounded(c.focusY,0,100,30),zoom:bounded(c.zoom,1,1.18,1.06),duration:Math.round(bounded(c.duration,900,2400,1800))});
 }
 return out
}
function plan({slot,side='ally',mode='normal',reduced=false,hidden=false,characterId='',name='',skill='',element='',portrait='',temporaryScene='',config={}}={}){
 if(slot!==3||side!=='ally'||mode==='simple'||reduced||hidden)return null;
 const c=Object.hasOwn(config,characterId)?config[characterId]:{},speed=mode==='fast'?2:1;
 return Object.freeze({name:String(name||'出战角色').slice(0,100),skill:String(skill||'绝招').slice(0,100),element:Object.hasOwn(COLORS,element)?element:'',color:COLORS[element]||'#8ebce5',scene:temporaryScene||c.scene||'',portrait:c.portrait||portrait||'',fallbackPortrait:portrait||'',foreground:c.foreground||'',background:c.background||FALLBACK,focusX:c.focusX??50,focusY:c.focusY??30,zoom:c.zoom??1.06,duration:Math.round((c.duration??1800)/speed),speed});
}
// Gate resolves exactly once. Skip advances presentation; cancel aborts the action.
function gate(schedule=setTimeout,unschedule=clearTimeout){
 let active=null;
 function finish(reason){const x=active;if(!x)return false;active=null;unschedule(x.timer);x.resolve(reason);return true}
 function start(ms){finish('cancelled');return new Promise(resolve=>{const x={resolve,timer:null};active=x;x.timer=schedule(()=>{if(active===x)finish('complete')},ms)})}
 return Object.freeze({start,skip:()=>finish('skipped'),cancel:()=>finish('cancelled'),pending:()=>!!active})
}
function mount(doc=document){
 let dead=false,screen=null,focus=null,revision=0;const g=gate();
 let config=Object.create(null);const loads=typeof fetch==='function'?fetch(MANIFEST).then(r=>{if(!r.ok)throw Error('manifest');return r.json()}).then(r=>{if(!dead)config=normalize(r)}).catch(()=>{}):Promise.resolve();
 function close(){const s=screen;screen=null;if(s)s.remove();if(focus?.isConnected&&!focus.disabled)try{focus.focus({preventScroll:true})}catch{}focus=null}
 function cancel(){revision++;g.cancel();close()}
 function skip(){if(g.skip())close()}
 function visibility(){if(doc.hidden)skip()}
 doc.addEventListener('visibilitychange',visibility);
 const motion=doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)');
 const motionChange=e=>{if(e.matches)skip()};motion?.addEventListener?.('change',motionChange);
 function node(tag,cls,parent,text){const e=doc.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;parent.append(e);return e}
 function picture(parent,cls,src,fallback=''){const e=node('img',cls,parent);e.alt='';e.draggable=false;if(!src){e.hidden=true;return e}e.onerror=()=>{if(fallback&&e.getAttribute('src')!==fallback){e.src=fallback}else e.hidden=true};e.src=src;return e}
 async function play(input){
  if(dead)return 'cancelled';cancel();const rev=revision,p=plan({...input,config,hidden:doc.hidden||input.hidden,reduced:motion?.matches||input.reduced});if(!p)return 'bypassed';
  let promise;
  try{
   focus=doc.activeElement;screen=node('section','apb-cinematic',doc.body);screen.setAttribute('role','dialog');screen.setAttribute('aria-modal','true');screen.setAttribute('aria-label',p.name+' · '+p.skill+' 绝招演出');screen.style.setProperty('--ace-color',p.color);screen.style.setProperty('--ace-duration',p.duration+'ms');screen.style.setProperty('--ace-zoom',String(p.zoom));screen.style.setProperty('--ace-focus',p.focusX+'% '+p.focusY+'%');
   const frame=node('div','ace-frame',screen);picture(frame,'ace-background',p.background,FALLBACK);
   const scene=picture(frame,'ace-scene',p.scene),portrait=picture(frame,'ace-portrait',p.portrait,p.fallbackPortrait);portrait.hidden=!!p.scene||!p.portrait;
   // Broken scene falls back to the current actor, not a different character.
   if(p.scene)scene.onerror=()=>{scene.hidden=true;portrait.hidden=!p.portrait;frame.classList.remove('has-scene')};
   frame.classList.toggle('has-scene',!!p.scene);
   if(p.foreground)picture(frame,'ace-foreground',p.foreground);
   if(p.element)picture(frame,'ace-glyph','assets/elements/'+encodeURIComponent(p.element)+'.webp');
   const band=node('div','ace-title',frame);node('small','ace-kicker',band,'ASTRAL BURST / 绝招');node('div','ace-actor',band,p.name);node('strong','ace-skill',band,p.skill);if(p.element)node('span','ace-element',band,p.element+'元素');
   const progress=node('div','ace-progress',frame);node('span','',progress);
   const b=node('button','ace-skip',frame,'跳过演出');b.type='button';b.onclick=skip;screen.addEventListener('keydown',e=>{if(e.key==='Escape'||e.key==='Tab'){e.preventDefault();e.stopPropagation();if(e.key==='Escape')skip();else b.focus()}});
   promise=g.start(p.duration);try{b.focus({preventScroll:true})}catch{}
   const result=await promise;if(revision!==rev)return 'cancelled';return result
  }catch(e){g.cancel();return 'bypassed'}
  finally{if(revision===rev)close()}
 }
 function destroy(){dead=true;cancel();doc.removeEventListener('visibilitychange',visibility);motion?.removeEventListener?.('change',motionChange)}
 return Object.freeze({play,skip,cancel,destroy,ready:loads});
}
return Object.freeze({MANIFEST,BASE,normalize,plan,gate,mount});
});
