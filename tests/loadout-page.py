"""Verify local loadout, training and recruitment layouts."""
from pathlib import Path
from urllib.parse import unquote,urlparse
from playwright.sync_api import sync_playwright
import os,re
# Load the full Android stylesheet cascade, including global button defaults.
source=re.sub(r'<script.*?</script>', '', Path('android-landscape.html').read_text().split('</head>')[0],flags=re.S)
source+='</head><body><section class="work awr-work" id="work"><header></header><div id="workspace"></div></section>'
for js in ['android-four-chrome','astral-system-ui','archive-store','android-loadout','android-contract-box','android-weapon-roster','character-settlement']:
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
      const equipment={contract:{name:'星羽',element:'光',hp:320,attack:56,defense:52,magicAttack:72,magicDefense:61,speed:74,level:13,meetingPlace:'星界'},exclusive:{name:'星翼',level:12,attack:150},weapons:[{name:'流星',level:6,attack:77}],inventory:{currency:100},progression46:{weapon:{level:12,currencyPerLevel:10}}};
      localStorage.setItem('aiyer_character_editor_v2',JSON.stringify({list:[{id:'one',name:'旅者',equipment}]}));
      window.read=()=>AstralArchiveStore.read().list;
      window.mount=pet=>{
        work.className='work '+(pet?'acb-work':'awr-work');
        workspace.className='';workspace.replaceChildren();
        (pet?AstralContractBox:AstralWeaponRoster).mount(workspace,{read,leave(){}});
      };mount(true)
    }""")
    def click(t):
        p.get_by_role('button',name=t,exact=True).click()
    def eq():
        return p.evaluate('read()[0].equipment')
    assert p.locator('.acb-six strong').all_text_contents()==['320','56','52','72','61','74']
    click('出战')
    assert eq()['ownerContractBonus2128']['attack']==22
    click('培养')
    click('确认培养')
    assert eq()['contract']['level']==14
    click('休息')
    assert eq()['ownerContractBonus2128']['hp']==0
    click('契约档案　›')
    p.locator('.archive-entry').first.click()
    for width,height in [(844,390),(960,540),(1280,591)]:
        p.set_viewport_size(dict(width=width,height=height))
        for pet in [False,True]:
            p.evaluate('mount',pet)
            for button in p.locator('.loadout-actions button').all():
                box=button.bounding_box()
                assert box['y']+box['height']<=height+1,box
    p.evaluate('mount(false)')
    click('卸下')
    assert not eq()['exclusive']['equipped']
    click('装备')
    click('培养')
    click('取消')
    assert eq()['inventory']['currency']==100
    click('培养')
    click('确认培养')
    assert eq()['inventory']['currency']==90
    p.locator('.awr-card').nth(1).click()
    click('装备')
    assert p.evaluate('AstralLoadout.current(read()[0].equipment).attack')==77
    click('培养')
    p.evaluate("localStorage.setItem('aiyer_character_editor_v2',JSON.stringify({list:read(),active:'one'}))")
    click('确认培养')
    assert '档案已变化' in p.locator('dialog[open]').inner_text()
    assert eq()['weapons'][0]['level']==6
    click('关闭')
    p.goto('https://game.test/astral-recruit.html')
    for tab in p.locator('[role=tab]').all():
        tab.click()
        box=p.locator('#hero').bounding_box()
        assert box['x']>640 and box['y']>295
    assert not errors,errors
