"""Check archive category aliases and ability tabs on landscape screens."""
from pathlib import Path
from urllib.parse import unquote,urlparse
from playwright.sync_api import sync_playwright
import json,os,re
catalog=json.loads(Path('assets/materials/materials.json').read_text())['materials']
# Load the full Android stylesheet cascade, including global button defaults.
source=re.sub(r'<script.*?</script>', '', Path('android-landscape.html').read_text().split('</head>')[0],flags=re.S)
source+='</head><body><section class="work awr-work" id="work"><header></header><div id="workspace"></div></section>'
for js in ['android-four-chrome','astral-system-ui','android-weapon-roster']:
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
      const types=['单手剑','巨剑','长枪','长弓','魔导书','法杖','法器','大剑','未知'];
      const weapons=types.map((type,i)=>({type,name:'档案'+i,stars:5,level:90-i,element:'光',attack:123,elementDamage:5,inherentEffect:'固有说明',resonanceEffect:'共鸣说明'}));
      AstralWeaponRoster.mount(document.querySelector('#workspace'),{read:()=>[{name:'角色',equipment:{weapons}}],leave(){}});
    }""")
    tabs=p.locator('.awr-controls .asu-tab')
    assert tabs.all_text_contents()==['全部','单手剑','大剑','长柄','弓','魔法器']
    assert p.locator(".awr-title").evaluate("t=>getComputedStyle(t).backgroundImage==='none'")
    for width,height in [(1280,591),(844,390),(960,540)]:
        p.set_viewport_size(dict(width=width,height=height))
        for i,n in enumerate([9,1,2,1,1,3]):
            tabs.nth(i).click()
            assert p.locator('.awr-card').count()==n
            assert p.locator('.awr-hero').bounding_box()['width']>100
            assert p.locator(".awr-hero .awr-art").evaluate("img=>img.clientHeight>2*parseFloat(getComputedStyle(img).paddingTop)")
        p.get_by_text('共鸣效果',exact=True).click()
        assert p.locator('.awr-description').inner_text()=='共鸣说明'
    assert not errors,errors
