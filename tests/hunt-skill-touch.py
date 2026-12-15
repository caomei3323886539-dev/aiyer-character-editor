"""Touch all four commands from fresh 01-01 party encounters with a legacy archive."""
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
import os,re

head=re.sub(r'<script.*?</script>', '', Path('android-landscape.html').read_text().split('</head>')[0],flags=re.S)
doc=head+'</head><body><div class="work"><div id="workspace"></div></div>'
def route(r):
    path=urlparse(r.request.url).path.lstrip('/')
    if not path:return r.fulfill(body=doc,content_type='text/html')
    if '..' not in path and Path(path).is_file():return r.fulfill(path=Path(path))
    r.abort()
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),args=['--no-sandbox'])
    page=browser.new_page(viewport=dict(width=1280,height=591),has_touch=True,reduced_motion='reduce')
    page.set_default_timeout(4500)
    page.route('**/*',route)
    page.goto('https://game.test/')
    for name in ['combat-cycle-v5','combat-adapter-v52','astral-portrait-elements','astral-portrait-synergy','astral-portrait-skills','astral-portrait-combat','astral-portrait-team','astral-portrait-vfx','astral-battle-cinematic','astral-hunt-progress','android-portrait-battle']:
        page.add_script_tag(path=name+'.js')
    page.evaluate("""()=>{
      const c={id:'legacy',name:'斯蕾缇娅',element:'空数',skills:['空·置换','空·传送','空·魔枪','空·天击'].map(name=>({name}))};
      const stage=AstralHuntProgress.find('01-01');
      window.aiyerSettlement350={snapshot:()=>({base:{hp:903,mp:1026,attack:900,defense:100,speed:220}})};
      window.enter=()=>AstralPortraitBattle.mount(document.querySelector('#workspace'),{
        read:()=>[c],leave(){},initialRole:'0',partyMode:true,lockRole:true,stageTitle:stage.title,encounter:stage
      });
    }""")
    for i in range(4):
        page.evaluate('enter()')
        buttons=page.locator('.apb-actions button')
        buttons.nth(i).tap()
        page.wait_for_function("document.querySelector('.apb-turn').textContent!=='行动 0'")
        assert page.locator('.apb-meter.hp progress').last.evaluate('e=>e.value<e.max')
    page.evaluate('enter()')
    buttons.nth(1).tap()
    page.wait_for_function("document.querySelector('.apb-actions button:not(:disabled)') && document.querySelector('.apb-turn').textContent!=='行动 0'")
    assert buttons.nth(1).is_disabled()
    for _ in range(2):
        turn=page.locator('.apb-turn').inner_text()
        buttons.first.tap()
        page.wait_for_function("old=>document.querySelector('.apb-turn').textContent!==old",arg=turn)
    buttons.nth(1).tap()
    page.wait_for_function("document.querySelector('.apb-actions button:nth-child(2) small').textContent.includes('冷却')")
    browser.close()
