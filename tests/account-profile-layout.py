"""Exercise the shipped profile component and artwork with isolated account fixtures."""
import os
from pathlib import Path
from urllib.parse import unquote, urlsplit
from playwright.sync_api import expect, sync_playwright

root = Path.cwd()
art = Path(os.getenv('ASTRAL_PROFILE_ASSETS', root))
host = 'https://appassets.androidplatform.net'
markup = """<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<style>html,body{margin:0;font:16px system-ui}*,*::before,*::after{box-sizing:border-box}</style>
<link rel="stylesheet" href="android-design-tokens.css">
<link rel="stylesheet" href="android-fonts.css">
<link rel="stylesheet" href="android-back-button.css">
<link rel="stylesheet" href="android-four-chrome.css">
<link rel="stylesheet" href="android-lobby-orbit.css">
<link rel="stylesheet" href="android-account-profile.css">
<div id="lobby"><div class="top"><button id="settings" type="button">设置</button></div></div>
<img id="bg" hidden src="assets/lobby-orbit/terrace-day.webp">
<img id="portrait" alt="" src="assets/recruitment/startrack/avatar-slaytia.png">
<script>
window.owner='account-a';window.claims=0;window.slaytiaRevision=2;
window.AstralAccountUI={
 state:()=>({account:owner ? {user_id:owner,uid:10000001,nickname:'弥亚mia'}:null}),
 accountLevel:async(action)=>{if(action==='claim')claims++;return {level:14,xp:500,levelStartXp:0,nextLevelXp:1000,rewardClaims:[]}}
};
window.AstralPlayerRoster={load:async()=>({state:'ready',roster:owner==='account-a'?[
 {id:'CHR-900001',revision:window.slaytiaRevision,name:'斯蕾缇娅',portrait:'assets/character/official/CHR-900001/r'+window.slaytiaRevision+'/portrait.png'},
 {id:'CHR-900002',revision:1,name:'菲莉娅',portrait:'assets/character/official/CHR-900002/r1/portrait.png'}]:[]})};
</script><script src="android-account-profile.js"></script><script src="android-lobby-topbar.js"></script></html>"""

