const {chromium}=require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,args:['--no-sandbox']});
try{await Promise.all([[590,336],[740,312],[915,422],[1024,473]].map(async ([width,height])=>{
const p=await b.newPage({viewport:{width,height},hasTouch:true,isMobile:true});const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.goto((process.env.ASTRAL_TEST_ORIGIN || "http://localhost:8768")+"/android-landscape.html");await p.locator('#launchEnter').tap({timeout:30000});
await p.waitForFunction(()=>!document.querySelector('#launchTitle') && !document.querySelector('#lobby').inert);
await p.waitForFunction(()=>!window.AstralTransition?.isBusy());
const nav=p.locator('#nav .four-nav-item');
assert.deepEqual(await nav.evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label'))),['角色','背包','武器系统','契约物','招募','角色编辑','U 终端']);
const files=await nav.locator('img').evaluateAll(async images=>Promise.all(images.map(async img=>{await img.decode();return [img.getAttribute('src'),img.naturalWidth]})));
assert(files.every(([path,size])=>/^assets\/lobby-startrack-nav\//.test(path)&&size===512),JSON.stringify(files));
assert(await p.locator('#nav').evaluate(async el=>{const url=getComputedStyle(el,'::before').backgroundImage.match(/url\("([^"]+)"\)/)?.[1];if(!url || !url.includes('00-nav-rail.png'))return false;const image=new Image();image.src=url;await image.decode();return image.naturalWidth===2048&&getComputedStyle(el,'::before').pointerEvents==='none';}));
const alignment=await p.locator('#nav').evaluate(bar=>{
 const rail=bar.getBoundingClientRect();
 const items=[...bar.querySelectorAll('.four-nav-item')];
 return items.map((b,i)=>{
  const art=b.querySelector('img'), box=b.getBoundingClientRect(),icon=art.getBoundingClientRect();
  let opticalX=.5;
  if(i===0||i===5){
   const c=document.createElement('canvas');c.width=art.naturalWidth;c.height=art.naturalHeight;
   const ctx=c.getContext('2d');ctx.drawImage(art,0,0);
   const data=ctx.getImageData(0,0,c.width,c.height).data;
   let w=0,sum=0;for(let j=3;j<data.length;j+=4){const a=data[j];w+=a;sum+=(((j-3)/4)%c.width+.5)*a}
   opticalX=sum/(w*c.width);
  }
  const text=[...b.childNodes].find(n=>n.nodeType===Node.TEXT_NODE && n.textContent.trim());
  const textRange=document.createRange();textRange.selectNodeContents(text);
  const label=textRange.getBoundingClientRect();
  const left=parseFloat(getComputedStyle(bar).paddingLeft),right=parseFloat(getComputedStyle(bar).paddingRight);
  const column=(rail.width-left-right)/items.length;
  const center=rail.left+left+(i+.5)*column;
  return {name:b.textContent, slot:Math.abs(box.width-column), image:Math.abs(icon.left+icon.width*opticalX-center),
   text:Math.abs(label.left+label.width/2-center), bottom:rail.bottom-label.bottom};
 });
});
for(const x of alignment)assert(x.slot<=1&&x.image<=1&&x.text<=2&&x.bottom>=7,JSON.stringify(x));
const dimensions=await p.locator('.four-lobby').evaluate(e=>Array.from(e.querySelectorAll('.top button,.four-lobby-tools button,#nav button,.four-recruit-carousel')).filter(n=>n.getClientRects().length).map(n=>{const q=n.getBoundingClientRect(),label=n.getAttribute('aria-label')||n.textContent;return [label,q.x,q.y,q.width,q.height,q.right,q.bottom,n.contains(document.elementFromPoint(q.x+q.width/2,q.y+q.height/2))]}));
console.log(width,dimensions);
for(const [label,x,y,w,h,right,bottom,hit] of dimensions)assert(w>=43&&h>=43&&x>=0&&y>=0&&right<=width+1&&bottom<=height+1&&hit,label+' bounds');
if(process.env.ASTRAL_QA_SCREENSHOTS)await p.screenshot({path:process.env.ASTRAL_QA_SCREENSHOTS+"/acct199-lobby-"+width+".png"});
assert.equal(await p.locator('#lobby .four-lobby-tools,#lobby #choose,#lobby button.at-identity').count(),0);
assert.equal(await p.locator('#lobby .at-name').textContent(),'访客');
assert(await p.locator('#lobby .at-identity').evaluate(async el=>{const url=getComputedStyle(el).backgroundImage.match(/url\("([^"]+)"\)/)?.[1];if(!url)return false;const img=new Image();img.src=url;await img.decode();return img.naturalWidth===1024;}));
await p.locator('#settings').tap();assert.equal(await p.locator('#lobbyOpenAccount,#choose,#rolePick').count(),0);await p.locator('#portraitZoom').waitFor();await p.locator('#close').tap();
await p.waitForFunction(()=>!window.AstralTransition.isBusy());await p.locator('#astralLobbySwitchCharacter').tap();await p.waitForFunction(()=>[...document.querySelectorAll('dialog[open]')].some(d=>d.id!=='dialog'));
await p.evaluate(()=>window.AstralCharacterSelector.back());
await p.locator('#settings').tap();await p.locator('[data-setting="1"]').tap();
await p.getByRole('button',{name:'隐藏大厅界面',exact:true}).tap();assert(!await p.locator('#nav').isVisible());
await p.getByRole('button',{name:'显示大厅界面',exact:true}).tap();assert(await p.locator('#nav').isVisible());
await p.locator('#terminalOpen').tap();await p.getByRole('button',{name:'数据管理',exact:true}).tap();await p.locator('.adm-stage').waitFor({timeout:12000});
await p.locator('.adm-stage button.astral-back-button').tap();await p.locator('#lobby:not([hidden])').waitFor();
assert.equal(await p.locator('#lobby .four-hunt,#lobby .four-files,#lobby .four-world').count(),0);
await p.locator('#terminalOpen').tap();await p.getByRole('button',{name:'讨伐',exact:true}).tap();await p.getByText('星桥演练').first().waitFor({timeout:12000});
if(width===740){
 await p.locator('#work button.astral-back-button').tap();await p.locator('#nav').waitFor();
 await nav.nth(5).tap();await p.locator('.ac-editor').waitFor();
 await p.locator('#work > header button.astral-back-button').tap();await p.locator('#nav').waitFor();
 await nav.nth(6).tap();await p.locator('#terminal:not([hidden]) .four-header').waitFor();
 await p.waitForFunction(()=>!window.AstralTransition?.isBusy());
 await p.locator('#terminal .four-home').tap();await p.locator('#nav').waitFor();
}
assert.deepEqual(errors,[]);
await p.close();
}));}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
