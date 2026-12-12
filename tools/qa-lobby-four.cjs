const {chromium}=require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,args:['--no-sandbox']});
try{await Promise.all([[590,336],[740,312],[915,422],[1024,473]].map(async ([width,height])=>{
const p=await b.newPage({viewport:{width,height},hasTouch:true,isMobile:true});const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.goto((process.env.ASTRAL_TEST_ORIGIN || "http://localhost:8768")+"/android-landscape.html");await p.locator('#launchEnter').tap({timeout:30000});
await p.waitForFunction(()=>!document.querySelector('#launchTitle') && !document.querySelector('#lobby').inert);
await p.waitForFunction(()=>!window.AstralTransition?.isBusy());
const nav=p.locator('#nav .four-nav-item');
assert.equal(await nav.count(),7);
const files=await nav.locator('img').evaluateAll(async images=>Promise.all(images.map(async img=>{await img.decode();return [img.getAttribute('src'),img.naturalWidth]})));
assert(files.every(([path,size])=>/^assets\/lobby-startrack-nav\//.test(path)&&size===512),JSON.stringify(files));
assert(await p.locator('#nav').evaluate(async el=>{const url=getComputedStyle(el,'::before').backgroundImage.match(/url\("([^"]+)"\)/)?.[1];if(!url || !url.includes('00-nav-rail.png'))return false;const image=new Image();image.src=url;await image.decode();return image.naturalWidth===2048&&getComputedStyle(el,'::before').pointerEvents==='none';}));
const alignment=await p.locator('#nav').evaluate(bar=>{
 const rail=bar.getBoundingClientRect();
 const items=[...bar.querySelectorAll('.four-nav-item')];
 return items.map((b,i)=>{
  const box=b.getBoundingClientRect(), icon=b.querySelector('img').getBoundingClientRect();
  const text=[...b.childNodes].find(n=>n.nodeType===Node.TEXT_NODE && n.textContent.trim());
  const textRange=document.createRange();textRange.selectNodeContents(text);
  const label=textRange.getBoundingClientRect();
  const left=parseFloat(getComputedStyle(bar).paddingLeft),right=parseFloat(getComputedStyle(bar).paddingRight);
  const column=(rail.width-left-right)/items.length;
  const center=rail.left+left+(i+.5)*column;
  return {name:b.textContent, slot:Math.abs(box.width-column), image:Math.abs(icon.left+icon.width/2-center),
   text:Math.abs(label.left+label.width/2-center), bottom:rail.bottom-label.bottom};
 });
});
for(const x of alignment)assert(x.slot<=1&&x.image<=1&&x.text<=2&&x.bottom>=7,JSON.stringify(x));
const dimensions=await p.locator('.four-lobby').evaluate(e=>Array.from(e.querySelectorAll('.top button,.four-lobby-tools button,#nav button,.four-world,.four-hunt')).filter(n=>n.getClientRects().length).map(n=>{const q=n.getBoundingClientRect(),label=n.getAttribute('aria-label')||n.textContent;return [label,q.x,q.y,q.width,q.height,q.right,q.bottom,n.contains(document.elementFromPoint(q.x+q.width/2,q.y+q.height/2))]}));
console.log(width,dimensions);
for(const [label,x,y,w,h,right,bottom,hit] of dimensions)assert(w>=43&&h>=43&&x>=0&&y>=0&&right<=width+1&&bottom<=height+1&&hit,label+' bounds');
if(process.env.ASTRAL_QA_SCREENSHOTS)await p.screenshot({path:process.env.ASTRAL_QA_SCREENSHOTS+"/nav197-lobby-"+width+".png"});
await p.getByRole('button',{name:'隐藏大厅界面',exact:true}).tap();assert(!await p.locator('#nav').isVisible());
await p.getByRole('button',{name:'显示大厅界面',exact:true}).tap();assert(await p.locator('#nav').isVisible());
await p.getByRole('button',{name:/打开档案/}).tap();await p.locator('.adm-stage').waitFor({timeout:12000});
await p.locator('.adm-stage button.astral-back-button').tap();await p.locator('#lobby:not([hidden])').waitFor();
await p.getByRole('button',{name:'打开讨伐',exact:true}).tap();await p.getByText('星桥演练').first().waitFor({timeout:12000});
assert.deepEqual(errors,[]);
await p.close();
}));}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
