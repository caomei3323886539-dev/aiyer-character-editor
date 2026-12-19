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
<link rel="stylesheet" href="android-lobby-orbit.css">
<div id="lobby"><div class="top"><button id="settings" type="button">设置</button></div></div>
<img id="bg" hidden src="assets/lobby-orbit/terrace-day.webp">
<img id="portrait" alt="" src="assets/recruitment/startrack/avatar-slaytia.png">
<script>
window.owner='account-a';window.claims=0;
window.AstralAccountUI={
 state:()=>({account:owner ? {user_id:owner,uid:10000001,nickname:'弥亚mia'}:null}),
 accountLevel:async(action)=>{if(action==='claim')claims++;return {level:14,xp:500,levelStartXp:0,nextLevelXp:1000,rewardClaims:[]}}
};
window.AstralPlayerRoster={load:async()=>({state:'ready',roster:[
 {id:'CHR-900001',name:'斯蕾缇娅',portrait:'assets/recruitment/startrack/avatar-slaytia.png'},
 {id:'CHR-900002',name:'菲莉娅',portrait:'assets/recruitment/startrack/avatar-slaytia.png'}]})};
</script><script src="android-lobby-topbar.js"></script></html>"""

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
        assert dlg.evaluate("""async d=>{
          const b=[...d.querySelectorAll('.at-profile-head button')],nav=d.querySelector('nav'),
          panel=d.querySelector('.at-profile-panels'), cards=[...d.querySelectorAll('.at-profile-slot')];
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
        dlg.get_by_role('button',name='展示角色').click()
        assert dlg.get_by_role('button',name='展示角色').get_attribute('aria-pressed')=='true'
        dlg.get_by_role('button',name='返回',exact=True).click()
        assert not dlg.is_visible()
    p.set_viewport_size({'width':1280,'height':720})
    identity.click()
    dlg.get_by_role('button',name='复制',exact=True).click()
    assert p.evaluate('navigator.clipboard.readText()')=='10000001'
    field=dlg.get_by_role('textbox',name='个人签名')
    field.fill('星光')
    dlg.get_by_role('button',name='保存',exact=True).click()
    slots=dlg.get_by_role('combobox')
    slots.nth(0).select_option('CHR-900001')
    assert dlg.locator('.at-profile-slots').evaluate(r'''async box=>{
      const cards=[...box.querySelectorAll('.at-profile-slot')];
      const urls=cards.map(c=>getComputedStyle(c,'::after').backgroundImage.match(/url\(["']?(.*?)["']?\)/)?.[1]);
      return urls[0].endsWith('assets/roster-glass/card/selected.png')
        && urls[1].endsWith('assets/roster-glass/card/frame.png')
        && (await Promise.all(urls.map(async u=>(await fetch(u)).ok))).every(Boolean);
    }''')
    assert not slots.nth(1).locator('option[value="CHR-900001"]').count()
    dlg.get_by_role('button',name='返回主页',exact=True).click()
    identity.click()
    expect(field).to_have_value('星光')
    expect(slots.nth(0)).to_have_value('CHR-900001')
    dlg.get_by_text('权限等级与阶段奖励',exact=True).click()
    dlg.get_by_role('button',name='领取累计升级货币').click()
    assert p.evaluate('claims')==1
    p.evaluate("owner='account-b';dispatchEvent(new Event('astral-account-change'))")
    assert not dlg.is_visible()
    identity.click()
    expect(field).to_have_value('')
    expect(slots.nth(0)).to_have_value('')
    p.evaluate("owner=null;dispatchEvent(new Event('astral-account-change'))")
    identity.click()
    assert field.is_disabled() and dlg.get_by_role('button',name='复制',exact=True).is_disabled()
    assert not errors,errors
    browser.close()
print('PASS: original PNG controls, 6 viewport sizes, navigation, UID copy, signature, 3 slots, rewards and account isolation')
