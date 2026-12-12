// Optional rendered smoke: serve repository with a local static server.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
const {readFileSync,existsSync}=require('node:fs');
const asset='data:image/png;base64,'+readFileSync('assets/contract-box-v1/white-feather.png').toString('base64');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,headless:true,args:['--no-sandbox']});
 try {for(const [width,height] of [[915,422],[740,312],[590,336]]){
  const p=await b.newPage({viewport:{width,height},isMobile:true,hasTouch:true});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(({asset,width})=>{
   const items=width===590?[]:Array.from({length:width===740?31:4},(_,i)=>({name:'样本'+i,element:i%2?'风':'光',individualSeed294:716+i,meetingPlace2100:'神之谷的花园',contractArtwork2126:asset,contractPixelArtwork:asset}));
   const role={id:'sample',name:'斯蕾缇娅',equipment:{contractTypes463:{ordinary:items}}};
   localStorage.setItem('aiyer_character_editor_v2',JSON.stringify({list:[role],active:role.id}));
  },{asset,width});
  await p.goto((process.env.ASTRAL_TEST_ORIGIN || 'http://localhost:8767')+'/android-landscape.html');
  await p.locator('#launchEnter').tap({timeout:26000});
  // Optional for testing a worktree while shared chrome is still being integrated.
  if(process.env.ASTRAL_QA_CHROME&&!await p.evaluate(()=>!!window.AstralFourChrome)){
   const prefix=process.env.ASTRAL_QA_CHROME;
   if(existsSync(prefix+'.css'))await p.addStyleTag({path:prefix+'.css'});
   await p.addScriptTag({path:prefix+'.js'});
  }
  await p.locator('#nav button[data-section="契约物"]').tap();
  await p.locator('.acb-confirmed .acb-grid').waitFor({timeout:12000});
  await p.waitForFunction(()=>!window.AstralTransition.isBusy());
  const actual=await p.evaluate(()=>{
   const bound=s=>document.querySelector(s)?.getBoundingClientRect();
   const bar=bound('.acb-bar'),grid=bound('.acb-grid'),lib=bound('.acb-library'),head=bound('.acb-stage .four-header');
   const btns=Array.from(document.querySelectorAll('.acb-bar button,.acb-library')).map(e=>{const b=e.getBoundingClientRect();return {w:b.width,h:b.height,in:e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}});
   return {cols:getComputedStyle(document.querySelector('.acb-grid')).gridTemplateColumns.split(' ').length,bar:bar.top,grid:grid.top,head:head?.bottom,library:lib.y,btns};
  });
  assert.equal(actual.cols,6);assert.ok(actual.grid>=actual.bar);assert.ok(actual.bar>=actual.head-1);assert.ok(actual.library>=actual.head-1);
  assert(actual.btns.every(x=>x.w>=44&&x.h>=44&&x.in),JSON.stringify(actual.btns));
  assert.equal(await p.locator('.acb-grid > *').count(),30);
  if(width!==590){
   await p.locator('.acb-grid .acb-slot').nth(1).tap();
   assert.equal(await p.locator('.acb-info h2').textContent(),'样本1');
   assert.match(await p.locator('.acb-fields').innerText(),/主人[\s\S]*斯蕾缇娅/);
   assert.match(await p.locator('.acb-meeting').innerText(),/神之谷的花园/);
   assert.equal(await p.locator('.acb-grid .acb-sprite').first().evaluate(e=>getComputedStyle(e).imageRendering),'pixelated');
  }
  await p.getByRole('button',{name:'元素筛选',exact:true}).tap();
  await p.getByRole('group',{name:'选择契约物元素'}).waitFor();
  await p.getByRole('button',{name:'返回',exact:true}).tap();
  assert.equal(await p.getByRole('group',{name:'选择契约物元素'}).count(),0);
  if(width===740){
   await p.getByRole('button',{name:'下一箱',exact:true}).tap();
   assert.equal(await p.locator('.acb-page').textContent(),'02');
   assert.equal(await p.locator('.acb-info h2').textContent(),'样本30');
   await p.getByRole('button',{name:'上一箱',exact:true}).tap();
   assert.equal(await p.locator('.acb-page').textContent(),'01');
   await p.locator('.acb-grid .acb-slot').last().tap();
   assert.equal(await p.locator('.acb-info h2').textContent(),'样本29');
  }
  if(width===590)assert.match(await p.locator('.acb-empty-center').innerText(),/暂无契约物/);
  if(process.env.ASTRAL_QA_SCREENSHOTS)await p.screenshot({path:process.env.ASTRAL_QA_SCREENSHOTS+'/contract193-'+width+'.png'});
  await p.getByRole('button',{name:'独立契约库'}).tap();
  assert(await p.locator('dialog[open]').count()>0);
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('dialog[open]').count(),0);
  await p.getByRole('button',{name:'返回大厅',exact:true}).tap();
  await p.locator('#lobby:not([hidden])').waitFor();
  assert.deepEqual(errors,[]);
  console.log(width,height,'30 slots, filter close, actual metadata, library and return OK');
  await p.close();
 }}finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
