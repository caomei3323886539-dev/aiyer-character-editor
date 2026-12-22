"""Check archive category aliases and ability tabs on landscape screens."""
from pathlib import Path
from urllib.parse import unquote,urlparse
from playwright.sync_api import sync_playwright
import json,os,re
catalog=json.loads(Path('assets/materials/materials.json').read_text())['materials']
# Load the full Android stylesheet cascade, including global button defaults.
source=re.sub(r'<script.*?</script>', '', Path('android-landscape.html').read_text().split('</head>')[0],flags=re.S)
source+='</head><body><section class="work awr-work" id="work"><header></header><div id="workspace"></div></section>'
for js in ['android-four-chrome','astral-system-ui','astral-materials','astral-weapon-growth','android-weapon-roster']:
    source+=f'<script src="{js}.js"></script>'
def route(r):
    name=unquote(urlparse(r.request.url).path).lstrip('/')
    if not name:return r.fulfill(body=source,content_type='text/html')
    if '..' not in name and Path(name).is_file():return r.fulfill(path=Path(name))
    r.abort()
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),args=['--no-sandbox'])
    p=b.new_page(viewport=dict(width=1280,height=591))
    errors=[]
    p.on('pageerror',lambda error:errors.append(str(error)))
    p.set_default_timeout(6000)
    p.route('**/*',route)
    p.goto('https://game.test/')
    p.evaluate("""()=>{
      const types=['单手剑','巨剑','长枪','长弓','魔导书','法杖','法器','大剑','未知'];
      const weapons=types.map((type,i)=>({type,name:'档案'+i,stars:5,level:90-i,element:'光',attack:123,elementDamage:5,inherentEffect:'固有说明',resonanceEffect:'共鸣说明'}));
      AstralWeaponRoster.mount(document.querySelector('#workspace'),{read:()=>[{name:'角色',equipment:{weapons}}],leave(){}});
    }""")
    tabs=p.locator('.awr-controls .asu-tab')
    assert tabs.all_text_contents()==['全部','单手剑','大剑','长柄','弓','魔法器']
    assert p.locator(".awr-title").evaluate("t=>getComputedStyle(t).backgroundImage==='none'")
    for width,height in [(1280,591),(844,390),(960,540),(640,400)]:
        p.set_viewport_size(dict(width=width,height=height))
        for i,n in enumerate([9,1,2,1,1,3]):
            tabs.nth(i).click()
            assert p.locator('.awr-card').count()==n
            assert p.locator('.awr-hero').bounding_box()['width']>100
            assert p.locator(".awr-hero .awr-art").evaluate("img=>img.clientHeight>2*parseFloat(getComputedStyle(img).paddingTop)")
        p.get_by_text('共鸣效果',exact=True).click()
        assert p.locator('.awr-description').inner_text()=='共鸣说明'
    p.evaluate("""()=>{
      window.owner=null;
      window.weaponRoute=null;
      window.queries=0;
      window.AstralAccountUI={
        state:()=>({account:owner?{user_id:owner}:null}),
        open:()=>{window.loginOpened=true},
        materialInventory:async()=>{
          queries++;
          if(owner==='fault')throw Error('offline');
          if(owner==='pending')return new Promise(resolve=>{window.resolveInventory=resolve});
          return ['005','006','007','008'].map((id,i)=>({id,amount:[3,6,0,1][i]}));
        }
      };
      AstralWeaponRoster.mount(document.querySelector('#workspace'),{
        accountMaterials:true,leave(){},openBounty:key=>{window.weaponRoute=key}
      });
    }""")
    p.locator('.awr-material-card').first.wait_for()
    artwork=p.get_by_role('img',name='空之翼武器原画')
    artwork.wait_for()
    p.wait_for_function("document.querySelector('.awr-weapon-illustration').naturalWidth === 1536")
    assert artwork.evaluate("img=>img.naturalHeight===1024&&getComputedStyle(img).objectFit==='contain'")
    assert p.get_by_text('武器资料预览 · 领取、装备和培养待开放。',exact=True).is_visible()
    assert p.get_by_role('button',name='领取空之翼').count()==0
    assert p.locator('.awr-material-count').all_text_contents()==['持有 —']*4
    assert p.evaluate('queries')==0
    p.get_by_role('button',name='登录账号').click()
    assert p.evaluate('loginOpened')
    p.evaluate("owner='player';window.dispatchEvent(new Event('astral-account-change'))")
    p.get_by_text('账号库存',exact=True).wait_for()
    assert p.locator('.awr-material-count').all_text_contents()==['持有 3','持有 6','持有 0','持有 1']
    for width,height in [(1280,591),(640,400)]:
        p.set_viewport_size(dict(width=width,height=height))
        for label,key in [('武器培养悬赏','weapon_exp'),('武器进阶悬赏','weapon_ascension')]:
            p.get_by_role('button',name=label).click()
            assert p.evaluate('weaponRoute')==key
        assert p.locator('.awr-supplies').evaluate('(el)=>el.scrollWidth<=el.clientWidth+1')
        rect=artwork.bounding_box()
        assert rect and rect['width']>80 and rect['height']>55
        assert rect['x']>=0 and rect['x']+rect['width']<=width
    p.evaluate("owner='pending';window.dispatchEvent(new Event('astral-account-change'))")
    p.wait_for_function('typeof window.resolveInventory==="function"')
    p.evaluate("owner=null;window.dispatchEvent(new Event('astral-account-change'));resolveInventory([{id:'005',amount:99}])")
    assert p.locator('.awr-material-count').all_text_contents()==['持有 —']*4
    p.evaluate("owner='fault';window.dispatchEvent(new Event('astral-account-change'))")
    p.get_by_text('库存同步失败',exact=True).wait_for()
    assert p.locator('.awr-material-count').all_text_contents()==['持有 —']*4
    p.evaluate("owner='player'")
    p.get_by_role('button',name='同步库存').click()
    p.get_by_text('账号库存',exact=True).wait_for()
    assert p.locator('.awr-material-count').all_text_contents()==['持有 3','持有 6','持有 0','持有 1']
    p.evaluate("""()=>{
      window.weaponCalls=[];
      window.weaponState={enabled:true,eligible:true,weapon:null,inmana:'600000',
        materials:{'005':30,'006':6,'007':0,'008':1}};
      AstralAccountUI.weaponGrowth=async(action='read',payload={})=>{
        if(action==='claim')weaponState.weapon={id:'W0001',revision:1,stars:5,level:1,stage:0,xp:0,serial:0,equipped:false};
        if(action==='train'){
          weaponCalls.push(payload);
          const plan=AstralWeaponGrowth.preview(weaponState.weapon,payload.p_stones);
          Object.assign(weaponState.weapon,plan,{serial:1});
          weaponState.materials['006']--;
        }
        return structuredClone(weaponState);
      };
      window.dispatchEvent(new Event('astral-account-change'));
    }""")
    p.get_by_role('button',name='领取空之翼').click()
    p.get_by_role('button',name='自动添加').click()
    p.get_by_text('Lv.1 → Lv.2　经验 +100　保留 0　消耗 100 因玛那',exact=True).wait_for()
    p.get_by_role('button',name='确认强化').click()
    p.get_by_text('Lv.2 / 30',exact=False).wait_for()
    assert p.evaluate("weaponCalls[0].p_stones['006']")==1
    assert p.evaluate("weaponCalls[0].p_expected")==0
    assert not errors,errors
    print('Weapon archive and material inventory passed at 640×400 and wider landscape sizes')
