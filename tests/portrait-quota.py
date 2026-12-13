import os
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    page=b.new_page()
    page.route('https://editor.test/**',lambda route:route.fulfill(content_type='text/html',body='<main></main>'))
    def mount():
        page.goto('https://editor.test/')
        page.evaluate("""()=>{window.AstralSelect={enhance(){},close(){}};
          window.AstralMessage={notify(t){window.last=t},confirm:async()=>true};
          window.invalidateWorkspace=()=>{};
          window.art=c=>c.companionProfile472?.portrait||c.portrait||''}""")
        for f in ['archive-store.js','android-character-schema.js','astral-character-protocol.js','android-character-editor.js']:
            page.add_script_tag(path=f)
        page.evaluate("AstralCharacterEditor.mount(document.querySelector('main'))")
    mount()
    page.evaluate("""()=>{localStorage.setItem('aiyer_character_editor_v2',JSON.stringify({active:'a',list:[{id:'a',name:'Test',characterType:'companion',companionProfile472:{name:'Test'}},{id:'b',name:'Original'}]}))}""")
    mount()
    data=bytes.fromhex('89504e470d0a1a0a0000000d4948445200000001000000010804000000b51c0c020000000b4944415478da6364f80f00010501012718e3660000000049454e44ae426082')+bytes(4500000)
    page.locator('input[type=file][accept*="image/png"]').last.set_input_files(dict(name='large.png',mimeType='image/png',buffer=data))
    page.wait_for_function("window.last==='立绘已更新，请保存档案'",timeout=10000)
    page.get_by_text('保存档案',exact=True).click()
    page.wait_for_function("window.last==='已保存'",timeout=10000)
    assert page.evaluate("localStorage.aiyer_character_editor_v2.length<100000 && JSON.parse(localStorage.aiyer_character_editor_v2).list[1].name==='Original'")
    mount()
    page.wait_for_function("document.querySelector('.ac-portrait-preview img')?.src.length>5500000")
    assert page.evaluate("document.querySelector('.ac-portrait-preview img').naturalWidth===1")
    print('Large companion image saved and reopened')
    box=page.locator('.ac-library details').first
    box.locator('summary').first.click()
    assert box.locator('button').all_text_contents()==['导入 JSON','导出 JSON']
    assert page.locator('.ac-quick-character').count()==0
    with page.expect_download() as download:
        box.get_by_text('导出 JSON',exact=True).click()
    import json
    exported=json.loads(download.value.path().read_text())
    assert len(exported['companionProfile472']['portrait'])>5500000
    box.locator('input[type=file]').set_input_files(dict(name='test.json',mimeType='application/json',buffer=b'{"id":"test-import","name":"Test Import"}'))
    page.wait_for_function("window.last?.includes('已导入预览')",timeout=8000)
    assert page.evaluate("JSON.parse(localStorage.aiyer_character_editor_v2).list.length===2")
    print('Archive menu and JSON export/import preview passed')
    b.close()
