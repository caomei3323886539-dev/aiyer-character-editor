"""Real roster and storage, disposable browser origin. No network or account writes."""
import json,os,re
from pathlib import Path
from urllib.parse import urlparse,unquote
from playwright.sync_api import sync_playwright
key='aiyer_character_editor_v2'
gear=dict(name='星锋',mainValue=108,crestAffixes300=[dict(key=k,value=2) for k in ('hp','defense','attack','speed')])
hero=dict(id='x',name='旅者',level=12,rarity=5,growth=dict(stage=8),
          skills=[dict(name='普攻',level=9)],combat=dict(talents=[dict(name='回响',stones=4)]),
          equipment=dict(magicGear=dict(items=dict(attack=gear))),
          inventory={'最后的遗愿':4,'因玛那':9000,'旅者心魂石':6,'指定徽章':2,'中级魔导书':1})
html=Path('android-landscape.html').read_text()
doc='<meta charset="utf-8">'+''.join(re.findall(r'<link[^>]+stylesheet[^>]*>',html))+'<div id="root"></div>'
for name in ['archive-store','astral-character-protocol','magic-settlement-v340','astral-equipment-art','astral-equipment-studio','astral-equipment-generator','character-player','android-character-roster']:
    doc+=f'<script src="{name}.js"></script>'
def route(r):
    path=unquote(urlparse(r.request.url).path).lstrip('/')
    if path=='test':return r.fulfill(content_type='text/html',body=doc)
    if '..' not in path and Path(path).is_file():return r.fulfill(path=Path(path))
    r.abort()
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/chromium'),args=['--no-sandbox'])
    p=browser.new_page(viewport={'width':1280,'height':591})
    p.set_default_timeout(3000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.route('**/*',route)
    p.goto('https://appassets.androidplatform.net/test')
    p.evaluate('([k,v])=>localStorage.setItem(k,v)',[key,json.dumps(dict(list=[hero]))])
    def mount():
        p.evaluate("""()=>{history.replaceState({workspace:'角色',character:'x'},'');
        AstralCharacterRoster.mount(document.querySelector('#root'),{read:()=>AstralArchiveStore.read().list})}""")
    def current():return json.loads(p.evaluate('k=>localStorage.getItem(k)',key))['list'][0]
    def click(s):p.get_by_role('button',name=s,exact=True).first.click()
    def tab(s):p.get_by_role('tab',name=s,exact=True).click()
    mount()
    tab('养成')
    click('使用魔导书')
    assert current()['level']==12 and current()['growth']['xp']==8000
    tab('技能')
    click('升级技能')
    assert current()['skills'][0]['level']==10 and current()['inventory']['因玛那']==0
    tab('天赋')
    icon=p.locator('.cp-choice img.cp-talent-icon')
    def expect_talent(state, gray):
        assert icon.get_attribute('data-talent-state')==state
        assert icon.get_attribute('src')=='assets/character-roster-v1/talent-star-crystal.png'
        assert icon.evaluate("(im)=>getComputedStyle(im).filter")==gray
        p.wait_for_function("document.querySelector('.cp-talent-icon')?.naturalWidth > 0")
    expect_talent('inactive','grayscale(1)')
    click('消耗 6 枚激活')
    assert current()['combat']['talents'][0]['active']
    expect_talent('active','none')
    p.reload()
    mount()
    tab('天赋')
    expect_talent('active','none')
    # Public definitions/ownership alone are not proof of talent activation.
    p.evaluate("""()=>{const node=document.createElement('div');document.body.append(node);
    AstralCharacterPlayer.show(node,{owned:true,talents:[{name:'公开天赋'}]},'talent',0,()=>{});}""")
    assert p.locator('.cp-talent-icon[data-talent-state=unavailable]').evaluate("(im)=>getComputedStyle(im).filter")=='grayscale(1)'
    assert p.locator('.cp-talent-icon[data-talent-state=unavailable]').get_attribute('alt')=='激活状态未同步'
    tab('魔装')
    click('锁定')
    click('锁定')
    assert p.locator('.cp-grid button:disabled').count()==2
    click('重铸')
    click('重铸')
    assert current()['inventory']['指定徽章']==0
    assert current()['equipment']['magicGear']['items']['attack']['crestAffixes300'][:2]==gear['crestAffixes300'][:2]
    click('卸下魔装')
    p.reload()
    mount()
    tab('魔装')
    click('装备魔装')
    assert current()['equipment']['magicGear']['items']['attack']['equipped']
    assert not errors,errors
    if os.getenv('SHOT'):p.screenshot(path=os.environ['SHOT'])
    candidate=dict(hero,level=10,growth=dict(stage=0,xp=6270),inventory={'因玛那':8000,'新翠之愿':5})
    p.evaluate('([k,v])=>localStorage.setItem(k,v)',[key,json.dumps(dict(list=[candidate]))])
    mount()
    tab('养成')
    click('突破')
    saved=current()
    assert saved['growth']['stage']==1 and saved['level']==11 and saved['growth']['xp']==0
    assert saved['inventory']=={'因玛那':0,'新翠之愿':0}
    browser.close()
