"""Exercise the actual game entry and U Terminal; no accounts or live writes."""
import json, os
from pathlib import Path
from urllib.parse import urlsplit, unquote, quote
from playwright.sync_api import sync_playwright

root=Path.cwd()
host='https://appassets.androidplatform.net'
archive_key='aiyer_character_editor_v2'
world_key='astral_world_records_v1'
hero={'id':'legacy-player','name':'旧角色','story':'完整档案保留','skills':[]}
archive=json.dumps({'list':[hero],'active':hero['id']},ensure_ascii=False)
world=json.dumps({'schema':1,'revision':2,'records':[{'id':'note-1','category':'星界记录','title':'旧航行记录',
    'number':'02','summary':'旧摘要','tags':'星轨','body':'原始正文','bodyRich':[{'t':'b','c':[{'t':'text','v':'原始正文'}]}],
    'createdAt':1,'updatedAt':1}]},ensure_ascii=False)
removed={'index.html','landscape.html','development.html','android-character-editor.js','android-character-schema.js','android-world-rich.js',
         'astral-character-express.js','astral-character-deployer.js'}
def local_route(r):
    url=urlsplit(r.request.url)
    if url.netloc!='appassets.androidplatform.net' or not url.path.startswith('/assets/'):
        return r.abort()
    name=unquote(url.path[len('/assets/'):])
    p=root/name
    if name in removed or '..' in Path(name).parts or not p.is_file():
        return r.fulfill(status=404,body='')
    return r.fulfill(path=p)

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),args=['--no-sandbox'])
    p=b.new_page(viewport={'width':1280,'height':720},reduced_motion='reduce',has_touch=True)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(12000)
    p.route('**/*',local_route)
    p.add_init_script(f"""if (location.origin==={json.dumps(host)}) {{
        if(localStorage.getItem({json.dumps(archive_key)})===null)localStorage.setItem({json.dumps(archive_key)},{json.dumps(archive)});
        if(localStorage.getItem({json.dumps(world_key)})===null)localStorage.setItem({json.dumps(world_key)},{json.dumps(world)});
        window.AstralSaveBackup={{onmessage:null,postMessage(payload){{
            window.testBackup=JSON.parse(payload);
            setTimeout(()=>this.onmessage?.({{data:'ok'}}),0);
        }}}};
    }}""")
    page_url=host+'/assets/android-landscape.html'
    p.goto(page_url)
    assert p.evaluate("typeof AstralCharacterEditor==='undefined' && typeof AstralQuickTrial==='undefined' && typeof AstralWorldRich==='undefined'")
    p.locator('#launchEnter').click(timeout=35000)
    guest=p.get_by_role('button',name='游客进入',exact=True)
    if guest.count() and guest.first.is_visible():
        guest.first.click()
    p.locator('#launchTitle').wait_for(state='hidden')
    p.locator('#terminalOpen').click()
    t=p.locator('#terminal')
    t.wait_for()
    cards=t.locator('.u-card-grid button')
    assert cards.evaluate_all("bs=>bs.map(b=>b.getAttribute('aria-label'))")==['讨伐','主线','世界记录','数据管理']
    for width,height in [(640,360),(800,360),(915,422),(1280,720)]:
        p.set_viewport_size({'width':width,'height':height})
        assert cards.evaluate_all("""bs=>{
          const rr=bs.map(b=>b.getBoundingClientRect());
          return rr.every(r=>r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight)
             && Math.abs(rr[0].top-rr[1].top)<1 && Math.abs(rr[2].top-rr[3].top)<1
             && rr[0].right<=rr[1].left&&rr[0].bottom<=rr[2].top
             && Math.abs(rr[0].left-rr[2].left)<1&&Math.abs(rr[1].left-rr[3].left)<1;
        }"""), (width,height)
    p.get_by_role('button',name='主线',exact=True).click()
    p.get_by_text('主线章节筹备中，暂未开放。',exact=True).wait_for()
    p.evaluate('AstralMessage.back()')
    p.get_by_role('button',name='讨伐',exact=True).click()
    p.wait_for_function("history.state?.workspace==='讨伐'")
    p.wait_for_function("document.querySelector('#terminal').hidden")
    p.evaluate("returnLobby()")
    t.wait_for()
    p.get_by_role('button',name='世界记录',exact=True).click()
    p.locator('.aw-list button').filter(has_text='旧航行记录').click()
    assert p.locator('.aw-readonly-body b').inner_text()=='原始正文'
    assert not p.locator('.aw-new,.aw-fields,[contenteditable=true]').count()
    p.evaluate("returnLobby()")
    t.wait_for()
    p.get_by_role('button',name='数据管理',exact=True).click()
    p.get_by_role('button',name='导出 JSON 备份').click()
    p.get_by_text('备份已保存。').wait_for()
    assert p.evaluate('JSON.parse(testBackup.text)')==hero
    assert p.evaluate('testBackup.filename')=='旧角色.json'
    p.evaluate("""()=>{history.replaceState({workspace:'角色编辑'},'','#'+encodeURIComponent('角色编辑'));
            dispatchEvent(new PopStateEvent('popstate',{state:history.state}));}""")
    p.wait_for_function("history.state?.workspace==='数据管理'")
    assert p.locator('.adm-stage').is_visible()
    assert p.evaluate('k=>localStorage.getItem(k)',archive_key)==archive
    assert p.evaluate('k=>localStorage.getItem(k)',world_key)==world
    assert not errors,errors
    # A URL saved on an older build must not re-open the editor after reload.
    p.goto(page_url+'#'+quote('角色编辑'))
    p.wait_for_function("history.state?.workspace==='数据管理'")
    assert p.evaluate("typeof AstralCharacterEditor==='undefined'")
    b.close()
    print('Player-only client: actual title, terminal at 4 sizes, quests, read-only world, backup and legacy history passed.')
