const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,args:['--no-sandbox']});
try{
const context=await b.newContext({viewport:{width:740,height:312},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
const p=await context.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
let vault=null,posts=0,rotation=0,mode='online';
const uid='00000000-0000-4000-8000-000000000001';
await context.exposeBinding('fakeVault',(_,q)=>{
 if(q.op==='read')return vault;
 if(q.op==='save')vault={uid:q.uid,refresh:q.refresh};
 if(q.op==='clear')vault=null;
 return null;
});
await context.addInitScript(()=>{
 const bridge={postMessage(raw){const q=JSON.parse(raw);window.fakeVault(q).then(v=>bridge.onmessage({data:JSON.stringify({ok:true,id:q.id,value:v})}));}};
 window.AstralSessionVault=bridge;
});
await p.route('https://pzpqkcaqqkkglvbatosc.supabase.co/**',async route=>{
 const req=route.request(),url=new URL(req.url());const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':'apikey, authorization, content-type, accept'};
 if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
 if(url.pathname.endsWith('/auth/v1/token')){
  if(mode==='offline')return route.abort('failed');
  if(url.search.includes('password')){posts++;assert.equal(req.postDataJSON().password,'fixture-only');}
  else {assert.equal(req.postDataJSON().refresh_token,vault?.refresh);}
  return route.fulfill({json:{access_token:'fixture-access',refresh_token:'fixture-refresh-'+(++rotation),expires_in:3600},headers});
 }
 if(url.pathname.endsWith('/v1/account'))return route.fulfill({json:{account:{user_id:uid,uid:10000001,nickname:'蓝星访客',authority:'player',status:'active'}},headers});
 if(url.pathname.endsWith('/auth/v1/logout'))return route.fulfill({status:204,headers});
 return route.fulfill({status:404,json:{},headers});
});
const url=(process.env.ASTRAL_TEST_ORIGIN||'http://localhost:8775')+'/android-landscape.html';
const account=p.locator('.astral-account-dialog[open]');
await p.goto(url);await account.waitFor({timeout:30000});assert(await p.locator('#launchTitle[data-phase=ready]').isVisible());assert.equal(await p.locator('#astralLoading').count(),0);
await account.getByLabel('邮箱').fill('fixture@example.invalid');await account.getByLabel('密码',{exact:true}).fill('fixture-only');
await account.locator('button[type="submit"]').tap();await account.waitFor({state:'hidden'});
assert.equal(posts,1);assert.deepEqual(vault,{uid,refresh:'fixture-refresh-1'});
await p.reload();
await p.getByRole('button',{name:'打开账号，当前已登录',exact:true}).waitFor({timeout:30000});assert.equal(posts,1);assert.equal(vault.refresh,'fixture-refresh-2');
await p.locator('#launchEnter').tap();await p.waitForFunction(()=>!document.querySelector('#launchTitle'));
assert.equal(await p.locator('.at-name').textContent(),'蓝星访客');
await p.reload();await p.getByRole('button',{name:'打开账号，当前已登录',exact:true}).tap({timeout:30000});
await account.getByRole('button',{name:'退出登录',exact:true}).tap();await account.getByText('已退出登录。').waitFor();
assert.equal(vault,null);assert.equal(await account.locator('input[type="password"]').count(),1);
assert.equal(await p.locator('#launchTitle .aa-title-entry').textContent(),'账号');
await account.getByRole('button',{name:'游客进入',exact:true}).tap();
await p.waitForFunction(()=>!document.querySelector('#launchTitle'));assert.equal(await p.locator('.at-name').textContent(),'访客');
vault={uid,refresh:'fixture-offline'};mode='offline';
await p.reload();await account.getByText('暂时无法联网确认上次登录。可先游客进入，凭证保留。').waitFor({timeout:30000});
assert.equal(vault.refresh,'fixture-offline');
assert.deepEqual(errors,[]);
console.log('title automatic first login; cold-start auto-login; logout; guest entry; offline credential retained');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
