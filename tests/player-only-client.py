"""Actual Android entry. Mock only server responses; use shipped art and battle engine."""
import json, os
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlsplit, unquote, quote
from playwright.sync_api import sync_playwright

root=Path.cwd()
host='https://appassets.androidplatform.net'
old={'aiyer_character_editor_v2':json.dumps({'list':[{'id':'CHR-900001','name':'旧测试角色','backpack':{'items':[{'name':'旧私人物品','qty':'999'}]}}]}),
     'astral_world_records_v1':json.dumps({'schema':1,'revision':2,'records':[{'id':'old','title':'旧私人记录'}]})}
art='assets/character/official/CHR-900001/r1/'
fixtures=root/'resource-updates/231/2'
manifest=[]
for kind in ['avatar','portrait','battle-portrait']:
    path=art+kind+'.png'
    data=(fixtures/path).read_bytes()
    manifest.append(dict(kind=kind,path=path,bytes=len(data),sha256=sha256(data).hexdigest()))
row=dict(schema_version=1,display_name='斯蕾缇娅',role='输出',character_id='CHR-900001',revision=1,element='空数',
         profile=dict(race='天翼族',rarity=5),asset_manifest=manifest,battle_config={'skills':[dict(name=n) for n in ['空之镰·裁断','空域魔枪','虚空置换','神羽天击']]})
removed={'index.html','landscape.html','development.html','android-character-editor.js','archive-store.js','android-character-roster.js',
         'android-data-management.js','android-loadout.js','android-world-images.js','astral-character-deployer.js'}
