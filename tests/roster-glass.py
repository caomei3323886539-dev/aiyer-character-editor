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
felicia_art='assets/character/official/CHR-900002/r1/'
felicia_manifest=[]
for kind in ['avatar','portrait']:
    path=felicia_art+kind+'.png'
    data=Path('resource-updates/292/1',path).read_bytes()
    felicia_manifest.append(dict(kind=kind,path=path,bytes=len(data),sha256=sha256(data).hexdigest()))
rows=[dict(schema_version=1,display_name='斯蕾缇娅' if i==1 else '菲莉娅' if i==2 else '角色'+str(i),role='输出',character_id=f'CHR-90000{i}',revision=1,element='空数',profile=dict(race='天翼族',rarity=5),asset_manifest=manifest if i==1 else felicia_manifest if i==2 else []) for i in range(1,10)]

def route(r):
    url=urlparse(r.request.url)
    hosted_prefix='/aiyer-character-editor/'+felicia_art
    if url.hostname=='caomei3323886539-dev.github.io' and url.path.startswith(hosted_prefix):
        name=url.path.removeprefix(hosted_prefix)
        if name in {'avatar.png','portrait.png'}:
            return r.fulfill(path=Path('resource-updates/292/1',felicia_art,name),
                             headers={'Access-Control-Allow-Origin':'https://appassets.androidplatform.net'})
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
    slaytia=p.locator('.rg-card[data-id="CHR-900001"] .rg-cover img')
    felicia=p.locator('.rg-card[data-id="CHR-900002"] .rg-cover img')
    felicia.wait_for()
    assert p.locator('.rg-card').count()==8
    for w,h in [(915,422),(1280,720),(1600,720)]:
        p.set_viewport_size(dict(width=w,height=h))
        assert slaytia.evaluate("e=>getComputedStyle(e).transform")=='none'
        assert felicia.evaluate("""e=>{
          const a=e.getBoundingClientRect(), b=e.parentElement.getBoundingClientRect();
          return a.width/b.width>1.50 && a.height/b.height>1.50 &&
            a.left<=b.left && a.right>=b.right && a.top<=b.top && Math.abs(a.bottom-b.bottom)<1 &&
            getComputedStyle(e.parentElement).overflow==='hidden' && e.naturalWidth===512;
        }""")
        assert p.evaluate("""()=>[...document.querySelectorAll('.rg-card,.rg-details,.rg-next,.rg-search')].every(x=>{
          const b=x.getBoundingClientRect();return b.left>=0&&b.top>=0&&b.right<=innerWidth+1&&b.bottom<=innerHeight+1&&b.height>20&&x.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))})""")
    p.click('.rg-next')
    assert p.locator('.rg-card').count()==1 and not p.locator('.rg-hero img').count()
    p.click('.rg-prev')
    p.locator('.rg-card[data-id="CHR-900002"]').click()
    assert p.text_content('.rg-name')=='菲莉娅'
    p.wait_for_selector('.rg-hero img')
    assert p.locator('.rg-hero img').evaluate("e=>getComputedStyle(e).transform")=='none'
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
