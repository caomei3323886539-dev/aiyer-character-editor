"""Check the real official catalog document with local, offline account fixtures."""
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlparse, unquote
import json, os
from playwright.sync_api import sync_playwright

art='assets/character/official/CHR-900001/r1/'
manifest=[]
for kind in ['avatar','portrait']:
    path=art+kind+'.png'
    data=Path('resource-updates/231/2',path).read_bytes()
    manifest.append(dict(kind=kind,path=path,bytes=len(data),sha256=sha256(data).hexdigest()))
rows=[dict(schema_version=1,display_name='斯蕾缇娅' if i==1 else '角色'+str(i),role='输出',character_id=f'CHR-90000{i}',revision=1,element='空数',profile=dict(race='天翼族',rarity=5),asset_manifest=manifest if i==1 else []) for i in range(1,10)]

def route(r):
    url=urlparse(r.request.url)
    if url.hostname!='appassets.androidplatform.net': return r.abort()
    f=unquote(url.path).lstrip('/')
    if '..' in f:return r.abort()
    if f=='astral-account-client.js':
        return r.fulfill(content_type='text/javascript',body='window.AstralAccountClient={create:()=>({worldCatalog:async()=>'+json.dumps(rows)+'})}')
    path=Path('resource-updates/231/2',f) if f.startswith(art) else Path(f)
    if path.is_file():return r.fulfill(path=path)
    r.abort()

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    p=browser.new_page()
    p.set_default_timeout(7000)
    p.on('pageerror',lambda err:print('error',err))
    p.route('**/*',route)
    p.goto('https://appassets.androidplatform.net/astral-official-catalog.html')
    p.wait_for_selector('.rg-hero img')
    p.wait_for_selector('.rg-cover img')
    assert p.locator('.rg-card').count()==8
    for w,h in [(915,422),(1280,720),(1600,720)]:
        p.set_viewport_size(dict(width=w,height=h))
        assert p.evaluate("""()=>[...document.querySelectorAll('.rg-card,.rg-details,.rg-next,.rg-search')].every(x=>{
          const b=x.getBoundingClientRect();return b.left>=0&&b.top>=0&&b.right<=innerWidth+1&&b.bottom<=innerHeight+1&&b.height>20&&x.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))})""")
    p.click('.rg-next')
    assert p.locator('.rg-card').count()==1 and not p.locator('.rg-hero img').count()
    p.click('.rg-prev')
    p.locator('.rg-card').nth(1).click()
    assert p.inner_text('.rg-name')=='角色2'
    p.fill('.rg-search','斯蕾')
    p.click('.rg-pin')
    p.click('.rg-fav')
    p.fill('.rg-search','')
    assert p.locator('.rg-card').count()==1
    p.click('.rg-filter')
    p.locator('.rg-popup select').first.select_option('输出')
    p.click('.rg-sort')
    p.click('.rg-details')
    p.wait_for_selector('.character-detail')
    p.click('#catalog-back')
    p.wait_for_selector('.rg-hero img')
    browser.close()
