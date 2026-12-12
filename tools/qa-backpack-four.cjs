// Exercise the actual landscape entry with isolated archived test data.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,headless:true,args:['--no-sandbox']});
 try{for(const viewport of [{width:915,height:422},{width:740,height:312},{width:590,height:336}]){
   const p=await browser.newPage({viewport,isMobile:true,hasTouch:true});
   const errors=[];p.on('pageerror',e=>errors.push(e.message));
   const picture='data:image/png;base64,'+require('node:fs').readFileSync('assets/backpack-v1/item-material.png').toString('base64');
   await p.addInitScript(picture=>{
     const bag=[{name:'星辉结晶',qty:36,type:'材料',quality:'史诗',note:'凝聚着星辉的晶石。',source:'测试掉落',image:picture},
       {name:'星辉药剂',qty:18,type:'消耗品',quality:'普通'},{name:'旧航图',qty:0,type:'任务物品',quality:'稀有'}];
     localStorage.setItem('aiyer_character_editor_v2',JSON.stringify({active:'sample',list:[{id:'sample',name:'斯蕾缇娅',backpack:{items:bag}}]}));
   },picture);
   await p.goto((process.env.ASTRAL_TEST_ORIGIN || 'http://localhost:8771')+'/android-landscape.html');
   await p.locator('#launchEnter').tap({timeout:26000});
   await p.locator('#nav button[data-section="背包"]').tap();
   await p.locator('.abp-confirmed .four-header').waitFor();
   await p.waitForFunction(()=>!window.AstralTransition.isBusy());
   const scene=p.locator('.abp-confirmed');
   assert.equal(await scene.locator('.abp-grid > *').count(),20);
   const fit=await scene.evaluate(stage=>{
     const hit=e=>{const r=e.getBoundingClientRect(); const center=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return r.width>=43.5&&r.height>=43.5&&e.contains(center)};
     const grid=stage.querySelector('.abp-grid');
     const cols=getComputedStyle(grid).gridTemplateColumns.trim().split(/ +/).length;
     const size=grid.getBoundingClientRect();
     const hero=stage.querySelector('.abp-hero').getBoundingClientRect(), art=stage.querySelector('.abp-hero-icon').getBoundingClientRect();
     return {cols,artFit:art.bottom<=hero.bottom+.5&&art.top>=hero.top-.5,allFit:[...stage.querySelectorAll('.four-header button,.abp-tab,.abp-tools button,.abp-cell:not(.abp-slot-empty)')].every(hit),gridFit:grid.scrollHeight<=size.height+2}
   });
   assert.deepEqual(fit,{cols:5,artFit:true,allFit:true,gridFit:true},JSON.stringify(fit)+' at '+viewport.width);
   assert.match(await scene.locator('.abp-metadata').innerText(),/持有者[\s\S]+斯蕾缇娅/);
   for(const [tab,name,qty] of [['消耗品','星辉药剂','18'],['任务物品','旧航图','0'],['材料','星辉结晶','36']]){
     await scene.getByRole('button',{name:tab,exact:true}).tap();
     assert.equal(await scene.locator('.abp-name').innerText(),name);
     assert.equal(await scene.locator('.abp-stock').first().locator('strong').innerText(),qty);
     assert.equal(await scene.locator('.abp-tab[aria-pressed="true"]').innerText(),tab);
   }
   await scene.getByRole('button',{name:'获取途径',exact:true}).tap();
   assert.match(await p.locator('body').innerText(),/测试掉落/);
   await p.keyboard.press('Escape');
   const dismiss=p.locator('dialog:modal').getByRole('button',{name:/关闭|确定/}).last();
   if(await dismiss.isVisible())await dismiss.tap();
   await scene.getByRole('button',{name:'筛选',exact:true}).tap();
   await scene.locator('.abp-choose-quality').selectOption('史诗');
   assert.equal(await scene.locator('.abp-grid button').count(),1);
   await scene.getByRole('button',{name:'筛选',exact:true}).tap();
   await scene.getByRole('button',{name:/^品质/}).tap();
   await scene.getByRole('button',{name:'全部',exact:true}).tap();
   if(process.env.ASTRAL_QA_SCREENSHOTS){await p.waitForTimeout(850);await p.screenshot({path:process.env.ASTRAL_QA_SCREENSHOTS+'/backpack193-'+viewport.width+'.png'});}
   await scene.getByRole('button',{name:viewport.width===590?'返回':'返回大厅',exact:true}).tap();
   await p.locator('#lobby:not([hidden])').waitFor();
   assert.deepEqual(errors,[]);
   console.log('backpack',viewport.width+'×'+viewport.height,'four categories, 20 cells, details, filters, return passed');
   await p.close();
 }}finally{await browser.close()}
})().catch(error=>{console.error(error);process.exit(1)});
