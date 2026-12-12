from playwright.sync_api import sync_playwright
import os,json,threading,http.server,functools
class Server(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def do_GET(self):
  if self.path=='/':self.path='/test.html'
  return super().do_GET()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
 for folder in ['.']:
  html='<!DOCTYPE html><style>*{box-sizing:border-box}body{margin:0}button{font-family:inherit}</style>'+''.join('<link rel="stylesheet" href="'+f+'.css">' for f in (['astral-system-ui','astral-sun-systems','android-backpack','android-four-chrome']))+'<main id="work" class="work abp-work"><div id="workspace"></div></main><script src="astral-materials.js"></script><script src="android-backpack.js"></script>'
  open(folder+'/test.html','w').write(html)
  server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Server,directory=folder))
  threading.Thread(target=server.serve_forever,daemon=True).start()
  page=b.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.set_default_timeout(5000)
  page.goto('http://127.0.0.1:%d/'%server.server_port)
  page.add_script_tag(path='android-four-chrome.js')
  page.evaluate("""()=>{
    window.user='u';window.executed=0;window.AstralAccountUI={state:()=>({account:user?{user_id:user}:null}),materialInventory:async()=>Array.from({length:13},(_,i)=>({id:String(i+1).padStart(3,'0'),amount:i})),materialActions:async()=>({enabled:true,actions:[{id:'A',label:'领取测试',changes:{'001':4}},{id:'B',label:'升级测试',changes:{'001':-1}}],history:[]}),materialExecute:async()=>{executed++}};
    AstralBackpack.mount(document.querySelector('#workspace'),{read:()=>({list:[{name:'a',backpack:{items:[{name:'私人',qty:'222'}]}}]}),leave:()=>{}})
  }""")
  page.wait_for_selector('.abp-qty',timeout=3500)
  assert page.locator('.abp-qty').count()==13
  assert '0' in page.locator('.abp-qty').all_text_contents()
  for w,h in [(640,360),(800,360),(960,540),(1280,720),(1600,720),(1920,1080)]:
   page.set_viewport_size({'width':w,'height':h})
   assert page.evaluate("""()=>[...document.querySelectorAll('.ami-btn,.ami-status')].every(el=>{let r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&r.top>=0})"""),(w,h,folder)
   page.screenshot(path='ami-'+str(w)+'.png')
  if page.locator('.ami-btn').count():
   page.get_by_text('本地档案',exact=True).click();assert '222' in page.locator('.abp-qty').all_text_contents()
   page.get_by_text('账号材料',exact=True).click();page.wait_for_selector('.abp-qty');assert '222' not in page.locator('.abp-qty').all_text_contents()
  page.get_by_text('收支',exact=True).click();page.get_by_text('确认消耗',exact=True).click()
  assert page.evaluate('executed')==0
  page.get_by_text('再次点击确认',exact=True).click();assert page.evaluate('executed')==1
  page.evaluate("user=null;window.dispatchEvent(new Event('astral-account-change'))")
  assert page.locator('.abp-qty').count()==0
  page.evaluate("user='B';window.dispatchEvent(new Event('astral-account-change'))")
  page.wait_for_selector('.abp-qty')
  page.evaluate("window.dispatchEvent(new Event('offline'))");assert page.locator('.abp-qty').count()==0
  page.evaluate('AstralBackpack.unmount()');page.close();server.shutdown()
  print(folder,errors);assert not errors
 b.close()
