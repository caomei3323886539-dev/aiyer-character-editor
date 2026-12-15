"""Check the three-slot hunt flow with mobile touch input."""
from pathlib import Path
from urllib.parse import urlparse,unquote
from playwright.sync_api import sync_playwright
import os,re

head=re.sub(r'<script.*?</script>', '', Path('android-landscape.html').read_text().split('</head>')[0],flags=re.S)
head+="".join(re.findall(r'<link rel="stylesheet"[^>]*>',Path("android-landscape.html").read_text().split("</head>")[1]))
doc=head+'</head><body><section class="work apb-work" id="work"><header><button class="astral-back-button" id="back"></button><strong id="heading"></strong></header><div id="workspace"></div></section>'
def route(r):
    path=unquote(urlparse(r.request.url).path).lstrip('/')
    if not path:return r.fulfill(body=doc,content_type='text/html')
    if '..' not in path and Path(path).is_file():return r.fulfill(path=Path(path))
    r.abort()
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),args=['--no-sandbox'])
    page=browser.new_page(viewport=dict(width=1280,height=591),has_touch=True,reduced_motion='reduce')
    page.set_default_timeout(4500)
    page.route('**/*',route)
    page.goto('https://game.test/')
    for name in ['combat-cycle-v5','combat-adapter-v52','astral-portrait-elements','astral-portrait-synergy','astral-portrait-skills','astral-portrait-combat','astral-portrait-team','astral-portrait-vfx','astral-battle-cinematic','astral-hunt-progress','android-portrait-battle','android-four-chrome','android-hunt-team','android-hunt-stages']:
        page.add_script_tag(path=name+'.js')
    import base64
    portrait=Path('resource-updates/231/2/assets/character/official/CHR-900001/r1/portrait.png')
    page.evaluate("""art=>{
      const roster=['斯蕾缇娅','队员二','队员三','队员四'].map((name,i)=>({id:String(i),name,level:26,rarity:5,role:'输出',portrait:art,element:'空数',skills:['空·置换','空·传送','空·魔枪','空·天击'].map(name=>({name}))}));
      window.aiyerSettlement350={snapshot:()=>({base:{hp:903,mp:1026,attack:900,defense:100,speed:220}})};
      window.AstralHuntLoading={mount(root,opt){setTimeout(opt.complete,10)}};
      window.addEventListener('popstate',e=>AstralHuntStages.sync(e.state));
      AstralFourChrome.enhance(work.querySelector('header'),()=>{});
      AstralHuntStages.mount(workspace,{work,heading,backButton:back,returnsToTerminal:()=>false,read:()=>roster});
    }""",'data:image/png;base64,'+base64.b64encode(portrait.read_bytes()).decode())
    def check(name):
        for w,h in [(844,390),(800,360),(960,540),(1280,591)]:
            page.set_viewport_size(dict(width=w,height=h))
            if os.getenv('HUNT_SHOTS'):
                page.screenshot(path=f'/tmp/hunt-{name}-{w}.png')
            assert page.locator('#workspace').evaluate('e=>e.scrollHeight<=e.clientHeight+2'),(name,w)
    check('map')
    page.locator('.ahs-node').first.tap()
    check('intel')
    page.locator('.ahi-primary').tap()
    cards=page.locator('.aht-card')
    assert cards.count()==3
    for i in range(3):
        cards.nth(i).tap()
        page.locator('.aht-pick').nth(i).tap()
        if i==0:check('team')
    assert page.locator('.aht-count strong').inner_text()=='3 / 3'
    page.locator('.aht-launch').tap()
    page.wait_for_selector('.apb-party-member')
    assert page.locator('.apb-party-member').count()==3
    check('battle')
    page.locator('.apb-actions button').first.tap()
    page.wait_for_function("document.querySelector('.apb-turn').textContent!=='行动 0'")
    browser.close()
