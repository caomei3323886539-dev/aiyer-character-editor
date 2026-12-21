import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
const bytes=p=>fs.readFileSync(new URL('../'+p,import.meta.url));
const src=p=>bytes(p).toString();
class El {
 constructor(){this.dataset={};this.children=[];this.attrs={};this.events={};this.style={};const s=new Set();this.classList={add:(...xs)=>xs.forEach(x=>s.add(x)),remove:(...xs)=>xs.forEach(x=>s.delete(x)),contains:x=>s.has(x)};}
 showModal(){this.open=true}
 append(...x){this.children.push(...x)}
 replaceChildren(){this.children=[]}
 setAttribute(k,v){this.attrs[k]=v}
 addEventListener(k,fn){this.events[k]=fn}
 querySelectorAll(){return this.children}
}
function harness(){
 const terminal=new El(),launcher=new El(),nodes={terminal,terminalOpen:launcher},dest=[],notices=[],chrome=[];
 const document={createElement:()=>new El(),head:new El(),body:new El(),addEventListener(){}};
 const window={addEventListener(){},AstralMessage:{notice:(...args)=>notices.push(args)},AstralFourChrome:{mount:(...args)=>{chrome.push(args)}}};
 vm.runInNewContext(src('android-terminal.js'),{document,window,$:id=>nodes[id],Image:El,matchMedia:()=>({matches:true}),openWorkspace:(...x)=>dest.push(x),
  fetch:async()=>({ok:true,json:async()=>JSON.parse(src('assets/bounty/rewards-v3.1.json'))})});
 const menu=terminal.children.find(x=>x.className==='u-menu');
 const grid=menu.children.find(x=>x.className==='u-card-grid');
 const utility=menu.children.find(x=>x.className==='u-utilities');
 return {terminal,launcher,grid,utility,window,dest,notices,chrome,story:terminal.children.find(x=>x.className==='u-story-screen')};
}
test('five player cards share chrome in a two-column grid',async()=>{
 const h=harness();await h.launcher.onclick();
 assert.equal(h.terminal.hidden,false);
 const b=h.grid.children;
 assert.deepEqual(b.map(x=>x.attrs['aria-label']),['讨伐','主线','世界记录','日常委托','大陆悬赏']);
 assert.equal(h.utility,undefined);
 assert.deepEqual(b.map(x=>x.classList.contains('u-featured')),[true,true,true,true,true]);
 assert.equal(h.chrome.length,1);assert.equal(h.chrome[0][1].title,'U 终端');
 assert.notEqual(h.chrome[0][1].back,h.chrome[0][1].home);
 for(let i=0;i<b.length;i++){
   const [art,label]=b[i].children[0].children;
   assert.equal(label.textContent,b[i].attrs['aria-label']);
   const p=bytes(art.src);
   if(i>=3){assert.equal(p.toString('ascii',8,12),'WEBP');continue}
   assert.equal(p.readUInt32BE(16),768);assert.equal(p.readUInt32BE(20),432);assert.equal(p[25],3);
 }
 assert.match(src('android-terminal.css'),/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.doesNotMatch(src('android-terminal.js'),/hunt-feature|story-feature|edit-feature|archive-import|archive-export/);
 b[0].onclick();b[1].onclick();b[2].onclick();
 assert.deepEqual(h.dest,[['讨伐',true],['世界记录',true]]);
 assert.equal(h.story.dataset.page,'hub');
 assert.deepEqual(h.story.children[0].children.map(c=>c.children[1].textContent),['主线剧情','个人剧情','地区剧情','阵营剧情']);
 assert.equal(h.window.AstralTerminal.back(),true);
 assert.equal(h.story.hidden,true);
 b[3].onclick();assert.equal(h.story.dataset.page,'commissions');
 assert.equal(h.window.AstralTerminal.back(),true);
 b[4].onclick();assert.equal(h.story.dataset.page,'bounty');
 assert.equal(h.window.AstralTerminal.back(),true);
 h.window.AstralTerminal.beforeWorkspace();assert.equal(h.terminal.hidden,true);
 assert.equal(h.window.AstralTerminal.beforeLobby(),true);assert.equal(h.terminal.hidden,false);
 await h.chrome[0][1].home();assert.equal(h.terminal.hidden,true);
});
test('weapon shortcuts select the matching bounty and do not start or spend resources',async()=>{
 const h=harness(),read=[];
 h.window.AstralAccountUI={state:()=>({account:{user_id:'fixture'}}),
  bounty:async action=>{read.push(action);return {enabled:true,clears:[]}}};
 const selectedDirection=()=>h.story.children.find(x=>x.className==='u-bounty-layout')
  .children[0].children.find(x=>x.className==='u-bounty-directions')
  .children.find(x=>x.attrs['aria-pressed']==='true').textContent;
 assert.equal(await h.window.AstralTerminal.openBounty('weapon_exp'),true);
 await new Promise(setImmediate);
 assert.equal(selectedDirection(),'武器培养');
 assert.equal(await h.window.AstralTerminal.openBounty('weapon_ascension'),true);
 await new Promise(setImmediate);
 assert.equal(selectedDirection(),'武器进阶');
 assert.deepEqual(read,['read','read']);
 assert.equal(await h.window.AstralTerminal.openBounty('unsupported'),false);
});
test('讨伐 continues to the existing APB combat, not a flattened mockup',()=>{
 const w=src('android-workspace.js'),ui=src('android-portrait-battle.js'),stages=src('android-hunt-stages.js');
 assert.match(stages,/AstralPortraitBattle\.mount/);
 assert.match(w,/section==='讨伐'[\s\S]*AstralHuntStages\.mount/);
 assert.match(ui,/AstralPortraitCombat/);
 assert.doesNotMatch(w,/AstralPortraitHunt|skybridge-preview/);
});
