import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
const read=file=>fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
class Node {
  constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.classes=new Set();this.classList={toggle:(c,on)=>on?this.classes.add(c):this.classes.delete(c),remove:(...xs)=>xs.forEach(x=>this.classes.delete(x))};}
  append(...nodes){this.children.push(...nodes)}
  replaceChildren(...nodes){this.children=[...nodes]}
  setAttribute(k,v){this.attrs[k]=v}
  focus(){this.focused=true}
}
const walk=n=>[n,...n.children.flatMap(walk)];
function harness(){
  const calls=[], entries=[{workspace:'讨伐'}], history={get state(){return entries.at(-1)},pushState(s){entries.push(s);calls.push('push')},back(){calls.push('back')}};
  const window={AstralPortraitBattle:{mount(root,opt){calls.push(opt)},unmount(){calls.push('unmount')}}};
  vm.runInNewContext(read('android-hunt-stages.js'),{window,history,location:{pathname:'/android-landscape.html',search:''},document:{createElement:t=>new Node(t)}});
  const root=new Node('div'),work=new Node('section'),heading=new Node('h1'),backButton=new Node('button');
  const api=window.AstralHuntStages, options={work,heading,backButton,returnsToTerminal:()=>true,read:()=>[{name:'测试角色'}]};
  return {api,root,work,heading,backButton,calls,history,entries,options};
}
test('U 终端 opens stage list first; only 01-01 launches real APB with no auto-start',()=>{
  const h=harness();h.api.mount(h.root,h.options);
  assert.deepEqual(h.calls,[]);assert.equal(h.heading.textContent,'讨伐 · 关卡选择');
  assert.equal(h.backButton.attrs['aria-label'],'返回 U 终端');
  const nodes=walk(h.root);
  assert.equal(nodes.find(n=>n.tag==='img').src,'assets/character/hunt/skybridge-cover.png');
  const png=fs.readFileSync(new URL('../assets/character/hunt/skybridge-cover.png',import.meta.url));
  assert.equal(png.readUInt32BE(16),1024);
  const buttons=nodes.filter(n=>n.tag==='button');
  assert.deepEqual(buttons.map(b=>b.disabled===true),[true,false,true,true]);
  assert.equal(buttons[2].onclick,undefined);
  buttons[1].onclick();buttons[1].onclick();
  assert.equal(h.history.state.huntStage,'01-01');
  assert.equal(h.calls.length,2);assert.equal(h.calls[1].autoStart,false);assert.equal(h.calls[1].stageTitle,'星桥演练');
  assert.equal(h.backButton.attrs['aria-label'],'返回关卡选择');
});
test('back from APB returns stage selector, cleans APB once and restores focus',()=>{
  const h=harness();h.api.mount(h.root,h.options);
  walk(h.root).find(n=>n.attrs['aria-label']==='进入 星桥演练').onclick();
  assert.equal(h.api.back(),true);assert.equal(h.api.back(),true);
  assert.equal(h.calls.filter(x=>x==='back').length,1);
  h.entries.pop();h.api.sync(null);
  assert.equal(h.calls.filter(x=>x==='unmount').length,1);
  assert.equal(h.api.back(),false);
  assert.equal(walk(h.root).find(n=>n.attrs['aria-label']==='进入 星桥演练').focused,true);
  h.api.unmount();assert.equal(h.work.classes.has('ahs-work'),false);
});
test('battle defaults unchanged outside the hunt selector and router handles popstate',()=>{
  assert.match(read('android-portrait-battle.js'),/autoStart=true/);
  assert.match(read('android-portrait-battle.js'),/if\(autoStart\)start\(\);else/);
  const router=read('android-workspace.js'),shell=read('android-landscape.html');
  assert.match(router,/AstralHuntStages\.sync\(e\.state\.huntStage\|\|null\)/);
  assert.ok(shell.indexOf('android-hunt-stages.js')<shell.indexOf('android-workspace.js'));
});
