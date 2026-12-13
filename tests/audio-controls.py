import os
from pathlib import Path
from playwright.sync_api import sync_playwright
html=Path('android-landscape.html').read_text()
part=html[html.index('<dialog id="dialog"'):] if '<dialog id="dialog"' in html else html[html.index('<dialog'):]
part=part.split('</dialog>')[0]+'</dialog>'
assert '交互设置' not in html and 'transitionEnabled' not in html and 'luminousEnabled' not in html
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    page=b.new_page()
    page.route('https://mix.test/**',lambda route:route.fulfill(content_type='text/html; charset=utf-8',body='<meta charset="utf-8">'+part))
    def start():
        page.goto('https://mix.test/')
        page.add_script_tag(path='android-audio-mixer.js')
        page.add_script_tag(path='android-touch.js')
        page.add_script_tag(path='android-title-music.js')
    page.goto('https://mix.test/')
    page.evaluate("localStorage.astral_bgm_lobby='0.35';localStorage.astral_sfx_enabled='0'")
    start()
    assert page.locator('[data-setting]').count()==4
    controls=page.locator('[data-pane="2"] input')
    print(controls.evaluate_all("xs=>xs.map(x=>[x.type,x.getAttribute('aria-label'),x.value])"),flush=True)
    assert controls.evaluate_all("xs=>xs.map(x=>[x.type,x.getAttribute('aria-label'),x.value])")==[['range','主音量','100'],['range','背景音乐','35'],['range','音效','0'],['range','声音','100']]
    page.evaluate("""()=>{for(const [name,v] of Object.entries({master:50,bgm:60,sfx:20,voice:80})){
      const el=document.getElementById(name+'Volume');el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}))
    }}""")
    for i in range(2):
        assert page.evaluate("['bgm','sfx','voice'].map(AstralAudio.gain)")==[.3,.1,.4]
        assert page.evaluate("!!window.AstralTouch&&!!window.AstralTitleMusic")
        start()
    page.evaluate("document.getElementById('masterVolume').value=0;document.getElementById('masterVolume').dispatchEvent(new Event('input'))")
    assert page.evaluate("['bgm','sfx','voice'].map(AstralAudio.gain)")==[0,0,0]
    print('Four sliders, migration, master mute and reload passed')
    b.close()
