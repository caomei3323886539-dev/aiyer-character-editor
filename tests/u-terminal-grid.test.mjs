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
 vm.runInNewContext(src('android-terminal.js'),{document,window,$:id=>nodes[id],Image:El,matchMedia:()=>({matches:true}),openWorkspace:(...x)=>dest.push(x)});
 const menu=terminal.children.find(x=>x.className==='u-menu');
 const grid=menu.children.find(x=>x.className==='u-card-grid');
 const utility=menu.children.find(x=>x.className==='u-utilities');
 return {terminal,launcher,grid,utility,window,dest,notices,chrome,story:terminal.children.find(x=>x.className==='u-story-screen')};
}
test('five player cards share chrome in two rows of two and three',async()=>{
 const h=harness();await h.launcher.onclick();
 assert.equal(h.terminal.hidden,false);
 const b=h.grid.children;
 assert.deepEqual(b.map(x=>x.attrs['aria-label']),['讨伐','主线','世界记录','日常委托','大陆悬赏']);
 assert.equal(h.utility,undefined);
 assert.deepEqual(b.map(x=>x.classList.contains('u-featured')),[true,true,true,true,true]);
 assert.equal(h.chrome.length,1);assert.equal(h.chrome[0][1].title,'U 终端');
 assert.notEqual(h.chrome[0][1].back,h.chrome[0][1].home);
 const layout=src('android-astral-24.css');
 for(const [i,[key,area]] of [
   ['hunt','1/4/2/7'],['story','1/1/2/4'],['world','2/5/3/7'],
   ['commission','2/3/3/5'],['bounty','2/1/3/3']
 ].entries()){
   assert.equal(b[i].children.length,1,'only the approved tile may be visible');
   const art=b[i].children[0];
   assert.equal(b[i].dataset.tile,key);
   assert.equal(art.src,'assets/astral-24/u-'+key+'.png');
   const p=bytes(art.src);
   assert.equal(p.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
   assert.deepEqual([p.readUInt32BE(16),p.readUInt32BE(20)],i<2?[517,290]:[338,259]);
   const rule=layout.split('[data-tile='+key+']{')[1].split('}')[0];
   assert.ok(rule.includes('grid-area: '+area+' '),key);
 }
 assert.doesNotMatch(src('android-terminal.js'),/hunt-feature|story-feature|edit-feature|archive-import|archive-export/);
 b[0].onclick();b[1].onclick();b[2].onclick();
 assert.deepEqual(h.dest,[['讨伐',true],['世界记录',true]]);
 assert.equal(h.story.dataset.page,'hub');
 assert.deepEqual(h.story.children[0].children.map(c=>c.attrs['aria-label']),['主线剧情','个人剧情','地区剧情','阵营剧情']);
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
test('讨伐 continues to the existing APB combat, not a flattened mockup',()=>{
 const w=src('android-workspace.js'),ui=src('android-portrait-battle.js'),stages=src('android-hunt-stages.js');
 assert.match(stages,/AstralPortraitBattle\.mount/);
 assert.match(w,/section==='讨伐'[\s\S]*AstralHuntStages\.mount/);
 assert.match(ui,/AstralPortraitCombat/);
 assert.doesNotMatch(w,/AstralPortraitHunt|skybridge-preview/);
});
