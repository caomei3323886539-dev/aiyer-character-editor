import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import test from 'node:test';
import vm from 'node:vm';

const fx=createRequire(import.meta.url)('../android-u-entrance.js');
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('U crest stays fully visible and upright for exactly 1000 ms before cards',()=>{
 const {HOLD_START,HOLD_END,frameAt,REVEAL_START,REVEAL_END,CARD_START}=fx;
 assert.equal(HOLD_END-HOLD_START,1000);
 const full=frameAt(HOLD_START);
 assert.equal(full.held,true);assert.equal(full.crest,1);assert.equal(full.crestX,1);assert.equal(full.crestY,1);
 for(let t=HOLD_START;t<=HOLD_END;t+=5)assert.deepEqual(frameAt(t),full);
 assert.equal(frameAt(HOLD_START-1).held,false);assert.equal(frameAt(HOLD_END+1).held,false);
 assert.ok(frameAt(HOLD_END+50).crestY<1);
 assert.equal(frameAt(REVEAL_START-1).swap,false);assert.equal(frameAt(REVEAL_START).swap,true);
 assert.ok(REVEAL_START<=CARD_START&&CARD_START<REVEAL_END);
 assert.equal(frameAt(REVEAL_END).stageAlpha,0);
});

test('seven real cards enter from above, overlap in order and settle without overshoot',()=>{
 const {cardAt,CARD_COUNT,CARD_START,CARD_STAGGER,CARD_DURATION,END}=fx;
 assert.equal(CARD_COUNT,7);assert.ok(CARD_STAGGER<CARD_DURATION);
 for(let i=0;i<CARD_COUNT;i++){
  const start=CARD_START+CARD_STAGGER*i;
  assert.equal(cardAt(start, i,700).opacity,0);
  const samples=[0,10,40,100,CARD_DURATION].map(d=>cardAt(start+d,i,700));
  for(let j=1;j<samples.length;j++){
   assert.ok(samples[j].y>=samples[j-1].y&&samples[j].y<=0);
   assert.ok(samples[j].opacity>=samples[j-1].opacity&&samples[j].opacity<=1);
  }
  assert.ok(samples[0].y<-50);
  assert.equal(samples.at(-1).y===0,true);
  assert.equal(cardAt(END,i,700).opacity,1);
  if(i<CARD_COUNT-1){
   assert.ok(cardAt(start+CARD_STAGGER+10,i,700).y<0);
   assert.ok(cardAt(start+CARD_STAGGER+10,i+1,700).opacity>0);
  }
 }
});

function harness(){
 const rAF=new Map(),timeouts=new Map(),events=new Map(),winEvents=new Map(),mediaEvents=new Map();
 let id=0,mounted=null,draws=0,swaps=0;
 const ctx=new Proxy({clearRect(){draws++},createLinearGradient(){return {addColorStop(){}}}},
  {get:(target,name)=>target[name]??(()=>{})});
 const style=()=>{const props=new Map();return {
  setProperty:(k,v,p='')=>props.set(k,[v,p]),removeProperty:k=>props.delete(k),
  getPropertyValue:k=>props.get(k)?.[0]??'',getPropertyPriority:k=>props.get(k)?.[1]??''
 }};
 const button=()=>({style:style()});
 const buttons=Array.from({length:fx.CARD_COUNT},button),attrs=new Set();
 buttons[0].style.setProperty('opacity','0.9','important');buttons[0].style.setProperty('transform','scale(.97)');
 const menu={
  querySelectorAll:()=>buttons,setAttribute:n=>attrs.add(n),hasAttribute:n=>attrs.has(n),removeAttribute:n=>attrs.delete(n)
 };
 const stage={setAttribute(){},style:{},getContext:()=>ctx,remove(){mounted=null}};
 const toggles={matches:false,addEventListener:(n,cb)=>mediaEvents.set(n,cb),removeEventListener:n=>mediaEvents.delete(n)};
 const doc={
  hidden:false,createElement:()=>stage,getElementById:(n)=>n==='terminalCards'?menu:null,
  body:{append(el){mounted=el}},addEventListener:(n,cb)=>events.set(n,cb),removeEventListener:n=>events.delete(n)
 };
 const win={innerWidth:1024,innerHeight:550,devicePixelRatio:2,
  addEventListener:(n,cb)=>winEvents.set(n,cb),removeEventListener:n=>winEvents.delete(n)
 };
 const sandbox={document:doc,window:win,matchMedia:()=>toggles,
  requestAnimationFrame:cb=>{rAF.set(++id,cb);return id},cancelAnimationFrame:n=>rAF.delete(n),
  setTimeout:cb=>{timeouts.set(++id,cb);return id},clearTimeout:n=>timeouts.delete(n)
 };
 vm.runInNewContext(read('android-u-entrance.js'),sandbox);
 return {api:win.AstralUEntrance,menu,buttons,doc,toggles,stage,
  draws:()=>draws,swaps:()=>swaps,swap:()=>{swaps++},mounted:()=>mounted,
  rafTime(t){const tasks=[...rAF.values()];rAF.clear();tasks.forEach(cb=>cb(t))},
  trigger(name){(events.get(name)??mediaEvents.get(name)??winEvents.get(name))?.()},
  watchdog(){[...timeouts.values()].forEach(cb=>cb())},
  assertClean(){assert.equal(mounted,null);assert.equal(rAF.size,0);assert.equal(timeouts.size,0);assert.equal(events.size+winEvents.size+mediaEvents.size,0)}
 };
}