def route(r):
    u = urlsplit(r.request.url)
    if u.netloc != 'appassets.androidplatform.net':
        return r.abort()
    name = unquote(u.path).lstrip('/')
    if name == 'profile-fixture.html':
        return r.fulfill(content_type='text/html', body=markup)
    if name == 'assets/aal/progression-v1.json':
        return r.fulfill(json={'levels':[{'level':i,'milestone':'—'} for i in range(1,43)]})
    assert '..' not in Path(name).parts
    if name in ('assets/character/official/CHR-900001/r1/portrait.png',
                'assets/character/official/CHR-900001/r2/portrait.png'):
        revision = 1 if '/r1/' in name else 2
        source = root / (f'resource-updates/{231 if revision == 1 else 295}/2/' + name)
        return r.fulfill(path=source)
    file = (art if name.startswith('assets/') else root) / name
    return r.fulfill(path=file) if file.is_file() else r.fulfill(status=404, body='')

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME') or '/usr/bin/chromium',args=['--no-sandbox'])
    context = browser.new_context(viewport={'width':2048,'height':946},permissions=['clipboard-read','clipboard-write'])
    p = context.new_page()
    p.route('**/*', route)
    errors=[]
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.goto(host+'/profile-fixture.html')
    identity=p.locator('.at-identity')
    dlg=p.get_by_role('dialog',name='个人档案')
    for w,h in [(2048,946),(1280,720),(915,412),(720,360),(640,400),(390,844)]:
        p.set_viewport_size({'width':w,'height':h})
        identity.click()
        dlg.get_by_text('UID 10000001',exact=True).wait_for()
        if os.environ.get('ASTRAL_UI_SHOTS'):
            out=Path(os.environ['ASTRAL_UI_SHOTS']);out.mkdir(parents=True,exist_ok=True)
            p.screenshot(path=out/f'profile-{w}x{h}.png',animations='disabled')
        assert dlg.evaluate("""async d=>{
          const b=[...d.querySelectorAll('.ap-head button')],nav=d.querySelector('nav'),
          panel=d.querySelector('.ap-panels'), cards=[...d.querySelectorAll('.at-profile-slot')];
          const rects=[...b,nav,panel,...cards].map(e=>e.getBoundingClientRect());
          const urls=b.map(x=>getComputedStyle(x).backgroundImage.match(/url\\(["']?(.*?)["']?\\)/)?.[1]);
          const bytes=await Promise.all(urls.map(async (s)=>{const r=await fetch(s);return r.ok&&(await r.arrayBuffer()).byteLength>1000}));
          return urls[0].endsWith('assets/shared-ui/universal-back.png')&&urls[1].endsWith('assets/suntrack-profile/home.png')
            && d.dataset.profileUid==='UID 10000001'
            && bytes.every(Boolean) && b.every(x=>!x.textContent.trim()&&x.offsetWidth>=48&&x.offsetHeight>=48)
            && d.getBoundingClientRect().width===innerWidth&&d.getBoundingClientRect().height===innerHeight
            && rects.every(r=>r.left>=-1&&r.right<=innerWidth+1)
            && panel.scrollWidth<=panel.clientWidth+3&&cards.length===3
            && (innerWidth<innerHeight||nav.getBoundingClientRect().right<panel.getBoundingClientRect().left);
        }"""), (w,h)
        bounds=dlg.locator('.ap-panels').bounding_box()
        for tab in ['好友列表','添加好友','好友列表']:
            control=dlg.locator('.ap-nav').get_by_role('button',name=tab,exact=True)
            control.click()
            assert control.get_attribute('aria-pressed')=='true'
            assert dlg.locator('.ap-social').bounding_box()==bounds,(w,h,tab)
            assert dlg.locator('.ap-social-body').evaluate('el=>el.scrollWidth<=el.clientWidth+1')

        dlg.get_by_role('button',name='返回',exact=True).click()
        assert dlg.locator('.ap-panels').is_visible()
        dlg.get_by_role('button',name='返回',exact=True).click()
        assert not dlg.is_visible()
    p.set_viewport_size({'width':1280,'height':720})
    identity.click()
    official_hero=dlg.locator('.at-profile-art')
    expect(official_hero).to_have_attribute('src','assets/character/official/CHR-900001/r2/portrait.png')
    assert official_hero.evaluate('img=>img.decode().then(()=>img.naturalWidth>0)')
    dlg.get_by_role('button',name='切换档案立绘').click()
    dlg.locator('.ap-choices').get_by_text('斯蕾缇娅').click()
    dlg.get_by_role('button',name='返回主页',exact=True).click()
    p.evaluate('window.slaytiaRevision=1')
    identity.click()
    expect(official_hero).to_have_attribute('src','assets/character/official/CHR-900001/r1/portrait.png')
    assert official_hero.evaluate('img=>img.decode().then(()=>img.naturalWidth>0)')
    dlg.get_by_role('button',name='复制 UID',exact=True).click()
    assert p.evaluate('navigator.clipboard.readText()')=='10000001'
    dlg.get_by_role('button',name='编辑个人签名').click()
    field=dlg.get_by_role('textbox',name='个人签名')
    field.fill('星光')
    dlg.get_by_role('button',name='保存',exact=True).click()
    slots=dlg.locator('.at-profile-slot')
    choices=dlg.locator('.ap-choices')
    expect(slots.locator('b')).to_have_text(['斯蕾缇娅','菲莉娅'])
    slots.first.click()
    dlg.get_by_role('button',name='清空此位置').click()
    assert slots.first.locator('.ap-plus').is_visible()
    slots.first.click()
    choices.get_by_text('斯蕾缇娅').click()
    assert dlg.locator('.at-profile-slots').evaluate(r'''async box=>{
      const cards=[...box.querySelectorAll('.at-profile-slot')];
      const urls=cards.map(c=>getComputedStyle(c,'::after').backgroundImage.match(/url\(["']?(.*?)["']?\)/)?.[1]);
      return urls[0].endsWith('assets/roster-glass/card/selected.png')
        && urls[2].endsWith('assets/roster-glass/card/frame.png')
        && (await Promise.all(urls.map(async u=>(await fetch(u)).ok))).every(Boolean);
    }''')
    slots.nth(1).click()
    choices.get_by_text('斯蕾缇娅').click()
    expect(slots.locator('b')).to_have_text(['菲莉娅','斯蕾缇娅'])
    dlg.get_by_role('button',name='更换头像').click()
    choices.get_by_text('菲莉娅').click()
    dlg.get_by_role('button',name='切换档案立绘').click()
    choices.get_by_text('菲莉娅').click()
    dlg.get_by_role('button',name='返回主页',exact=True).click()
    identity.click()
    expect(dlg.locator('.ap-sign span')).to_have_text('星光')
    expect(slots.locator('b')).to_have_text(['菲莉娅','斯蕾缇娅'])
    for selector,filename in [('.ap-avatar img','avatar.png'),('.at-profile-art','portrait.png')]:
        picture=dlg.locator(selector)
        expect(picture).to_have_attribute('src','assets/character/official/CHR-900002/r1/'+filename)
        assert picture.evaluate('img=>img.decode().then(()=>img.naturalWidth>0)')
    dlg.get_by_role('button',name='权限等级与阶段奖励').click()
    dlg.get_by_role('button',name='领取累计升级货币').click()
    assert p.evaluate('claims')==1
    p.evaluate("owner='account-b';dispatchEvent(new Event('astral-account-change'))")
    assert not dlg.is_visible()
    identity.click()
    expect(dlg.locator('.ap-sign span')).to_have_text('愿群星照亮前路。')
    expect(slots.locator('.ap-plus')).to_have_count(3)
    assert not dlg.locator('.at-profile-art').is_visible()
    p.evaluate("owner=null;dispatchEvent(new Event('astral-account-change'))")
    identity.click()
    assert dlg.get_by_role('button',name='编辑个人签名').is_disabled() and dlg.get_by_role('button',name='复制 UID',exact=True).is_disabled()
    assert not errors,errors
    browser.close()
print('PASS: original PNG controls, 6 viewport sizes, navigation, UID copy, signature, 3 slots, rewards and account isolation')
