import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
const read=file=>fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
class Node {
  constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.events={};this.classes=new Set();this.classList={toggle:(c,on)=>on?this.classes.add(c):this.classes.delete(c),remove:(...xs)=>xs.forEach(x=>this.classes.delete(x))};}
  scrollBy({left}){this.scrollLeft+=left;}
  append(...nodes){nodes.forEach(n=>{n.parent=this;this.children.push(n);});}
  replaceChildren(...nodes){this.children=[];this.append(...nodes);}
  setAttribute(k,v){this.attrs[k]=v;}
  focus(){this.focused=true;}
  addEventListener(k,fn){this.events[k]=fn;}
  remove(){this.parent.children=this.parent.children.filter(n=>n!==this);}
  showModal(){this.open=true;}
  close(){this.open=false;}
}
const walk=n=>[n,...n.children.flatMap(walk)];
const stageButton=root=>walk(root).find(n=>n.attrs['aria-label']==='进入 星桥演练');
const action=(root,text)=>walk(root).find(n=>n.tag==='button'&&(n.textContent===text||n.attrs['aria-label']===text||n.children.some(c=>c.className==='aht-demo-label'&&c.textContent===text)));
function harness(){
  const calls=[], entries=[{workspace:'讨伐'}], history={get state(){return entries.at(-1)},pushState(s){entries.push(s);calls.push('push');},replaceState(s){entries[entries.length-1]=s;calls.push('replace');},back(){calls.push('back');}};
  let queued=null;
  const storage=new Map();const window={localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},AstralHuntLoading:{mount(root,opt){queued=opt;return ()=>{queued=null;};}},AstralPortraitBattle:{mount(root,opt){calls.push(opt);},unmount(){calls.push('unmount');}}};
  const env={window,history,location:{pathname:'/android-landscape.html',search:''},document:{createElement:t=>new Node(t)}};
  for(const file of ['astral-hunt-progress.js','android-hunt-team.js','android-hunt-stages.js'])vm.runInNewContext(read(file),env);
  const root=new Node('div'),work=new Node('section'),heading=new Node('h1'),backButton=new Node('button');
  const api=window.AstralHuntStages, options={work,heading,backButton,returnsToTerminal:()=>true,read:()=>[{name:'火一',element:'火'},{name:'冰一',element:'冰'},{name:'火二',characterType:'companion',companionProfile472:{element:'火元素'}},{name:'风一',element:'风'},{name:'雷一',element:'雷'}]};
  return {api,root,work,heading,backButton,calls,history,entries,options,window,get loading(){return queued;},finishLoading(){queued?.complete();}};
}
test('stage 01-01 opens intel, no battle starts, and locked stages are disabled',()=>{
  const h=harness();h.api.mount(h.root,h.options);
  assert.deepEqual(h.calls,[]);assert.equal(h.heading.textContent,'讨伐 · 关卡选择');
  const b=walk(h.root).filter(n=>n.tag==='button');
  assert.deepEqual(b.map(x=>x.disabled===true),[true,false,true,true]);
  stageButton(h.root).onclick();stageButton(h.root).onclick();
  assert.deepEqual(h.calls,['push']);assert.equal(h.history.state.huntIntel,'01-01');
  const dialog=walk(h.root).find(n=>n.tag==='dialog'),txt=walk(dialog).map(n=>n.textContent).join(' ');
  assert.equal(dialog.open,true);assert.match(txt,/推荐等级 Lv\.1/);assert.match(txt,/推荐元素 火/);assert.match(txt,/冰属性/);
  assert.match(txt,/冰 \+25%/);assert.match(txt,/火 −15%/);assert.match(txt,/已配置抗性参与对应元素伤害结算/);
  const png=fs.readFileSync(new URL('../assets/character/hunt/training-sentinel.png',import.meta.url));
  assert.equal(png.readUInt32BE(16),560);assert.equal(png[25],6);
});
test('close or Escape consumes only the intel history entry and restores stage focus',()=>{
  const h=harness();h.api.mount(h.root,h.options);stageButton(h.root).onclick();
  const dialog=walk(h.root).find(n=>n.tag==='dialog');
  let prevented=false;dialog.events.cancel({preventDefault(){prevented=true;}});
  assert.ok(prevented);
  action(h.root,'返回选关').onclick();action(h.root,'选择出战角色 ›').onclick();
  assert.deepEqual(h.calls,['push','back']);
  h.entries.pop();h.api.sync(h.history.state);
  assert.equal(walk(h.root).some(n=>n.tag==='dialog'),false);
  assert.ok(stageButton(h.root).focused);assert.equal(h.api.back(),false);
});
const startTeam=h=>{h.api.mount(h.root,h.options);stageButton(h.root).onclick();action(h.root,'选择出战角色 ›').onclick();};
const klass=(root,cls)=>walk(root).filter(n=>n.className===cls);
const backOne=h=>{h.api.back();h.entries.pop();h.api.sync(h.history.state);};
test('intel opens independent 4-slot team with live projected bonuses and no duplicates',()=>{
  const h=harness();startTeam(h);
  assert.equal(h.history.state.huntTeam,'01-01');
  assert.deepEqual(h.calls,['push','push']);assert.equal(h.heading.textContent,'讨伐 · 编队');
  const cards=klass(h.root,'aht-card'), picks=klass(h.root,'aht-pick');
  const [count,bonus]=klass(h.root,'aht-number');
  const launch=action(h.root,'确认出战 ›');
  assert.equal(cards.length,4);assert.equal(picks.length,5);
  assert.equal(count.textContent,'0 / 4');assert.equal(bonus.textContent,'+0%');assert.ok(launch.disabled);
  launch.onclick();assert.equal(h.history.state.huntStage,undefined);
  picks[0].onclick();picks[1].onclick();picks[2].onclick();
  assert.equal(count.textContent,'3 / 4');assert.equal(bonus.textContent,'+30%');
  picks[0].onclick();assert.equal(count.textContent,'2 / 4');assert.equal(bonus.textContent,'+15%');
  cards[1].onclick();picks[3].onclick();picks[4].onclick();picks[0].onclick();
  assert.equal(count.textContent,'4 / 4');assert.equal(bonus.textContent,'+30%');
});
test('confirmation passes all selected members; successive Back restores team, intel and stage',()=>{
  const h=harness();startTeam(h);
  const picks=klass(h.root,'aht-pick');
  picks[0].onclick();picks[1].onclick();
  assert.match(klass(h.root,'aht-actions')[0].children[0].textContent,/2 名成员共同出战/);
  action(h.root,'确认出战 ›').onclick();
  assert.equal(h.history.state.huntStage,'01-01');assert.ok(h.loading);assert.equal(h.calls.at(-1),'push');h.finishLoading();const mount=h.calls.at(-1);
  assert.equal(mount.autoStart,true);assert.equal(mount.initialRole,'0');assert.equal(mount.lockRole,true);
  assert.equal(mount.partyMode,true);assert.equal(mount.read().map(c=>c.name).join(','),'火一,冰一');
  assert.equal(JSON.stringify(mount.encounter.resistance),JSON.stringify([['冰',25],['火',-15]]));assert.equal(mount.stageTitle,'星桥演练');assert.equal(h.backButton.attrs['aria-label'],'返回编队');
  h.api.back();h.api.back();assert.equal(h.calls.filter(c=>c==='back').length,1);
  h.entries.pop();h.api.sync(h.history.state);
  assert.equal(h.calls.filter(c=>c==='unmount').length,1);
  assert.equal(klass(h.root,'aht-number')[0].textContent,'2 / 4');
  backOne(h);assert.ok(walk(h.root).some(n=>n.tag==='dialog'&&n.open));
  action(h.root,'选择出战角色 ›').onclick();
  assert.equal(klass(h.root,'aht-number')[0].textContent,'2 / 4');
  backOne(h);backOne(h);assert.ok(stageButton(h.root).focused);
  h.api.unmount();assert.equal(h.work.classes.has('ahs-work'),false);
});
test('without local archives training remains available through an explicit secondary button',()=>{
  const h=harness();h.options.read=()=>[];startTeam(h);
  assert.equal(klass(h.root,'aht-pick').length,0);assert.ok(action(h.root,'确认出战 ›').disabled);
  action(h.root,'使用训练角色').onclick();
  assert.equal(h.history.state.huntStage,'01-01');h.finishLoading();assert.equal(h.calls.at(-1).initialRole,'demo');
});
test('the explicit training role does not replace any archived member',()=>{
  const h=harness();startTeam(h);klass(h.root,'aht-pick')[0].onclick();
  action(h.root,'使用训练角色').onclick();
  assert.equal(h.history.state.huntDemo,true);h.finishLoading();
  assert.equal(h.calls.at(-1).read().length,0);
  backOne(h);assert.equal(klass(h.root,'aht-number')[0].textContent,'1 / 4');
});
test('router syncs the full history state and retains APB defaults elsewhere',()=>{
  assert.match(read('android-portrait-battle.js'),/autoStart=true/);
  assert.match(read('android-workspace.js'),/AstralHuntStages\.sync\(e\.state\)/);
  assert.match(read('android-landscape.html'),/android-hunt-intel\.css/);
});