test('U transition plays in place, leaves crest static during hold, then restores interactive card styles',async()=>{
 const h=harness(),done=h.api.play(h.swap);
 assert.equal(h.api.play(h.swap),null);assert.equal(h.mounted(),h.stage);
 h.rafTime(100);h.rafTime(100+fx.HOLD_START);
 const before=h.draws();h.rafTime(100+fx.HOLD_START+500);h.rafTime(100+fx.HOLD_END);
 assert.equal(h.draws(),before);assert.equal(h.swaps(),0);
 for(let t=fx.REVEAL_START;t<fx.CARD_START+25;t+=10)h.rafTime(100+t);
 h.rafTime(100+fx.CARD_START+25);
 assert.equal(h.swaps(),1);assert.equal(h.menu.hasAttribute('inert'),true);
 assert.ok(Number(h.buttons[0].style.getPropertyValue('opacity'))>0);
 assert.equal(h.buttons[1].style.getPropertyValue('opacity'),'0');
 assert.equal(h.buttons[0].style.getPropertyValue('transform'),'scale(.97)');
 for(let t=fx.CARD_START+35;t<fx.END;t+=10)h.rafTime(100+t);
 h.rafTime(100+fx.END);
 await done;h.assertClean();
 assert.equal(h.menu.hasAttribute('inert'),false);
 assert.equal(h.buttons[0].style.getPropertyValue('opacity'),'0.9');
 assert.equal(h.buttons[0].style.getPropertyPriority('opacity'),'important');
 assert.equal(h.buttons[0].style.getPropertyValue('translate'),'');
 assert.equal(h.swaps(),1);
});

test('a long decode stall cannot start several cards on the same frame',async()=>{
 const h=harness(),done=h.api.play(h.swap);
 h.rafTime(0);
 h.rafTime(fx.REVEAL_START+90);
 assert.equal(h.buttons.filter(b=>Number(b.style.getPropertyValue('opacity'))>0).length,0);
 h.rafTime(fx.REVEAL_START+300);
 assert.equal(h.buttons.filter(b=>Number(b.style.getPropertyValue('opacity'))>0).length,0);
 h.rafTime(fx.REVEAL_START+500);
 assert.equal(h.buttons.filter(b=>Number(b.style.getPropertyValue('opacity'))>0).length,1);
 h.rafTime(fx.REVEAL_START+600);
 assert.equal(h.buttons.filter(b=>Number(b.style.getPropertyValue('opacity'))>0).length,2);
 h.api.finish();await done;h.assertClean();
});

test('entry abort, background, reduced motion and watchdog cannot strand menu or global swap',async()=>{
 for(const interrupt of ['back','hidden','reduce','pagehide','watchdog']){
  const h=harness(),done=h.api.play(h.swap);
  h.rafTime(0);
  switch(interrupt){
   case 'back':assert.equal(h.api.finish(),true);assert.equal(h.api.finish(),false);break;
   case 'hidden':h.doc.hidden=true;h.trigger('visibilitychange');break;
   case 'reduce':h.toggles.matches=true;h.trigger('change');break;
   case 'pagehide':h.trigger('pagehide');break;
   case 'watchdog':h.watchdog();break;
  }
  await done;h.assertClean();assert.equal(h.swaps(),1);assert.equal(h.menu.hasAttribute('inert'),false);
 }
 const h=harness();h.toggles.matches=true;
 assert.equal(h.api.play(h.swap),null);h.assertClean();assert.equal(h.swaps(),0);
});

test('only U entry takes the new route; bottom navigation and lobby return use black loading',()=>{
 const code=read('android-transition.js');
 assert.match(code,/if\(mode==='hexa'\)\{\s*if\(section==='U终端'\)\{const entrance=window\.AstralUEntrance\?\.play\(change\)/);
 assert.match(code,/mode==='loading'\).*AstralLoading\?\.play\(change,ready\)/);
 assert.match(code,/AstralUEntrance\?\.finish\(\).*AstralHexaV6\?\.finish/);
});
