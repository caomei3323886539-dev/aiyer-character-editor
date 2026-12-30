from playwright.sync_api import sync_playwright
import os
from pathlib import Path
from urllib.parse import unquote
import hashlib, json
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
 for folder in ['.']:
  html='<!DOCTYPE html><style>*{box-sizing:border-box}body{margin:0}button{font-family:inherit}</style>'+''.join('<link rel="stylesheet" href="'+f+'.css">' for f in (['android-design-tokens','android-fonts','android-back-button','android-backpack','astral-system-ui','astral-sun-systems','android-four-chrome']))+'<main id="work" class="work abp-work"><div id="workspace"></div></main><script src="astral-materials.js"></script><script src="android-backpack.js"></script>'
  def serve(route):
   path=unquote(route.request.url.split('ami.test/',1)[-1].split('?')[0])
   if not path:return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=html)
   if path.startswith(('assets/','android-','astral-','character-','roster-glass.css')) and '..' not in path and Path(path).is_file():return route.fulfill(path=path)
   return route.fulfill(status=404)
  page=b.new_page();errors=[];page.on('pageerror',lambda e:(errors.append(str(e)),print(e)))
  page.set_default_timeout(5000)
  page.route('**/*',serve)
  page.goto('https://ami.test/')
  assert page.evaluate('!!window.AstralBackpack'),errors
  page.add_script_tag(path='android-four-chrome.js')
  page.evaluate("""()=>{
    window.user='u';window.executed=0;window.returned=0;window.homed=0;window.walletOpen=0;window.AstralWallet={open:()=>walletOpen++,subscribe:fn=>{fn({inmana:'24800',starstone:'1280'});return ()=>{}}};window.AstralAccountUI={state:()=>({account:user?{user_id:user}:null}),materialInventory:async()=>Array.from({length:13},(_,i)=>({id:String(i+1).padStart(3,'0'),amount:i})),materialActions:async()=>({enabled:true,actions:[{id:'A',label:'领取测试',changes:{'001':4}},{id:'B',label:'升级测试',changes:{'001':-1}}],history:[]}),materialExecute:async()=>{executed++}};
    AstralBackpack.mount(document.querySelector('#workspace'),{read:()=>({list:[{name:'a',backpack:{items:[{name:'私人',qty:'222'}]}}]}),leave:()=>{window.returned++},home:()=>{window.homed++}})
  }""")
  page.wait_for_selector('.abp-qty',timeout=8000)
  assert page.locator('.abp-qty').count()==12
  assert '0' not in page.locator('.abp-qty').all_text_contents()
  page.evaluate('document.fonts.ready')
  assert page.evaluate("""document.fonts.check('700 16px "Astral Rounded"')""")
  page.wait_for_function("()=>[...document.querySelectorAll('.abp-cell-icon')].every(x=>x.naturalWidth===512)")
  for w,h in [(640,360),(800,360),(960,540),(1280,720),(1600,720),(1920,1080)]:
   page.set_viewport_size({'width':w,'height':h})
   assert page.evaluate("""()=>[...document.querySelectorAll('.ami-btn,.ami-status')].every(el=>{let r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&r.top>=0})"""),(w,h,folder)
   back=page.get_by_role('button',name='返回',exact=True)
   assert back.count()==1
   assert back.evaluate("""el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return r.width>=44&&r.height>=44&&r.right<=innerWidth&&r.bottom<=innerHeight&&s.backgroundImage.includes('/assets/shared-ui/universal-back.png')&&s.backgroundSize.endsWith(' auto')&&getComputedStyle(el,'::before').content==='none'}"""),(w,h)
   assert page.locator('.four-header').evaluate("""head=>{const controls=[...head.querySelectorAll('.astral-back-button,.astral-home-button,.astral-hud-currency')],h=head.getBoundingClientRect(),r=controls.map(el=>el.getBoundingClientRect());return getComputedStyle(head).backgroundImage.includes('/assets/ui-master-v1/system-header.png')&&r.length===4&&r[0].left-h.left>=8.5&&r[0].left-h.left<=17&&r.every((b,i)=>b.width>=44&&b.height>=44&&b.left>=h.left&&b.right<=h.right&&b.top>=h.top&&b.bottom<=h.bottom&&(!i||r[i-1].right<=b.left))}"""),(w,h)
   page.screenshot(path='ami-'+str(w)+'.png')
  assert page.locator('.ami-btn').count()>=2
  assert page.get_by_text('本地档案',exact=True).count()==0 and '222' not in page.locator('.abp-qty').all_text_contents()
  page.wait_for_selector('.abp-qty');assert '222' not in page.locator('.abp-qty').all_text_contents()
  page.get_by_text('收支',exact=True).click();page.get_by_text('确认消耗',exact=True).click()
  assert page.evaluate('executed')==0
  page.get_by_text('再次点击确认',exact=True).click();assert page.evaluate('executed')==1
  page.evaluate("user=null;window.dispatchEvent(new Event('astral-account-change'))")
  assert page.locator('.abp-qty').count()==0
  page.evaluate("user='B';window.dispatchEvent(new Event('astral-account-change'))")
  page.wait_for_selector('.abp-qty')
  page.evaluate('''()=>{window.AstralAccountUI.materialInventory=()=>new Promise(resolve=>window.deliver=resolve)}''')
  page.get_by_text('同步',exact=True).click()
  page.evaluate("user=null;window.dispatchEvent(new Event('astral-account-change'));deliver([{id:'001',amount:777}])")
  assert page.locator('.abp-qty').count()==0
  page.evaluate("window.dispatchEvent(new Event('offline'))");assert page.locator('.abp-qty').count()==0
  page.get_by_role('button',name='返回',exact=True).click();assert page.evaluate('returned')==1
  page.get_by_role('button',name='返回大厅',exact=True).click();assert page.evaluate('homed')==1
  page.get_by_role('button',name='因玛那：24,800',exact=True).click();assert page.evaluate('walletOpen')==1
  lengths = [(590,336),(640,360),(740,312),(915,422),(1280,720),(1920,1080)]
  def check_hud(selector, name):
   for w,h in lengths:
    page.set_viewport_size({'width':w,'height':h})
    result=page.locator(selector).evaluate("""head=>{
     const h=head.getBoundingClientRect(), back=head.querySelector('.astral-back-button').getBoundingClientRect();
     const plate=[...head.querySelectorAll('.astral-hud-currency')].map(c=>{
       const b=c.getBoundingClientRect();
       if(!getComputedStyle(c,'::after').backgroundImage.includes('/currency/'+c.dataset.wallet+'.png'))throw Error('counter icon missing');
       return {hit:b.height,face:parseFloat(getComputedStyle(c,'::before').height),y0:b.top-h.top,y1:h.bottom-b.bottom};
     });
     return {left:back.left-h.left,backHit:back.height,plate,rail:getComputedStyle(head).backgroundImage};
    }""")
    assert 8.5<=result['left']<=17 and result['backHit']>=44 and '/assets/ui-master-v1/system-header.png' in result['rail'],(name,w,h,result)
    assert len(result['plate'])==2 and all(p['hit']>=44 and abs(p['face']-max(28,min(46,h*.072)))<.5 and min(p['y0'],p['y1'])>=0 for p in result['plate']),(name,w,h,result)
    if os.environ.get('ASTRAL_UI_SHOTS') and w in (640,1280):
     out=Path(os.environ['ASTRAL_UI_SHOTS']);out.mkdir(parents=True,exist_ok=True)
     page.screenshot(path=out/('hud-'+name.lower().replace(' ','-')+'-'+str(w)+'.png'),animations='disabled')
   print(name, len(lengths),'landscape viewports passed')
  check_hud('.four-header.astral-system-bar','Backpack')
  page.evaluate('AstralBackpack.unmount()')
  for cls, module, subject, selector in [
   ('acr-work','character-roster','AstralCharacterRoster','.acr-head.astral-system-bar'),
   ('awr-work','weapon-roster','AstralWeaponRoster','.awr-head.astral-system-bar'),
   ('acb-work','contract-box','AstralContractBox','.four-header.astral-system-bar')]:
   page.add_style_tag(url='https://ami.test/android-'+module+'.css')
   page.add_script_tag(url='https://ami.test/android-'+module+'.js')
   page.evaluate("""([cls,subject])=>{
    document.getElementById('work').className='work '+cls;
    const content=document.getElementById('workspace');content.className='';
    window[subject].mount(content,{read:()=>[],leave(){},home(){},edit(){}});
   }""",[cls,subject])
   check_hud(selector,subject)
   page.evaluate("subject=>window[subject].unmount()",subject)
  page.add_style_tag(url='https://ami.test/android-terminal.css')
  page.evaluate("""()=>{
   document.getElementById('work').hidden=true;
   const t=document.createElement('section');t.id='terminal';document.body.append(t);
   const btn=document.createElement('button');btn.id='terminalOpen';document.body.append(btn);
   window.$=id=>document.getElementById(id);
  }""")
  page.add_script_tag(url='https://ami.test/android-terminal.js')
  page.evaluate("document.getElementById('terminalOpen').click()")
  check_hud('#terminal .four-header','U Terminal')
  page.set_viewport_size({'width':640,'height':360})
  page.goto('https://ami.test/astral-recruit.html#regularTab')
  assert page.locator('#regularTab').get_attribute('aria-selected')=='true'
  recruit_back=page.get_by_role('button',name='返回',exact=True)
  assert recruit_back.evaluate("""el=>{const r=el.getBoundingClientRect();return r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth&&getComputedStyle(el).backgroundImage.includes('/assets/shared-ui/universal-back.png')}""")
  assert page.locator('#recruitHome').evaluate("(el)=>getComputedStyle(el).backgroundImage.includes('suntrack-profile/home.png')")
  assert page.locator('.recruit-head').evaluate("(el)=>getComputedStyle(el).backgroundImage.includes('/assets/ui-master-v1/system-header.png')")
  check_hud('.recruit-head','Recruit')
  settings=page.locator('#recruitSettings')
  assert settings.locator('img').get_attribute('src')=='assets/ui-master/icons/icon-settings.png'
  settings.evaluate("(el)=>el.hidden=false")
  assert settings.evaluate("(el)=>el.querySelector('img').naturalWidth===128&&el.getBoundingClientRect().width>=44")
  assert page.locator('#recruitProgress').is_hidden() and page.locator('#stars').is_hidden()
  page.locator('#limitedTab').click()
  page.wait_for_function("document.querySelector('.recruit-art').currentSrc.endsWith('/slaytia.webp') && !document.querySelector('.recruit-art').hidden")
  assert page.locator('#stars img').count() == 5 and page.locator('#stars').is_visible()
  page.wait_for_function("Array.from(document.querySelectorAll('#stars img')).every(i=>i.complete && i.naturalWidth===512 && i.naturalHeight===512)")
  assert page.locator('#hero').inner_text() == '斯蕾缇娅'
  assert page.locator('#recruitProgress strong').inner_text() == '—'
  assert page.locator('#recruitProgress .recruit-marker span').all_inner_texts() == ['80抽', '120抽']
  assert page.locator('#recruitAvatar').get_attribute('src').endswith('avatar-slaytia.png')
  assert page.locator('.recruit-pull-many .paper').get_attribute('src').endswith('envelope-double.png')
  assert page.locator('.recruit-pull').count()==2 and all(c.is_disabled() for c in page.locator('.recruit-pull').all())
  for w,h in [(590,336),(640,360),(740,312),(915,422),(1280,720),(1920,1080)]:
   page.set_viewport_size({'width':w,'height':h})
   # Layout uses the full-width action footer (the progress widget moved out of the showcase).
   # Assert the same spatial contract on the current DOM, not the superseded overlay preview.
   checks=page.evaluate('''()=>{
     const box=s=>document.querySelector(s).getBoundingClientRect();
     const r=box('#poolPane'),f=box('.recruit-footer'),p=box('#recruitProgress'),n=box('.featured'),h=box('.recruit-head');
     const marker1=box('.recruit-marker-hero'),marker2=box('.recruit-marker-gift'),track=box('.recruit-track');
     const cards=[...document.querySelectorAll('.recruit-tabs button')].map(e=>e.getBoundingClientRect());
     const nav=box('.directory nav'),actions=box('.actions');
     const cardGaps=cards.slice(1).map((c,i)=>c.top-cards[i].bottom);
     const stars=[...document.querySelectorAll('#stars img')].map(n=>n.getBoundingClientRect()),name=box('#hero');
     const within=(a,b)=>a.left>=b.left-1&&a.top>=b.top-1&&a.right<=b.right+1&&a.bottom<=b.bottom+1;
     return {
       showcase:h.bottom<=r.top+1&&r.right<=innerWidth+1&&r.bottom<=f.top+1&&within(n,r),
       footer:within(p,f)&&within(actions,f)&&p.right<=actions.left+1&&f.bottom<=innerHeight+1,
       markers:marker1.right<marker2.left&&marker2.right<=p.right+1&&Math.abs((marker1.x+marker1.width/2-track.x)/track.width-2/3)<.015,
       track:document.querySelectorAll('.recruit-track').length===1,
       stars:stars.length===5 && Math.abs((stars[0].left+stars[4].right-name.left-name.right)/2)<.8 && stars.slice(1).every((star,i)=>Math.abs((star.left-stars[i].left)/star.width-.611)<.015),
       bannerSeparation:cards.length===3&&cards[2].bottom<=nav.top+1&&cardGaps.every(g=>g>=-.5&&g<=6)&&Math.max(...cardGaps)-Math.min(...cardGaps)<=1.5,
       bannerUniformity:cards.every(c=>c.height>=44&&Math.abs(c.height-cards[0].height)<=.5&&Math.abs(c.width-cards[0].width)<=.5),
       bannerArtwork:[...document.querySelectorAll('.recruit-tabs img')].every((img,i)=>{const v=img.getBoundingClientRect(),c=cards[i];return img.complete&&img.naturalWidth>0&&within(v,c)&&Math.abs(v.x+v.width/2-c.x-c.width/2)<.6&&Math.abs(v.y+v.height/2-c.y-c.height/2)<.6&&getComputedStyle(img).objectFit==='contain';}),
       hitTargets:[...document.querySelectorAll('.recruit-pull,.recruit-detail,.recruit-tabs button')].every(x=>{const b=x.getBoundingClientRect();return b.width>=44&&b.height>=44&&b.bottom<=innerHeight+1&&b.right<=innerWidth+1})
     }
   }''')
   if os.environ.get('ASTRAL_UI_SHOTS'):
    page.screenshot(path=Path(os.environ['ASTRAL_UI_SHOTS'])/f'recruit-limited-{w}x{h}.png',animations='disabled')
   if not all(checks.values()):
    print('Recruit banner geometry:',page.evaluate("()=>({cards:[...document.querySelectorAll('.recruit-tabs button')].map(e=>e.getBoundingClientRect().toJSON()),nav:document.querySelector('.directory nav').getBoundingClientRect().toJSON(),gap:getComputedStyle(document.querySelector('.recruit-tabs')).gap})"))
   assert all(checks.values()),(w,h,checks)
  page.set_viewport_size({'width':1280,'height':600})
  page.screenshot(path='ami-recruit-slaytia.png',animations='disabled')
  page.locator('#limitedTab').focus()
  page.keyboard.press('ArrowDown')
  assert page.locator('#letterTab').get_attribute('aria-selected')=='true'
  assert page.locator('#hero').inner_text()=='菲莉娅' and page.locator('#stars').is_visible()
  assert page.locator('#recruitAvatar').get_attribute('src').endswith('avatar-felicia.png')
  page.wait_for_function("document.querySelector('.recruit-art').currentSrc.endsWith('/felicia.webp') && !document.querySelector('.recruit-art').hidden")
  page.screenshot(path='ami-recruit-felicia.png',animations='disabled')
  page.get_by_role('button',name='概率公示').click()
  assert page.locator('#recruitDetails').is_visible()
  page.locator('#recruitRates table').wait_for(state='visible',timeout=8000)
  rate_detail=page.locator('#recruitRates p').inner_text()
  assert '第 80 抽必出当期限定' in rate_detail and '累计 120 抽赠 10 枚当期角色专属心魂石' in rate_detail, rate_detail
  assert '卡池待发行与招募授权' in page.locator('#recruitDetailsCopy').inner_text()
  assert page.locator('#recruitRates table tr').count()>1
  assert page.evaluate('window.AstralRecruit.back()') and page.locator('#recruitDetails').is_hidden()
  page.locator('#regularTab').click()
  assert page.locator('#recruitProgress').is_hidden() and page.locator('#stars').is_hidden()
  page.get_by_role('button',name='招募记录').click()
  assert '尚未开放' in page.locator('#recruitDetailsCopy').inner_text()
  avatar=Path('assets/recruitment/startrack/avatar-slaytia.png').read_bytes()
  art=Path('assets/lobby-suntrack/slaytia.png').read_bytes()
  rows=[]
  for n,element in enumerate(['空数','雷','冰','火','草','风','水','光','暗','地'],1):
   cid=f'CHR-{n:06d}'
   assets=[dict(kind=k,path=f'assets/character/official/{cid}/r1/{k}.png',sha256=hashlib.sha256(data).hexdigest(),bytes=len(data)) for k,data in [('avatar',avatar),('portrait',art)]]
   rows.append(dict(character_id=cid,revision=1,schema_version=1,display_name=f'测试角色 {n}',element=element,role='输出',profile=dict(rarity=5 if n!=3 else 3,race='天翼族'),asset_manifest=assets))
  page.route('**/assets/character/official/**',lambda r:r.fulfill(body=avatar if r.request.url.endswith('/avatar.png') else art,content_type='image/png'))
  page.route('**/astral-account-client.js',lambda r:r.fulfill(body='window.AstralAccountClient={create:()=>({worldCatalog:async()=>'+json.dumps(rows)+'})}',content_type='application/javascript'))
  holder='<style>body{margin:0}iframe{display:block;width:100vw;height:100vh;border:0}</style><script>window.AstralCatalogHost={readOwnership:()=>({state:"ready",rows:[{character_id:"CHR-000001",level:90},{character_id:"CHR-000003",level:65}]}),close:()=>true,toLobby:()=>true,openLocal:()=>{}};window.AstralWallet={subscribe:f=>{f({inmana:"24800",starstone:"1280"});return ()=>{}},open(){}};</script><iframe src="/astral-official-catalog.html"></iframe>'
  page.route('**/atlas-fixture',lambda r:r.fulfill(body=holder,content_type='text/html'))
  page.goto('https://ami.test/atlas-fixture')
  frame=page.frame_locator('iframe')
  frame.locator('.rg-card').first.wait_for()
  assert frame.locator('.rg-level').all_inner_texts()==['Lv.90','Lv.65']
  assert frame.locator('.rg-lock').count()==6
  frame.locator('.rg-next').click()
  assert frame.locator('.rg-lock').count()==2
  frame.locator('.rg-prev').click()
  for w,h in lengths:
   page.set_viewport_size({'width':w,'height':h})
   assert frame.locator('body').evaluate("""body=>{
    const q=s=>Array.from(body.querySelectorAll(s)), box=e=>e.getBoundingClientRect();
    const cards=q('.rg-card').map(box), sizes=q('.rg-card .astral-star-rating').map(r=>[...r.children].map(box));
    return cards.length===8 && cards[0].top===cards[3].top && cards[4].top>cards[3].top
     && cards.every(c=>c.left>=0&&c.right<=innerWidth&&c.bottom<=innerHeight)
     && sizes.length===8 && sizes.every(row=>row.slice(1).every((r,i)=>Math.abs((r.left-row[i].left)/r.width-.611)<.025))
     && q('.rg-element').every(el=>el.src.includes('/assets/character-atlas/elements/'))
     && q('.rg-tools button,.rg-search,.rg-details').every(el=>box(el).right<=innerWidth && box(el).height>20);
   }"""),(w,h)
  page.set_viewport_size({'width':1280,'height':720})
  page.screenshot(path='ami-character-atlas.png',animations='disabled')
  frame.locator('.rg-search').fill('测试角色 2')
  assert frame.locator('.rg-card').count()==1
  frame.get_by_role('button',name='设为常用：测试角色 2').click()
  frame.locator('.rg-search').fill('')
  frame.get_by_role('button',name='常用角色').click()
  assert frame.locator('.rg-card').count()==1
  assert frame.locator('.rg-details').inner_text()=='查看详情'
  frame.locator('.rg-details').click()
  frame.get_by_role('heading',name='测试角色 2').wait_for()
  if os.environ.get('ASTRAL_UI_SHOTS'):
   page.screenshot(path=Path(os.environ['ASTRAL_UI_SHOTS'])/'catalog-detail.png',animations='disabled')
  assert frame.locator('.detail-tabs button').all_inner_texts()==['详情','养成','技能','天赋','魔装','羁绊']
  assert frame.locator('.catalog-rank img').count()==5
  assert frame.locator('.astral-hud-currency').all_inner_texts()==['24,800','1,280']
  frame.get_by_role('button',name='返回图鉴',exact=True).click()
  assert frame.locator('.rg-card').count()==1
  page.close()
  print(folder,errors);assert not errors
 b.close()