memorial={'installed':False}
def route(r):
    u=urlsplit(r.request.url)
    if u.path.endswith('/v1/world-catalog'):
        return r.fulfill(json={'schema':1,'characters':[row]},headers={'Access-Control-Allow-Origin':'*'})
    if u.netloc!='appassets.androidplatform.net' or not u.path.startswith('/assets/'):
        return r.abort()
    name=unquote(u.path[len('/assets/'):])
    if name=='assets/memorial/CHR-900001/v3/NightLamp.aml':
        if not memorial['installed']:
            return r.fulfill(status=404,body='')
        return r.fulfill(path=root/'resource-updates/memorial/CHR-900001/v3/NightLamp.aml')
    file=(fixtures if name.startswith(art) else root)/name
    if name in removed or '..' in Path(name).parts or not file.is_file():return r.fulfill(status=404,body='')
    if name=='android-account-qa.js':
        return r.fulfill(content_type='text/javascript',body=file.read_text()+"""
          window.fixtureMode='guest';window.fixtureOwned=false;window.fixtureStoryStep=3;window.fixtureSupplyClaimed=false;window.fixtureBountyEnabled=false;
          window.AstralAccountUI={...window.AstralAccountUI,
            state:()=>({mode:fixtureMode==='ready'?'account':fixtureMode,account:fixtureMode==='guest'?null:{user_id:'fixture-user',uid:window.fixtureUid||10000001,nickname:'测试档案'}}),
            stamina:async()=>({
              amount:240,reserve:0,held:0,nextPrice:30,nextAt:null,
              supplements:['初级','中级','高级'].map((name,i)=>({name:name+'活力补充剂',tier:i+1,restore:30*2**i,amount:1}))
            }),
            staminaMail:async(claim=false)=>{
              if(claim)window.fixtureSupplyClaimed=true;
              return {mailId:'stamina-supply-v1',claimed:fixtureSupplyClaimed};
            },
            currencyMail:async(ids=null)=>{
              const id='730ce20c-7184-433d-9032-1f0451606edb';
              if(ids){
                if(ids.length!==1||ids[0]!==id)throw Error('bad currency attachment claim');
                window.fixtureCurrencyMailClaims=(window.fixtureCurrencyMailClaims||0)+1;
              }
              return [{id,subject:'测试因玛那补给',body:'领取后入账。',amount:1250,claimed:!!window.fixtureCurrencyMailClaims}];
            },
            accountLevel:async(action,step)=>{
              if(action==='story'&&step===fixtureStoryStep+1)fixtureStoryStep=step;
              return {level:10,xp:2900,levelStartXp:2700,nextLevelXp:3300,storyStep:fixtureStoryStep,rewardClaims:[]};
            },
            bond:async()=>({level:1,xp:0,hp:0,attack:0,talkedToday:false,claimed:[]}),
            characterGrowth:async(id,action,params)=>{
              if(!fixtureOwned||id!=='CHR-900001')throw Error('not owned');
              if(action==='train'){
                if(params.p_material!=='001'||params.p_quantity!==1||params.p_level!==3)throw Error('bad train');
                window.fixtureTrained=true;
              }
              return {level:window.fixtureTrained?4:3,stage:0,xp:window.fixtureTrained?4300:0,
                skills:[1,1,1,1],talents:[],materials:{'001':window.fixtureTrained?1:2},inmana:'0'};
            },
            characterDimensions:async(id,action='read',params={})=>{
              if(fixtureMode==='offline'||!fixtureOwned||id!=='CHR-900001')throw Error('network/offline');
              const revision=window.fixtureDimensionRevision||0;
              const growth=await window.AstralAccountUI.characterGrowth(id,'read',{});
              if(action!=='read'){
                if(params.p_expected!==revision||!params.p_request)throw Error('bad dimension action');
                window.fixtureDimensionRevision=revision+1;
                if(action==='construct')window.fixtureGear=true;
                if(action==='talent')window.fixtureTalent=true;
              }
              const gear=fixtureGearState();
              if(window.fixtureTalent)growth.talents=[1];
              return {growth,revision:window.fixtureDimensionRevision||0,gear,heartstones:window.fixtureTalent?2:12,
                hourglasses:window.fixtureGear?10:20,skillPrices:[null,null,null,null],
                talentPrices:[10,null,null,null],magicPrices:{attack:{construct:10,reforge:10}}};
              function fixtureGearState(){return window.fixtureGear?{attack:{equipped:false,locks:[],affixes:[
               {key:'attack',label:'攻击',value:11,unit:''},{key:'hp',label:'生命',value:41,unit:''},
               {key:'critical',label:'暴击',value:4,unit:'%'}]}}:{}}
            },
            bounty:async(action,args)=>{
              const receipt={state:'settled',rewards:{'001':6}};
              if(action==='read')return {enabled:fixtureBountyEnabled,clears:window.fixtureBountyWon?[{direction:'character_exp',tier:1}]:[]};
              if(action==='sweep')return receipt;
              const done=action==='turn';
              if(done)window.fixtureBountyWon=true;
              return {requestId:args.requestId,index:done?1:0,turns:done?1:0,receipt:done?receipt:null,
                allies:[{id:'ally0',name:'斯蕾缇娅',hp:900,maxHp:900,mp:800,maxMp:800}],
                enemies:[{id:'enemy0',name:'训练魔物',hp:done?0:7000,maxHp:7000}],
                skills:done?[]:[{name:'神羽天击',slot:3,reason:''}]};
            },
            readCatalogOwnership:async()=>fixtureMode==='guest'?{state:'guest'}:
              fixtureMode==='offline'?{state:'unavailable'}:{state:'ready',rows:fixtureOwned?[{character_id:'CHR-900001',level:3}]:[]}};
        """)
    return r.fulfill(path=file)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),args=['--no-sandbox'])
    p=b.new_page(viewport={'width':1280,'height':720},reduced_motion='reduce',has_touch=True)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(12000)
    p.route('**/*',route)
    p.add_init_script(f"""if(location.origin==={json.dumps(host)}){{
      for(const [key,raw] of Object.entries({json.dumps(old)}))localStorage.setItem(key,raw);
      const get=Storage.prototype.getItem;
      window.legacyReads=[];
      Storage.prototype.getItem=function(key){{if(Object.hasOwn({json.dumps(old)},key))legacyReads.push(key);return get.call(this,key)}}
    }}""")
    url=host+'/assets/android-landscape.html'
    p.goto(url)
    assert p.evaluate("typeof AstralCharacterEditor==='undefined' && typeof AstralArchiveStore==='undefined'")
    p.locator('#launchEnter').click(timeout=35000)
    guest=p.get_by_role('button',name='游客进入',exact=True)
    if guest.count() and guest.first.is_visible():guest.first.click()
    p.locator('#launchTitle').wait_for(state='hidden')
    for width,height in [(480,360),(640,400),(640,360),(853,394),(915,422),(980,420),(1280,592)]:
        p.set_viewport_size({'width':width,'height':height})
        assert p.locator('#lobby .astral-topbar').evaluate("""top=>{
          const buttons=[...top.querySelectorAll('.astral-hud-currency,.at-actions button')];
          const boxes=buttons.map(button=>button.getBoundingClientRect());
          const limit=Math.max(30,Math.min(46,innerHeight*.074));
          const heights=buttons.map(button=>parseFloat(getComputedStyle(button,'::before').height));
          const plateWidths=buttons.map(button=>parseFloat(getComputedStyle(button,'::before').width));
          const identity=top.querySelector('.at-identity').getBoundingClientRect();
          const separation=boxes[0].left-identity.right;
          return (innerWidth<600||separation>=innerWidth*.04)&&
            (innerWidth<1200||separation>=innerWidth*.18)&&
            buttons.length===6&&boxes.every((box,i)=>box.width>=48&&box.height>=48&&
            box.left>=0&&box.right<=innerWidth&&(!i||boxes[i-1].right+3<=box.left)&&
            Math.abs(heights[i]-limit)<.5&&
            (i<3||Math.abs(plateWidths[i]-box.width)<.5)&&
            (i<4||box.left-boxes[i-1].right+(box.width-plateWidths[i])/2+
              (boxes[i-1].width-plateWidths[i-1])/2<=4.1));
        }"""),(width,height)
    p.set_viewport_size({'width':1280,'height':720})
    p.evaluate("fixtureMode='ready';dispatchEvent(new Event('astral-account-change'))")
    identity=p.locator('.at-identity')
    identity.get_by_text('200 / 600',exact=True).wait_for()
    identity.click()
    aal=p.get_by_role('dialog',name='个人档案')
    aal.get_by_text('UID 10000001',exact=True).wait_for()
    aal.get_by_role('button',name='权限等级与阶段奖励').click()
    aal.get_by_text('累计 2,900 EXP',exact=False).wait_for()
    aal.get_by_role('button',name='关闭',exact=True).click()
    aal.get_by_role('button',name='编辑个人签名').click()
    aal.get_by_role('textbox',name='个人签名').fill('星光')
    aal.get_by_role('button',name='保存',exact=True).click()
    aal.get_by_role('button',name='返回',exact=True).click()
    identity.click()
    assert aal.get_by_role('button',name='编辑个人签名').inner_text().startswith('星光')
    assert not aal.locator('.at-profile-art').is_visible()
    assert aal.locator('.at-profile-slot .ap-plus').count()==3
    aal.get_by_role('button',name='返回主页',exact=True).click()
    p.evaluate("fixtureOwned=true;dispatchEvent(new Event('astral-account-change'))")
    identity.click()
    aal.locator('.at-profile-art').wait_for()
    aal.locator('.at-profile-slot b').get_by_text('斯蕾缇娅').wait_for()
    # No scrolling through the main panels or overlapping layers on compact or wide screens.
    for w,h in [(480,360),(640,400),(640,360),(853,394),(915,412),(980,420),(1280,591),(1280,720),(1600,720)]:
        p.set_viewport_size(dict(width=w,height=h))
        assert aal.evaluate("""root=>{
          const box=s=>root.querySelector(s).getBoundingClientRect();
          const head=box('.ap-head'),nav=box('.ap-nav'),info=box('.ap-details'),sign=box('.ap-sign'),show=box('.ap-showcase');
          const art=box('.at-profile-art'),faceX=art.left+art.width*.50;
          return root.scrollTop===0 && head.bottom<info.top && info.bottom<sign.top &&
            sign.bottom<show.top && show.bottom<innerHeight && nav.bottom<info.top && nav.left>faceX && faceX<info.left &&
            [...root.querySelectorAll('button')].filter(b=>b.offsetWidth).every(b=>{
              const r=b.getBoundingClientRect();
              return r.left>=0 && r.top>=0 && r.right<=innerWidth+1 && r.bottom<=innerHeight+1 &&
                b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
            })
        }"""), (w,h)
    p.set_viewport_size(dict(width=640,height=400))
    aal.get_by_role('button',name='隐藏界面').click()
    assert aal.locator('.ap-head').is_hidden()
    assert p.evaluate('AstralSettingsReturn.back()') and aal.locator('.ap-head').is_visible()
    aal.get_by_role('button',name='编辑展示角色').click()
    aal.get_by_role('button',name='位置 2',exact=False).click()
    aal.locator('.ap-choices button').first.click()
    assert aal.locator('.at-profile-slot').nth(1).inner_text()=='斯蕾缇娅'
    assert aal.locator('.at-profile-slot b').count()==1
    aal.get_by_role('button',name='更换头像').click()
    aal.locator('.ap-choices button').first.click()
    aal.get_by_role('button',name='编辑档案昵称').click()
    aal.get_by_role('textbox',name='档案昵称').fill('星之旅人')
    aal.get_by_role('button',name='保存',exact=True).click()
    assert aal.locator('.ap-name strong').inner_text()=='星之旅人'
    assert '测试档案' in identity.inner_text()
    panel_bounds=aal.locator('.ap-panels').bounding_box()
    aal.get_by_role('button',name='添加好友').click()
    assert aal.locator('.ap-social').bounding_box()==panel_bounds
    aal.get_by_role('textbox',name='好友 UID').fill('10000001')
    aal.get_by_role('button',name='保存到好友列表').click()
    aal.get_by_text('不能添加自己的 UID。').wait_for()
    aal.get_by_role('textbox',name='好友 UID').fill('10000002')
    aal.get_by_role('button',name='保存到好友列表').click()
    aal.get_by_text('UID 10000002',exact=True).wait_for()
    assert p.evaluate('AstralSettingsReturn.back()') and aal.locator('.ap-panels').is_visible()
    aal.get_by_role('button',name='编辑个人签名').click()
    p.evaluate("fixtureMode='guest';fixtureOwned=false;dispatchEvent(new Event('astral-account-change'))")
    assert aal.is_hidden()
    identity.click()
    assert '星之旅人' not in aal.inner_text() and '星光' not in aal.inner_text()
    assert not aal.locator('.at-profile-art').is_visible()
    aal.get_by_role('button',name='返回主页',exact=True).click()
    p.set_viewport_size(dict(width=1280,height=720))
    p.evaluate("fixtureMode='guest';dispatchEvent(new Event('astral-account-change'))")
    identity.get_by_text('Lv. —',exact=True).wait_for()
    p.evaluate("fixtureMode='ready';dispatchEvent(new Event('astral-account-change'))")
    p.get_by_role('button',name='邮箱',exact=False).first.click()
    mail=p.get_by_role('dialog',name='邮箱',exact=True)
    mail.get_by_role('button',name='星界活力补给',exact=False).click()
    mail.get_by_text('初级活力补充剂',exact=True).wait_for()
    expected=['basic.png','intermediate.png','advanced.png']
    icons="(images)=>Promise.all(images.map(async img=>{await img.decode();return img.src.split('/').pop()}))"
    assert mail.locator('.amb-attachment img').evaluate_all(icons)==expected
    mail.get_by_role('button',name='领取附件',exact=True).click()
    mail.get_by_text('附件已领取',exact=True).wait_for()
    assert mail.get_by_role('button',name='领取附件',exact=True).is_disabled()
    mail.get_by_role('button',name='测试因玛那补给',exact=False).click()
    mail.get_by_text('因玛那',exact=True).wait_for()
    mail.get_by_text('× 1,250',exact=True).wait_for()
    assert p.evaluate('!window.fixtureCurrencyMailClaims')
    mail.get_by_role('button',name='领取附件',exact=True).click()
    mail.get_by_text('附件已领取',exact=True).wait_for()
    assert mail.get_by_role('button',name='领取附件',exact=True).is_disabled()
    assert p.evaluate('window.fixtureCurrencyMailClaims===1')
    mail.get_by_role('button',name='关闭邮箱',exact=True).click()
    p.locator('#lobby .sta-hud').click()
    stamina=p.get_by_role('dialog',name='星界活力')
    stamina.locator('.sta-supplement-icon').first.wait_for()
    assert stamina.locator('.sta-supplement-icon').evaluate_all(icons)==expected
    stamina.get_by_role('button',name='关闭',exact=True).click()
    p.evaluate("fixtureMode='guest';dispatchEvent(new Event('astral-account-change'))")
    # The lobby can only show current-account official art, even after account changes.
    portrait=p.locator('#portrait')
    assert portrait.is_hidden() and portrait.get_attribute('src') is None
    p.evaluate("fixtureMode='ready';fixtureOwned=true;dispatchEvent(new Event('astral-account-change'))")
    p.get_by_role('button',name='切换角色',exact=True).click()
    board=p.locator('dialog.asc-dialog')
    card=board.locator('.asc-card[data-id="CHR-900001"]')
    card.wait_for()
    assert board.get_by_role('button',name='恢复默认看板').count()==0
    assert card.get_attribute('aria-pressed')=='false'
    assert card.evaluate('''el=>{
      const name=el.querySelector('.asc-name').getBoundingClientRect(),box=el.getBoundingClientRect()
      return name.height>0 && name.top>=box.top && name.bottom<=box.bottom+1
    }''')
    card.click()
    board.get_by_role('button',name='确定',exact=True).click()
    portrait.wait_for()
    assert portrait.get_attribute('src')=='assets/lobby-suntrack/slaytia.png'
    for width,height in [(640,400),(1280,591)]:
        p.set_viewport_size(dict(width=width,height=height))
        assert portrait.evaluate('''el=>{
          const box=el.getBoundingClientRect()
          return Math.abs((box.left+box.right)/2-innerWidth*.47)<2 &&
                 Math.abs(box.height-innerHeight*750/740)<2
        }''')
    switch=p.locator('#astralLobbyMemorial')
    scene=p.locator('.astral-lobby-memory-art')
    p.evaluate("window.AstralUpdater={...window.AstralUpdater,memorialPackDownload:()=>window.fixtureMemorialDownload=true}")
    switch.click()
    p.wait_for_function('window.fixtureMemorialDownload===true')
    assert scene.count()==0 and switch.inner_text()=='记忆大厅'
    memorial['installed']=True
    for width,height in [(640,400),(1280,591)]:
        p.set_viewport_size({'width':width,'height':height})
        assert switch.evaluate('''button=>{
            const b=button.getBoundingClientRect(), s=document.querySelector('#lobby #settings').getBoundingClientRect();
            return Math.abs(b.right-s.right)<.5 && b.top>s.bottom && b.height>=44 && b.left>=0;
        }''')
        switch.click()
        scene.wait_for()
        assert scene.evaluate("i=>i.naturalWidth===1536 && i.naturalHeight===864")
        assert switch.inner_text()=='返回大厅' and portrait.is_hidden()
        if os.getenv('ASTRAL_MEMORIAL_SHOTS'):
            p.screenshot(path=Path(os.environ['ASTRAL_MEMORIAL_SHOTS'])/f'memory-{width}x{height}.png')
        if width==640:
            switch.click()
        else:
            assert p.evaluate('AstralSettingsReturn.back()')
        assert scene.count()==0 and portrait.is_visible()
        if os.getenv('ASTRAL_MEMORIAL_SHOTS'):
            p.screenshot(path=Path(os.environ['ASTRAL_MEMORIAL_SHOTS'])/f'lobby-{width}x{height}.png')
    switch.click()
    scene.wait_for()
    p.evaluate("fixtureMode='guest';fixtureOwned=false;dispatchEvent(new Event('astral-account-change'))")
    portrait.wait_for(state='hidden')
    assert portrait.get_attribute('src') is None and scene.count()==0
    switch.click()
    unavailable=p.get_by_role('dialog',name='记忆大厅')
    unavailable.get_by_text('请先选择已持有的看板角色。').wait_for()
    unavailable.get_by_role('button',name='确定',exact=True).click()
    roles=p.locator('#nav button[data-section="角色"]')
    roles.click()
    catalog=p.frame_locator('#androidOfficialCatalog iframe')
    catalog.locator('.rg-card').last.wait_for()
    assert catalog.locator('#catalog-local').count()==0
    assert catalog.locator('.rg-board').count()==0
    assert catalog.get_by_text('斯蕾缇娅',exact=True).count()>0
    catalog.get_by_role('button',name='查看详情',exact=True).click()
    catalog.get_by_role('tab',name='天赋',exact=True).click()
    talent=catalog.get_by_role('tabpanel').locator('.cp-choice button')
    icons=talent.locator('img')
    assert talent.count()==4
    actual='assets/character-roster-v1/talent-star-crystal.png'
    assert sha256((root/actual).read_bytes()).hexdigest()=='546ac7ca48eca8fc0eee7f5de5f9eff375c8dbf65f52e803fa14a7ac52cf6abb'
    for j in range(4):
        talent.nth(j).click()
        assert icons.evaluate_all("(imgs,path)=>imgs.every(i=>i.getAttribute('src')===path && getComputedStyle(i).filter.includes('grayscale(1)'))",actual)
    catalog.get_by_role('tab',name='技能',exact=True).click()
    skill=catalog.get_by_role('tabpanel').locator('.cp-choice img')
    skill.first.evaluate("(img)=>img.decode()")
    assert skill.count()==4 and skill.evaluate_all("(imgs,path)=>imgs.every(i=>i.getAttribute('src')!==path)",actual)
    catalog.get_by_role('tab',name='天赋',exact=True).click()
    for img in icons.all(): img.evaluate("(img)=>img.decode()")
    # Renderer fixture: only an explicit activated flag keeps the original cyan.
    # The live official catalog remains read-only until its account state is available.
    catalog.locator('body').evaluate("""body=>{
      const node=body.appendChild(document.createElement('div'));
      AstralCharacterPlayer.show(node,{accountGrowth:{},talents:[{active:true},{active:false},{},{active:'true'}]},'talent',0,()=>{});
      const isCyan=[...node.querySelectorAll('.cp-talent-crystal')].map(i=>getComputedStyle(i).filter==='none');
      node.remove(); if(String(isCyan)!=='true,false,false,false')throw Error('Wrong activation colors: '+isCyan);
    }""")
    p.evaluate('AstralCatalogHost.close()')
    p.evaluate("fixtureMode='ready';fixtureOwned=true;dispatchEvent(new Event('astral-account-change'))")
    roles.click()
    catalog.locator('.rg-summary .rg-attribute').first.wait_for()
    assert catalog.locator('.rg-summary .rg-attribute').count()==4
    catalog.get_by_role('button',name='设为看板',exact=True).click()
    board.locator('.asc-card[data-id="CHR-900001"][aria-pressed=true]').wait_for()
    board.get_by_role('button',name='取消',exact=True).click()
    roles.click()
    catalog.get_by_role('button',name='查看详情',exact=True).click()
    assert catalog.locator(".detail-footer .glass-grow").count()==0
    assert catalog.locator(".detail-tabs [aria-selected=true]").evaluate("e=>getComputedStyle(e).clipPath")=="none"
    catalog.get_by_role('button',name='角色升级',exact=True).click()
    assert catalog.get_by_role('tab',name='养成',exact=True).get_attribute('aria-selected')=='true'
    growth=catalog.get_by_role('tabpanel')
    growth.get_by_role('button',name='使用魔导书',exact=True).click()
    growth.get_by_text('养成已保存至账号',exact=True).wait_for()
    assert growth.get_by_role('button',name='中级魔导书 · 1',exact=True).is_visible()
    assert catalog.locator('.detail-owned').inner_text()=='Lv.4'
    for width,height in [(1280,720),(915,422),(640,400)]:
        p.set_viewport_size(dict(width=width,height=height))
        for tab,title,count in [('技能','技能养成',4),('天赋','专属天赋',4),('魔装','魔装养成',3)]:
            catalog.get_by_role('tab',name=tab,exact=True).click()
            pane=catalog.get_by_role('tabpanel')
            assert pane.get_by_role('heading',name=title,exact=True).is_visible()
            assert pane.locator('.cp-choice button').count()==count
            assert pane.locator('.cp-choice button').evaluate_all(
              "xs=>xs.every(e=>e.getBoundingClientRect().height>=48&&e.scrollWidth<=e.clientWidth+1)")
            assert pane.evaluate("e=>e.scrollWidth<=e.clientWidth+1")
            assert catalog.locator('.detail-tabs').evaluate(
              "x=>x.getBoundingClientRect().top>document.querySelector('.detail-panel').getBoundingClientRect().top")
    p.set_viewport_size(dict(width=1280,height=720))
    def accept_astral_confirm(frame, expected):
        dlg=frame.get_by_role('dialog', name='星界档案')
        dlg.wait_for()
        assert expected in dlg.locator('.am-body').inner_text()
        dlg.get_by_role('button', name='确定', exact=True).click()
        dlg.wait_for(state='hidden')
    catalog.get_by_role('tabpanel').get_by_role('button',name='构筑魔装',exact=True).click()
    accept_astral_confirm(catalog, '10 个重构沙漏')
    catalog.get_by_role('tabpanel').get_by_text('生命 +41',exact=True).wait_for()
    catalog.get_by_role('tab',name='天赋',exact=True).click()
    catalog.get_by_role('tabpanel').get_by_role('button',name='激活天赋',exact=True).click()
    accept_astral_confirm(catalog, '确认激活')
    assert catalog.get_by_role('tabpanel').get_by_role('button',name='已激活',exact=True).is_disabled()
    assert catalog.get_by_role('tabpanel').locator('[data-active=true]').count()==1
    p.evaluate("fixtureMode='guest';fixtureOwned=false;dispatchEvent(new Event('astral-account-change'))")
    assert p.locator('#androidOfficialCatalog').is_hidden()
    roles.click()
    catalog.get_by_role('button',name='查看详情',exact=True).click()
    catalog.get_by_role('tab',name='魔装',exact=True).click()
    pane=catalog.get_by_role('tabpanel')
    pane.get_by_text('账号魔装资料未同步。',exact=True).wait_for()
    assert pane.get_by_text('生命 +41',exact=True).count()==0
    assert pane.get_by_role('button',name='构筑魔装',exact=True).is_disabled()
    p.evaluate("fixtureMode='ready';fixtureOwned=true;dispatchEvent(new Event('astral-account-change'))")

    p.evaluate('AstralCatalogHost.close()')
    uid=p.locator('#astralPlayerUid')
    assert uid.inner_text()=='UID: 10000001'
    for width,height in [(640,360),(915,422),(1280,720)]:
        p.set_viewport_size(dict(width=width,height=height))
        assert uid.evaluate('e=>{const b=e.getBoundingClientRect(), n=document.querySelector("#nav").getBoundingClientRect();return b.left>=0&&b.left<innerWidth*.15&&b.bottom<n.top&&b.top>innerHeight*.7&&getComputedStyle(e).pointerEvents==="none"}')
    p.evaluate("fixtureUid=10000002;dispatchEvent(new Event('astral-account-change'))")
    assert uid.inner_text()=='UID: 10000002'
    p.evaluate("fixtureMode='guest';dispatchEvent(new Event('astral-account-change'))")
    assert uid.is_hidden() and not uid.text_content()
    p.evaluate("fixtureMode='ready';dispatchEvent(new Event('astral-account-change'))")
    assert uid.is_visible()
    p.locator('#terminalOpen').click()
    t=p.locator('#terminal')
    p.set_viewport_size({'width':853,'height':394})
    assert t.locator('.astral-system-bar').evaluate("""bar=>{
      const back=bar.querySelector('.astral-back-button');
      const buttons=[...bar.querySelectorAll('.astral-hud-currency')];
      const limit=Math.max(28,Math.min(46,innerHeight*.072));
      return buttons.length===3&&back.getBoundingClientRect().height>=48&&buttons.every(button=>
       button.getBoundingClientRect().height>=48&&Math.abs(parseFloat(getComputedStyle(button,'::before').height)-limit)<.5);
    }""")
    cards=t.locator('.u-card-grid button')
    assert cards.evaluate_all("bs=>bs.map(b=>b.getAttribute('aria-label'))")==['讨伐','主线','世界记录','日常委托','大陆悬赏']
    for width,height in [(640,360),(800,360),(915,422),(1280,720)]:
        p.set_viewport_size({'width':width,'height':height})
        assert cards.evaluate_all("""bs=>{
          const [a,b,c,d,e]=bs.map(b=>b.getBoundingClientRect());
          return [a,b,c,d,e].every(r=>r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight)
           && b.right<=a.left&&Math.max(a.bottom,b.bottom)<=Math.min(c.top,d.top,e.top)&&
              e.right<=d.left&&d.right<=c.left&&Math.abs(b.left-e.left)<1&&Math.abs(a.right-c.right)<1;
        }"""),(width,height)
    p.evaluate("fixtureMode='ready';fixtureStoryStep=0;dispatchEvent(new Event('astral-account-change'))")
    t.get_by_role('button',name='大陆悬赏',exact=True).click()
    bounty=t.locator('[data-page="bounty"]')
    bounty.get_by_role('button',name='魔装试炼',exact=True).click()
    bounty.get_by_role('button',name='魔装通用',exact=True).click()
    bounty.get_by_role('button',name='III · 高级',exact=True).click()
    assert bounty.get_by_text('重构沙漏 ×10',exact=True).is_visible()
    assert bounty.get_by_text('推荐 Lv.40（暂定） · 成功消耗体力 20',exact=True).is_visible()
    assert bounty.get_by_role('button',name='魔装重铸',exact=True).count()==0
    assert bounty.get_by_role('button',name='开始挑战',exact=True).is_disabled()
    assert bounty.get_by_role('button',name='扫荡 · 首通后解锁',exact=True).is_disabled()
    p.evaluate('window.fixtureBountyEnabled=true')
    bounty.get_by_role('button',name='同步悬赏状态').click()
    bounty.get_by_role('button',name='基础试炼',exact=True).click()
    bounty.get_by_role('button',name='开始挑战',exact=True).click()
    bounty.get_by_role('button',name='神羽天击',exact=True).click()
    bounty.get_by_text('已入库：中级魔导书 ×6',exact=True).wait_for()
    bounty.get_by_role('button',name='返回悬赏',exact=True).click()
    bounty.get_by_role('button',name='扫荡',exact=True).click()
    bounty.get_by_text('已入库：中级魔导书 ×6',exact=True).wait_for()
    p.evaluate('AstralTerminal.back()')
    t.get_by_role('button',name='主线',exact=True).click()
    story=t.locator('.u-story-screen')
    assert story.locator('.u-story-card').count()==4
    story.locator('.u-story-card img').evaluate_all('(images)=>Promise.all(images.map(image=>image.decode()))')
    story.get_by_role('button',name='主线剧情',exact=False).click()
    story.locator('.u-story-track img').first.evaluate('(image)=>image.decode()')
    story.get_by_role('button',name='下一大章').click()
    story.locator('.u-story-details h3').get_by_text('待开放').wait_for()
    story.get_by_role('button',name='上一大章').click()
    story.get_by_role('button',name='序章',exact=False).click()
    locked=story.get_by_role('button',name='02 序章（2）',exact=False)
    assert locked.is_disabled()
    story.get_by_role('button',name='01 序章（1）',exact=False).click()
    story.get_by_role('button',name='完成本节 · 150 EXP',exact=True).click()
    story.get_by_text('进度 1 / 3').wait_for()
    assert locked.is_enabled()
    assert p.evaluate('fixtureStoryStep')==1
    for target in ('volumes','hub',''):
        t.get_by_role('button',name='返回',exact=True).click()
        assert story.get_attribute('data-page')==target
    p.evaluate("fixtureMode='guest';dispatchEvent(new Event('astral-account-change'))")
    t.get_by_role('button',name='世界记录',exact=True).click()
    p.locator('.aw-region').wait_for()
    assert p.locator('.aw-region h2').inner_text()=='神之谷'
    assert '星桥训练区' in p.locator('.aw-region').inner_text()
    assert not p.locator('.aw-directory').is_visible()
    assert '旧私人记录' not in p.locator('.aw-world').inner_text()
    p.get_by_role('button',name='物品记录，20 条记录').click()
    assert p.locator('.aw-list button').count()==20
    search=p.get_by_role('searchbox',name='搜索记录')
    for number,name,stars in [('014','初级贝果',2),('015','中级贝果',3),('016','高级贝果',5),
                              ('017','新翠之愿',2),('018','湛蓝之愿',3),('019','圣洁之愿',5),('020','重构沙漏',5)]:
        search.fill(number)
        entry=p.locator('.aw-list button')
        assert entry.count()==1 and name in entry.inner_text()
        entry.click()
        assert p.locator('.aw-item-record h2').inner_text()==name
        assert p.locator('.aw-quality img').count()==stars
        p.locator('.aw-item-hero > img').evaluate('image=>image.decode()')
    assert '魔装构筑' in p.locator('.aw-item-record').inner_text()
    assert '魔装重铸' in p.locator('.aw-item-record').inner_text()
    p.evaluate('returnLobby()')
    t.wait_for()
    t.get_by_role('button',name='讨伐',exact=True).click()
    p.wait_for_function("history.state?.workspace==='讨伐'")
    p.locator('.ahs-card').first.click() if p.locator('.ahs-card').count() else p.get_by_text('星桥演练',exact=False).first.click()
    p.get_by_role('button',name='选择出战角色 ›').click()
    p.get_by_text('登录并持有正式角色后即可编队。',exact=True).last.wait_for()
    assert p.locator('.aht-demo,.aht-pick').count()==0
    for mode,owned,expected in [('ready',False,'当前账号尚未持有已发行角色。'),('offline',True,'暂时无法同步官方角色，请重试。')]:
        p.evaluate("([mode,owned])=>{fixtureMode=mode;fixtureOwned=owned;dispatchEvent(new Event('astral-account-change'))}",[mode,owned])
        p.get_by_text(expected,exact=True).last.wait_for()
        assert p.locator('.aht-pick').count()==0
    p.evaluate("fixtureMode='ready';fixtureOwned=true;dispatchEvent(new Event('astral-account-change'))")
    p.locator('.aht-pick').filter(has_text='斯蕾缇娅').wait_for(state='attached')
    p.locator('.aht-card').first.click()
    p.locator('.aht-pick').filter(has_text='斯蕾缇娅').click()
    p.get_by_role('button',name='确认出战 ›').click()
    commands=p.locator('.apb-actions button')
    commands.first.wait_for(timeout=20000)
    assert commands.locator('strong').all_text_contents()==['空之镰·裁断','空域魔枪','虚空置换','神羽天击']
    p.locator('.apb-card.ally .apb-portrait').wait_for()
    commands.first.click()
    p.wait_for_function("document.querySelector('.apb-turn').textContent!=='行动 0'")
    p.evaluate("fixtureMode='guest';dispatchEvent(new Event('astral-account-change'))")
    p.get_by_text('登录并持有正式角色后即可编队。',exact=True).last.wait_for()
    assert p.locator('.apb-actions,.aht-pick').count()==0
    assert p.evaluate('legacyReads')==[]
    for key,value in old.items():assert p.evaluate('(key)=>localStorage[key]',key)==value
    assert not errors,errors
    p.goto(url+'#'+quote('角色编辑'))
    p.locator('#androidOfficialCatalog iframe').wait_for(state='attached')
    assert p.evaluate("typeof AstralArchiveStore==='undefined'")
    b.close()
    print('Official-only: real entry, catalog, 4 landscape sizes, legacy bytes untouched, guest/unowned/offline, real battle code and account change.')
