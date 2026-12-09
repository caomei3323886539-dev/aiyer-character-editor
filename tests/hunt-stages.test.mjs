import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
const read=file=>fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
class Node {
  constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.events={};this.classes=new Set();this.classList={toggle:(c,on)=>on?this.classes.add(c):this.classes.delete(c),remove:(...xs)=>xs.forEach(x=>this.classes.delete(x))};}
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
const action=(root,text)=>walk(root).find(n=>n.tag==='button'&&n.textContent===text);
function harness(){
  const calls=[], entries=[{workspace:'讨伐'}], history={get state(){return entries.at(-1)},pushState(s){entries.push(s);calls.push('push');},replaceState(s){entries[entries.length-1]=s;calls.push('replace');},back(){calls.push('back');}};
  const window={AstralPortraitBattle:{mount(root,opt){calls.push(opt);},unmount(){calls.push('unmount');}}};
  vm.runInNewContext(read('android-hunt-stages.js'),{window,history,location:{pathname:'/android-landscape.html',search:''},document:{createElement:t=>new Node(t)}});
  const root=new Node('div'),work=new Node('section'),heading=new Node('h1'),backButton=new Node('button');
  const api=window.AstralHuntStages, options={work,heading,backButton,returnsToTerminal:()=>true,read:()=>[{name:'测试角色'}]};
  return {api,root,work,heading,backButton,calls,history,entries,options};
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
  assert.match(txt,/冰 \+25%/);assert.match(txt,/火 −15%/);assert.match(txt,/不参与训练战结算/);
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
test('confirm replaces intel history, mounts APB without starting, and Back returns directly to the stage list',()=>{
  const h=harness();h.api.mount(h.root,h.options);stageButton(h.root).onclick();
  action(h.root,'选择出战角色 ›').onclick();
  assert.equal(h.entries.length,2);assert.equal(h.history.state.huntStage,'01-01');
  assert.equal(h.calls[1],'replace');assert.equal(h.calls[2].autoStart,false);
  assert.equal(h.calls[2].stageTitle,'星桥演练');assert.equal(h.backButton.attrs['aria-label'],'返回关卡选择');
  h.api.back();h.api.back();assert.equal(h.calls.filter(c=>c==='back').length,1);
  h.entries.pop();h.api.sync(h.history.state);
  assert.equal(h.calls.filter(c=>c==='unmount').length,1);assert.ok(stageButton(h.root).focused);
  h.api.unmount();assert.equal(h.work.classes.has('ahs-work'),false);
});
test('router syncs the full history state and retains APB defaults elsewhere',()=>{
  assert.match(read('android-portrait-battle.js'),/autoStart=true/);
  assert.match(read('android-workspace.js'),/AstralHuntStages\.sync\(e\.state\)/);
  assert.match(read('android-landscape.html'),/android-hunt-intel\.css/);
});
