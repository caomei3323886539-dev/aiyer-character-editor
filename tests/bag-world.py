"""Offline fixture. Confirm that catalog entries never award inventory or alter player records."""
from pathlib import Path
from urllib.parse import unquote,urlparse
from playwright.sync_api import sync_playwright
import json,os
catalog=json.loads(Path('assets/materials/materials.json').read_text())['materials']
source='<!DOCTYPE html><meta charset=utf-8><style>*{box-sizing:border-box}body{margin:0}#workspace{height:100vh}#workspace.aw-world{display:grid;overflow:hidden}</style>'
for css in ['android-fonts','android-back-button','android-backpack','astral-system-ui','astral-sun-systems','android-four-chrome','android-world']:
    source+=f'<link rel="stylesheet" href="{css}.css">'
source+='<main class="work abp-work" id="work"><div id="workspace"></div></main>'
for js in ['android-four-chrome','astral-materials','android-backpack','android-world-store','android-world']:
    source+=f'<script src="{js}.js"></script>'
def route(r):
    name=unquote(urlparse(r.request.url).path).lstrip('/')
    if not name:return r.fulfill(body=source,content_type='text/html')
    if '..' not in name and Path(name).is_file():return r.fulfill(path=Path(name))
    r.abort()
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),args=['--no-sandbox'])
    p=b.new_page(viewport=dict(width=1280,height=591))
    errors=[]
    p.on('pageerror',lambda error:errors.append(str(error)))
    p.set_default_timeout(6000)
    p.route('**/*',route)
    p.goto('https://game.test/')
    p.evaluate("""()=>{
      window.rows=[];window.AstralWallet={subscribe:fn=>{fn({inmana:'128400',starstone:'12480'});return ()=>{}},open(){}};
      window.AstralAccountUI={state:()=>({account:{user_id:'fixture'}}),materialInventory:async()=>rows,
         materialActions:async()=>({enabled:true,actions:[{label:'技能升级',changes:{'004':-1}},{label:'其他项目',changes:{'003':-1}}],history:[]})};
      AstralBackpack.mount(workspace,{read:()=>({list:[]}),leave(){}});
    }""")
    p.get_by_text('背包暂无物品',exact=True).wait_for()
    assert not p.locator('button.abp-cell').count()
    p.evaluate("""()=>{rows=[{id:'001',amount:0},{id:'004',amount:7},{id:'005',amount:-1},{id:'007',amount:1.5},{id:'010',amount:'2'},{id:'999',amount:12}]}""")
    p.get_by_text('同步',exact=True).click()
    p.locator('.abp-qty').wait_for()
    assert p.locator('.abp-qty').all_text_contents()==['7']
    p.get_by_text('前往养成  »').click()
    p.get_by_text('技能升级').wait_for()
    assert '其他项目' not in p.locator('dialog').inner_text()
    p.get_by_text('关闭',exact=True).click()
    p.evaluate("rows=[]")
    p.get_by_text('同步',exact=True).click()
    p.get_by_text('背包暂无物品',exact=True).wait_for()
    assert not p.locator('.abp-hero-icon').count()
    p.evaluate("""()=>{rows=Array.from({length:13},(_,i)=>({id:String(i+1).padStart(3,'0'),amount:i+1}))}""")
    p.get_by_text('同步',exact=True).click()
    p.locator('[title="最后的遗愿"]').click()
    p.wait_for_function("()=>Array.from(document.images).every(x=>x.complete)")
    p.screenshot(path='bag-owned.png')
    p.evaluate("""()=>{
      AstralBackpack.unmount();workspace.replaceChildren();workspace.className='workspace-grid';work.className='work aw-full';
      const user={id:'abc',category:'物品记录',number:'1',title:'我的记录',body:'原文',summary:'',tags:'',createdAt:1,updatedAt:1};
      window.original=JSON.stringify({schema:1,revision:1,records:[user]});
      localStorage.setItem('astral_world_records_v1',original);AstralWorld.mount(workspace)
    }""")
    p.get_by_role('button',name='物品记录，14 条记录').click()
    for m in catalog:
        p.locator('.aw-list button').filter(has_text=m['id']+' · '+m['name']).click()
        p.locator('.aw-item-record h2').filter(has_text=m['name']).wait_for()
        content=p.locator('.aw-item-record').text_content()
        assert all(m[k].replace('\n','') in content for k in ('source','description','effect','quality'))
    p.locator('input[type=search]').fill('最后的遗愿')
    assert p.locator('.aw-list button').count()==1
    p.locator('.aw-list button').click()
    p.locator('input[type=search]').fill('')
    p.locator('.aw-item-record img').evaluate("x=>x.decode()")
    assert p.locator('.aw-item-record img').evaluate('e=>e.getBoundingClientRect().bottom<=innerHeight')
    p.screenshot(path='bag-record.png')
    assert p.evaluate("localStorage.getItem('astral_world_records_v1')===original")
    assert not errors,errors
    print('Inventory, scoped actions and 13 item records passed')
    b.close()