test('the intel image has a bounded containing box and the training label is centered in its button',()=>{
  const intel=read('android-hunt-intel.css'),team=read('android-hunt-team.css');
  assert.match(intel,/\.ahi-projection\{position:relative;display:block/);
  assert.match(intel,/\.ahi-projection img\{position:absolute;inset:0;[^}]*max-height:100%;object-fit:contain/);
  assert.match(team,/\.aht-layout \.aht-demo\{display:flex;align-items:center;justify-content:center;[^}]*text-align:center/);
  const h=harness();startTeam(h);
  assert.equal(klass(h.root,'aht-demo-label')[0].parent.className,'aht-demo');
});

test('canceling the comic returns to the untouched formation and cannot open a stale battle',()=>{
  const h=harness();startTeam(h);klass(h.root,'aht-pick')[0].onclick();
  action(h.root,'确认出战 ›').onclick();const stale=h.loading;assert.ok(stale);
  stale.cancel();stale.complete();assert.equal(h.calls.at(-1),'back');
  h.entries.pop();h.api.sync(h.history.state);
  stale.complete();assert.equal(h.calls.filter(c=>typeof c==='object').length,0);
  assert.equal(klass(h.root,'aht-number')[0].textContent,'1 / 4');
});
test('bundled loading comic is a square PNG and the live battle exposes roles and elapsed time',()=>{
  const comic=fs.readFileSync(new URL('../assets/character/hunt/sortie-comic.png',import.meta.url));
  assert.equal(comic.readUInt32BE(16),950);assert.equal(comic.readUInt32BE(20),950);
  const battle=read('android-portrait-battle.js');
  assert.match(battle,/visibilitychange.*resumeHidden/);
  assert.match(battle,/el\('span','战斗时间',clockRow\)/);
  assert.match(battle,/label=side==='ally'\?'我方':'敌方'/);
  assert.match(read('android-landscape.html'),/android-hunt-loading\.js/);
});

test('first clear unlocks next stage and blocks demo in advanced encounter',()=>{const h=harness();startTeam(h);action(h.root,'使用训练角色').onclick();h.finishLoading();const mount=h.calls.at(-1);const receipt=mount.onResult({result:'win',turns:8,attempt:'trial1',at:'2026-12-09'});assert.equal(receipt.reward,0);backOne(h);backOne(h);backOne(h);const b=walk(h.root).find(n=>n.attrs['aria-label']==='进入 晶骸回廊');assert.ok(b&&!b.disabled);b.onclick();action(h.root,'选择出战角色 ›').onclick();assert.ok(action(h.root,'使用训练角色').disabled);klass(h.root,'aht-pick')[0].onclick();action(h.root,'确认出战 ›').onclick();h.finishLoading();assert.equal(h.calls.at(-1).encounter.enemies.length,2);});

test('corrupt progress is disclosed, not overwritten; stale result handler rejected',()=>{const h=harness();h.window.localStorage.setItem('astral_hunt_progress_v1','bad');h.api.mount(h.root,h.options);assert.match(walk(h.root).map(n=>n.textContent).join(' '),/本地讨伐存档读取异常/);assert.equal(h.window.localStorage.getItem('astral_hunt_progress_v1'),'bad');stageButton(h.root).onclick();action(h.root,'选择出战角色 ›').onclick();action(h.root,'使用训练角色').onclick();h.finishLoading();const mount=h.calls.at(-1);backOne(h);assert.throws(()=>mount.onResult({result:'win',turns:1,attempt:'stale',at:'2026-12-09'}),/战斗会话已结束/);assert.equal(h.window.localStorage.getItem('astral_hunt_progress_v1'),'bad')});
