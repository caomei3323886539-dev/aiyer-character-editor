const {chromium}=require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,args:['--no-sandbox']});
try{await Promise.all([[590,336],[740,312],[915,422],[1024,473]].map(async ([width,height])=>{
const p=await b.newPage({viewport:{width,height},hasTouch:true,isMobile:true});const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.goto((process.env.ASTRAL_TEST_ORIGIN || "http://localhost:8768")+"/android-landscape.html");await p.locator('#launchEnter').tap({timeout:30000});
await p.waitForFunction(()=>!document.querySelector('#launchTitle') && !document.querySelector('#lobby').inert);
await p.waitForFunction(()=>!window.AstralTransition?.isBusy());
const nav=p.locator('#nav .four-nav-item');
assert.deepEqual(await nav.evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label'))),['角色','背包','武器系统','契约物','招募','U 终端']);
const files=await nav.locator('img').evaluateAll(async images=>Promise.all(images.map(async img=>{await img.decode();return [img.getAttribute('src'),img.naturalWidth]})));
assert(files.every(([path,size])=>/^assets\/lobby-startrack-nav\//.test(path)&&size===512),JSON.stringify(files));
assert.deepEqual(await p.locator('.at-actions button').evaluateAll(nodes=>nodes.map(n=>n.id)),['astralLobbySwitchCharacter','astralOpenMailbox','settings']);
const layout=await nav.evaluateAll(items=>items.map(b=>{
 const r=b.getBoundingClientRect(),im=b.querySelector("img").getBoundingClientRect(),range=document.createRange();
 range.selectNodeContents(b.lastChild);const label=range.getBoundingClientRect();
 return {left:im.left-r.left,gap:label.left-im.right,right:r.right-label.right};
}));
for(const slot of layout)assert(slot.left>=0&&slot.gap>=-1&&slot.right>=0,JSON.stringify(slot));
assert(await p.locator('.four-recruit-carousel').evaluate(e=>e.getBoundingClientRect().left>innerWidth/2));
const dimensions=await p.locator('.four-lobby').evaluate(e=>Array.from(e.querySelectorAll('.top button,.four-lobby-tools button,#nav button,.four-recruit-carousel')).filter(n=>n.getClientRects().length).map(n=>{const q=n.getBoundingClientRect(),label=n.getAttribute('aria-label')||n.textContent;return [label,q.x,q.y,q.width,q.height,q.right,q.bottom,n.contains(document.elementFromPoint(q.x+q.width/2,q.y+q.height/2))]}));
console.log(width,dimensions);
for(const [label,x,y,w,h,right,bottom,hit] of dimensions)assert(w>=43&&h>=43&&x>=0&&y>=0&&right<=width+1&&bottom<=height+1&&hit,label+' bounds');
if(process.env.ASTRAL_QA_SCREENSHOTS)await p.screenshot({path:process.env.ASTRAL_QA_SCREENSHOTS+"/lobby-live-"+width+".png"});
assert.equal(await p.locator('#lobby .four-lobby-tools,#lobby #choose,#lobby button.at-identity').count(),0);
assert.equal(await p.locator('#lobby .at-name').textContent(),'访客');
assert.equal(await p.locator('.at-xp-text').textContent(),'— / —');
await p.locator('#settings').tap();assert.equal(await p.locator('#lobbyOpenAccount,#choose,#rolePick').count(),0);await p.locator('#portraitZoom').waitFor();await p.locator('#close').tap();
await p.waitForFunction(()=>!window.AstralTransition.isBusy());await p.locator('#astralLobbySwitchCharacter').tap();await p.waitForFunction(()=>[...document.querySelectorAll('dialog[open]')].some(d=>d.id!=='dialog'));
await p.evaluate(()=>window.AstralCharacterSelector.back());
await p.locator('#settings').tap();await p.locator('[data-setting="1"]').tap();
await p.getByRole('button',{name:'隐藏大厅界面',exact:true}).tap();assert(!await p.locator('#nav').isVisible());
await p.getByRole('button',{name:'显示大厅界面',exact:true}).tap();assert(await p.locator('#nav').isVisible());
await p.locator('#terminalOpen').tap();await p.getByRole('button',{name:'数据管理',exact:true}).tap();await p.locator('.adm-stage').waitFor({timeout:12000});
await p.locator('.adm-stage button.astral-back-button').tap();await p.locator('#terminal:not([hidden])').waitFor();
assert.equal(await p.locator('#lobby .four-hunt,#lobby .four-files,#lobby .four-world').count(),0);
await p.getByRole('button',{name:'讨伐',exact:true}).tap();await p.getByText('星桥演练').first().waitFor({timeout:12000});
if(width===740){
 await p.locator('#work button.astral-back-button').tap();
 await p.locator('#terminal:not([hidden]) .four-header').waitFor();
 await p.waitForFunction(()=>!window.AstralTransition?.isBusy());
 await p.locator('#terminal .four-home').tap();await p.locator('#nav').waitFor();
}
assert.deepEqual(errors,[]);
await p.close();
}));}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
