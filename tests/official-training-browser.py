from pathlib import Path
from urllib.parse import urlparse,unquote
from playwright.sync_api import sync_playwright
import json, os, subprocess
catalog, world, _ = json.loads(subprocess.check_output(
    ['node','-e', "console.log(JSON.stringify(require('./tests/official-training-fixture.cjs')()))"],
    text=True))
art='assets/character/official/CHR-900001/r1/'
def route(r):
 u=urlparse(r.request.url)
 if u.hostname!='appassets.androidplatform.net':return r.abort()
 f=unquote(u.path).lstrip('/')
 if '..' in f:return r.abort()
 p=Path('resource-updates/231/2',f) if f.startswith(art) else Path(f)
 if p.is_file():return r.fulfill(path=p)
 r.abort()
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
 page=browser.new_page(viewport={'width':2048,'height':946},reduced_motion='reduce')
 page.route('**/*',route)
 errors=[]
 page.on('pageerror',lambda err: errors.append(str(err)))
 page.set_default_timeout(7500)
 page.goto('https://appassets.androidplatform.net/android-landscape.html')
 page.evaluate("""([catalog,world])=>{
  window.testAccount='owner-a';
  window.AstralAccountUI={state:()=>({account:window.testAccount?{user_id:window.testAccount}:null}),
    readOfficialTraining:async()=>({state:window.testAccount?'ready':'guest',roster:AstralOfficialTraining.load(catalog,world,window.testAccount?[{character_id:'CHR-900001',level:5,breakthrough:0}]:[])})};
  for (const d of document.querySelectorAll('dialog[open]'))d.close();
  document.querySelector('#launchTitle').hidden=true;
  document.querySelector('#lobby').hidden=true;
  document.querySelector('#work').hidden=false;
  document.querySelector('#nav').hidden=true;
  history.replaceState({workspace:'讨伐'},'','#讨伐');
  AstralHuntStages.mount(document.querySelector('#workspace'),{work:document.querySelector('#work'),heading:document.querySelector('#heading'),backButton:document.querySelector('#back'),returnsToTerminal:()=>false,read:()=>[{name:'不该出现的导入档案'}]});
 }""",[catalog,world])
 page.get_by_role('button',name='进入 星桥演练').click()
 page.get_by_role('button',name='选择出战角色',exact=False).click()
 page.locator('.aht-role-name').get_by_text('斯蕾缇娅').click()
 assert page.get_by_text('不该出现的导入档案').count()==0
 page.locator('.aht-launch').click()
 page.locator('.apb-actions button:not([disabled])').first.wait_for()
 names=[x.split('\n')[0] for x in page.locator('.apb-actions button:not([disabled])').all_inner_texts()]
 assert names==[x['name'] for x in world[0]['battle_config']['skills']],names
 page.locator('.apb-card.ally .apb-portrait:not([hidden])').wait_for()
 for w,h in [(2048,946),(915,422),(800,360),(1280,720)]:
  page.set_viewport_size({'width':w,'height':h})
  boxes=page.locator('.apb-card .apb-visual').evaluate_all('(a)=>a.map(x=>[x.getBoundingClientRect().top,x.getBoundingClientRect().height])')
  assert abs(boxes[0][0]-boxes[1][0])<1 and abs(boxes[0][1]-boxes[1][1])<1,(w,h,boxes)
  assert boxes[0][1]>55,(w,h,boxes)
  print(w,h,boxes)
 page.locator('.apb-actions button').nth(2).click()
 page.wait_for_function("document.querySelector('.apb-card.ally .apb-unit-status').textContent.includes('18%')")
 page.wait_for_function("document.querySelector('.apb-active').textContent==='我方行动'")
 
 boxes=page.locator('.apb-card .apb-visual').evaluate_all('(a)=>a.map(x=>x.getBoundingClientRect().height)')
 print('post-buff heights',boxes)
 assert abs(boxes[0]-boxes[1])<1,boxes
 page.evaluate("window.testAccount=null;dispatchEvent(new Event('astral-account-change'))")
 page.get_by_role('button',name='进入 星桥演练').wait_for()
 assert page.locator('.apb-actions').count()==0
 assert not errors, errors
 print('official route, four buttons, real skill and account change verified')
