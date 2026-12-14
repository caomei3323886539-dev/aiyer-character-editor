import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
const bytes=p=>fs.readFileSync(new URL('../'+p,import.meta.url));
const src=p=>bytes(p).toString();
class El {
 constructor(){this.children=[];this.attrs={};this.events={};this.style={};const s=new Set();this.classList={add:(...xs)=>xs.forEach(x=>s.add(x)),remove:(...xs)=>xs.forEach(x=>s.delete(x)),contains:x=>s.has(x)};}
 append(...x){this.children.push(...x)}
 replaceChildren(){this.children=[]}
 setAttribute(k,v){this.attrs[k]=v}
 addEventListener(k,fn){this.events[k]=fn}
 querySelectorAll(){return this.children}
}
function harness(){
 const terminal=new El(),launcher=new El(),nodes={terminal,terminalOpen:launcher},dest=[],notices=[],chrome=[];
 const document={createElement:()=>new El(),head:new El(),body:new El(),addEventListener(){}};
 const window={AstralMessage:{notice:(...args)=>notices.push(args)},AstralFourChrome:{mount:(...args)=>chrome.push(args)}};
 vm.runInNewContext(src('android-terminal.js'),{document,window,$:id=>nodes[id],Image:El,matchMedia:()=>({matches:true}),openWorkspace:(...x)=>dest.push(x)});
 const menu=terminal.children.find(x=>x.className==='u-menu');
 const grid=menu.children.find(x=>x.className==='u-card-grid');
 const utility=menu.children.find(x=>x.className==='u-utilities');
 return {terminal,launcher,grid,utility,window,dest,notices,chrome};
}
test('five live-label cards share chrome and keep two archive utilities separate',async()=>{
 const h=harness();await h.launcher.onclick();
 assert.equal(h.terminal.hidden,false);
 const b=h.grid.children;
 assert.deepEqual(b.map(x=>x.attrs['aria-label']),['讨伐','主线','角色编辑','世界记录','数据管理']);
 assert.equal(h.utility.children[0].textContent,'档案文件');
 assert.deepEqual(h.utility.children.slice(1).map(x=>x.attrs['aria-label']),['导入','导出']);
 assert.deepEqual(b.map(x=>x.classList.contains('u-featured')),[true,true,true,false,false]);
 assert.equal(h.chrome.length,1);assert.equal(h.chrome[0][1].title,'U 终端');
 assert.equal(h.chrome[0][1].back,h.chrome[0][1].home);
 for(let i=0;i<b.length;i++){
   const [art,label]=b[i].children[0].children;
   assert.equal(label.textContent,b[i].attrs['aria-label']);
   const p=bytes(art.src);
   assert.equal(p.readUInt32BE(16),768);assert.equal(p.readUInt32BE(20),432);assert.equal(p[25],3);
 }
 assert.match(src('android-terminal.css'),/grid-template-columns:repeat\(6,minmax\(0,1fr\)\)/);
 assert.doesNotMatch(src('android-terminal.js'),/hunt-feature|story-feature|edit-feature|archive-import|archive-export/);
 b[0].onclick();b[1].onclick();b[2].onclick();b[3].onclick();b[4].onclick();
 assert.deepEqual(h.dest,[['讨伐',true],['角色编辑',true],['世界记录',true],['数据管理',true]]);
 assert.match(h.notices[0][0],/筹备中/);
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
