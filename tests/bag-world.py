"""Offline fixture. Confirm that catalog entries never award inventory or alter player records."""
from pathlib import Path
from urllib.parse import unquote,urlparse
from playwright.sync_api import sync_playwright
import json,os,re
catalog=json.loads(Path('assets/materials/materials.json').read_text())['materials']
# Load the full Android stylesheet cascade, including global button defaults.
source=re.sub(r'<script.*?</script>', '', Path('android-landscape.html').read_text().split('</head>')[0],flags=re.S)
source+='</head><body><section class="work abp-work" id="work"><header></header><div id="workspace"></div></section>'
for js in ['android-four-chrome','astral-materials','android-backpack','android-world-store','android-world-images','android-world-rich','android-world','android-data-management']:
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
    assert p.locator('.abp-filter-toggle').is_disabled()
    p.click('.abp-sort')
    assert p.locator('.abp-filter-panel').is_hidden()
    for w,h in [(640,360),(915,422),(1280,591)]:
        p.set_viewport_size(dict(width=w,height=h))
        assert p.locator('.abp-categories button').evaluate_all("""buttons=>buttons.length===6 && buttons.every(b=>{
            const base=getComputedStyle(b),plate=getComputedStyle(b,'::before');
            return base.backgroundImage==='none' && base.backgroundColor==='rgba(0, 0, 0, 0)' &&
                base.boxShadow==='none' && base.borderTopWidth==='0px' && plate.backgroundImage.startsWith('linear-gradient')
        })""")
        assert p.locator('.abp-summary button').evaluate_all("buttons=>buttons.every(b=>getComputedStyle(b).boxShadow==='none')")
    p.mouse.move(500,500)
    p.screenshot(path='bag-clean-empty.png')
    p.click('.abp-sort')
    p.evaluate("""()=>{rows=[{id:'001',amount:0},{id:'004',amount:7},{id:'005',amount:-1},{id:'007',amount:1.5},{id:'010',amount:'2'},{id:'999',amount:12}]}""")
    p.get_by_text('同步',exact=True).click()
    p.locator('.abp-qty').wait_for()
    assert p.locator('.abp-qty').all_text_contents()==['7']
    p.click('.abp-filter-toggle')
    assert p.locator('.abp-choose-quality').is_visible()
    p.locator('.abp-choose-quality').select_option('金✦✦✦✦✦')
    assert p.locator('.abp-filter-panel').is_hidden()
    p.get_by_text('前往养成  »').click()
    p.get_by_text('技能升级').wait_for()
    assert '其他项目' not in p.locator('dialog').inner_text()
    p.get_by_text('关闭',exact=True).click()
    p.click('.abp-filter-toggle')
    p.evaluate("rows=[]")
    p.get_by_text('同步',exact=True).click()
    p.get_by_text('背包暂无物品',exact=True).wait_for()
    assert not p.locator('.abp-hero-icon').count()
    assert p.locator('.abp-filter-panel').is_hidden()
    p.evaluate("""()=>{rows=Array.from({length:13},(_,i)=>({id:String(i+1).padStart(3,'0'),amount:i+1}))}""")
    p.get_by_text('同步',exact=True).click()
    p.locator('[title="最后的遗愿"]').click()
    p.wait_for_function("()=>Array.from(document.images).every(x=>x.complete)")
    p.screenshot(path='bag-owned.png')
    p.set_viewport_size(dict(width=1280,height=591))
    p.evaluate("""()=>{
      window.AstralMessage={notify(msg){window.message=msg},confirm:async()=>true};
      work.querySelector('header').innerHTML='<button class="astral-back-button"></button><strong id="heading">世界记录</strong>';
      AstralFourChrome.enhance(work.querySelector('header'),()=>{});
      AstralBackpack.unmount();workspace.replaceChildren();workspace.className='workspace-grid';work.className='work aw-full';
      const user={id:'abc',category:'物品记录',number:'1',title:'我的记录',body:'原文',summary:'',tags:'',createdAt:1,updatedAt:1};
      window.original=JSON.stringify({schema:1,revision:1,records:[user]});
      localStorage.setItem('astral_world_records_v1',original);AstralWorld.mount(workspace)
    }""")
    p.get_by_role('button',name='物品记录，14 条记录').click()
    for m in catalog:
        p.locator('.aw-list button').filter(has_text=m['name']+'编号　'+m['id']).click()
        p.locator('.aw-item-record h2').filter(has_text=m['name']).wait_for()
        content=p.locator('.aw-item-record').text_content()
        assert all(m[k].replace('\n','') in content for k in ('source','description','effect'))
        assert m['quality'][0]+'色' in content
        assert p.locator('.aw-quality img').count()==m['quality'].count('✦')
    p.locator('input[type=search]').fill('最后的遗愿')
    assert p.locator('.aw-list button').count()==1
    p.locator('.aw-list button').click()
    p.locator('input[type=search]').fill('')
    p.locator('.aw-item-hero > img').evaluate("x=>x.decode()")
    assert p.locator('.aw-item-hero > img').evaluate('e=>e.getBoundingClientRect().bottom<=innerHeight')
    p.screenshot(path='bag-record.png')
    assert p.evaluate("localStorage.getItem('astral_world_records_v1')===original")
    p.get_by_role('button',name='地理记录，0 条记录').click()
    p.locator('input[type=search]').fill('特级魔导书')
    assert p.locator('.aw-list button').count()==1
    p.locator('input[type=search]').fill('')
    p.get_by_role('button',name='物品记录，14 条记录').click()
    p.locator('.aw-list button').filter(has_text='特级魔导书').click()
    def check(view,selector):
        for width,height in [(800,360),(844,390),(960,540),(1280,591)]:
            p.set_viewport_size(dict(width=width,height=height))
            if os.getenv('RECORD_SHOTS'):
                p.screenshot(path=f'/tmp/{view}-{width}.png')
            fit='.aw-filter' if view=='world' else '.adm-detail'
            assert p.locator(fit).evaluate('e=>e.scrollHeight<=e.clientHeight+2'),(view,width,height)
            assert p.locator(selector).evaluate('e=>e.scrollWidth<=e.clientWidth+2'),(view,width)
    check('world','.aw-main')
    p.click('.aw-new')
    p.locator('.aw-fields input').nth(1).fill('星桥笔记')
    p.locator('.aw-rich-body').fill('测试正文')
    p.get_by_role('button',name='保存',exact=True).click()
    p.wait_for_function("window.message==='世界记录已保存'")
    assert p.evaluate("JSON.parse(localStorage.astral_world_records_v1).records.length===2")
    p.evaluate("""async()=>{
      AstralWorld.unmount();workspace.replaceChildren();workspace.className='workspace-grid';work.className='work adm-work';
      const list=await Promise.all(['斯蕾缇娅','菲莉娅','星羽','第四份档案'].map(async(name,i)=>{
        const x={name,id:'LOCAL-00'+(i+1),characterType:i===2?'companion':'general'};
        if(i<2){
          const blob=await (await fetch('assets/recruitment/startrack/avatar-'+(i?'felicia':'slaytia')+'.png')).blob();
          x.avatar=await new Promise(ok=>{const r=new FileReader();r.onload=()=>ok(r.result);r.readAsDataURL(blob)});
        }
        return x;
      }));
      window.archive={list,active:list[0].id};window.initial=JSON.stringify(archive);
      AstralDataManagement.mount(workspace,{read:()=>archive,leave(){}});
    }""")
    check('data','.adm-detail')
    p.get_by_role('button',name='下一页').click()
    assert 'LOCAL-004' in p.locator('.adm-details').inner_text()
    p.locator('.adm-tabs button').nth(2).click()
    assert 'LOCAL-003' in p.locator('.adm-details').inner_text()
    assert p.evaluate('JSON.stringify(archive)===initial')
    assert not errors,errors
    print('Inventory, scoped actions and 13 item records passed')
    b.close()
