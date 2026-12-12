// Serve the repository on port 8764; run with Playwright Chromium installed or CHROMIUM_BIN set.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
(async()=>{
const b=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,headless:true,args:['--no-sandbox']});
try{for(const [width,height] of [[915,422],[740,312],[590,336]]){
 const p=await b.newPage({viewport:{width,height},isMobile:true,hasTouch:true});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(({width})=>{
  const role={id:'sample',name:'斯蕾缇娅',race:'天翼族',region:'神之谷',element:'空数',role:'输出',level:90,rarity:5,portrait:location.origin+'/assets/lobby-suntrack/slaytia.png',description:'测试描述。'.repeat(65),skills:[{name:'空之镰',description:'测试技能。'}]};
  const more=width===740?Array.from({length:12},(_,i)=>({...role,id:'sample'+i,name:'角色样本'+i,level:70-i})):[]; 
  localStorage.setItem('aiyer_character_editor_v2',JSON.stringify({list:[role,...more],active:role.id}));
 },{width});
 await p.route('**/world-catalog',r=>r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({schema:1,characters:[]})}));
 await p.goto((process.env.ASTRAL_TEST_ORIGIN || 'http://localhost:8764')+'/android-landscape.html');
 await p.locator('#launchEnter').tap({timeout:26000});
 await p.locator('#nav button[data-section="角色"]').tap();
 await p.frameLocator('#androidOfficialCatalog iframe').locator('#catalog-local').tap({timeout:12000});
 await p.locator('.acr-card[data-id=sample]').waitFor({timeout:12000});
 await p.waitForFunction(()=>!window.AstralTransition.isBusy());
 const inspect=()=>p.evaluate(()=>{
  const by=s=>document.querySelector(s);const r=s=>{const b=by(s).getBoundingClientRect();return {x:b.x,y:b.y,bottom:b.bottom,h:b.height,right:b.right,w:b.width}};
  const hit=s=>{const e=by(s),b=e.getBoundingClientRect();return [b.x+10,b.x+b.width/2,b.right-10].every(x=>[b.y+9,b.y+b.height/2,b.bottom-9].every(y=>e.contains(document.elementFromPoint(x,y))))};
  if(by('.acr-profile'))return {head:r('.acr-head'),body:r('.acr-profile-body'),visual:r('.acr-profile-visual'),portrait:r('.acr-portrait'),identity:r('.acr-identity'),chips:r('.acr-chips'),pane:r('.acr-detail-pane'),rail:r('.acr-tabs'),tabRect:r('.acr-tabs button:nth-child(2)'),tab:hit('.acr-tabs button:nth-child(2)'),fav:hit('.acr-detail-fav'),back:hit('.acr-head .acr-back')};
  return {head:r('.acr-head'),tools:r('.acr-tools'),tag:r('.acr-card-tags'),art:r('.acr-card-media'),caption:r('.acr-card-caption'),card:r('.acr-card'),count:document.querySelectorAll('.acr-card').length,nameFit:by('.acr-card-caption strong').scrollWidth<=by('.acr-card-caption strong').clientWidth+1,overpaint:getComputedStyle(by('.acr-card'),'::after').content,hit:hit('.acr-card')};
 });
 let m=await inspect(); console.log(width,"list",JSON.stringify(m));
 assert(m.tools.y>=m.head.bottom&&m.tag.bottom<=m.art.y&&m.art.bottom<=m.caption.y&&m.caption.bottom<=m.card.bottom&&m.nameFit&&m.hit&&m.overpaint==='none');
 if(width===740){assert.equal(m.count,12);await p.getByRole('button',{name:'下一页',exact:true}).tap();assert.equal(await p.locator('.acr-card').count(),1);await p.getByRole('button',{name:'上一页',exact:true}).tap()}
 await p.locator('.acr-card[data-id=sample]').tap();
 await p.getByRole('tab',{name:'详情',exact:true}).waitFor();
 m=await inspect();console.log(width,'detail',JSON.stringify(m));
 assert(m.body.y>=m.head.bottom&&m.rail.bottom<=m.pane.y+1&&m.visual.right<=m.pane.x&&m.identity.right<=m.visual.right+1&&m.portrait.y>=m.visual.y&&m.portrait.bottom<=m.visual.bottom+1&&m.tab&&m.fav&&m.back);
 assert(await p.locator(".acr-stat-grid").evaluate(e=>e.getBoundingClientRect().bottom<=e.closest(".acr-detail-pane").getBoundingClientRect().bottom+1),"all five primary stats must fit");
 await p.getByRole('button',{name:'进阶属性',exact:true}).tap();await p.locator('.acr-detail-pane h3').filter({hasText:'进阶属性'}).waitFor();
 await p.locator('.acr-sub-back').tap();
 for(const n of ['技能','天赋','魔装','详情']){await p.getByRole('tab',{name:n,exact:true}).tap();assert.equal(await p.getByRole('tab',{name:n,exact:true}).getAttribute('aria-selected'),'true')}
 assert.equal(await p.locator('.acr-currency').count(),2);
 if(process.env.ASTRAL_QA_SCREENSHOTS){await p.waitForTimeout(580);await p.screenshot({path:process.env.ASTRAL_QA_SCREENSHOTS+'/profile191-'+width+'.png'}); }
 await p.getByRole('button',{name:'前往养成',exact:true}).tap();
 await p.locator('.acr-sub-back').tap();
 if(width===740){await p.getByRole('button',{name:'下一名角色'}).tap();await p.getByRole('button',{name:'上一名角色'}).tap();}
 await p.locator('.acr-head .acr-back').tap();await p.locator('.acr-card[data-id=sample]').waitFor();
 if(width===590){await p.locator('.acr-card[data-id=sample]').tap();const home=p.getByRole('button',{name:'返回大厅',exact:true}); assert(await home.locator('img').evaluate(async img=>{await img.decode();const b=img.getBoundingClientRect();return img.getAttribute('src')==='assets/suntrack-profile/home.png'&&img.naturalWidth===128&&b.width>=22})); await home.tap();await p.locator('#lobby:not([hidden])').waitFor();}
 assert.deepEqual(errors,[]);
 await p.close();
}}finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
