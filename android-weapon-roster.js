/* Weapon archive and read-only account material inventory. */
(() => {
  'use strict';
  const section='武器系统';
  const elements=['火','水','风','雷','冰','草','地','光','暗','空数'];
  const assets='assets/character-roster-v1/';
  const fallback='assets/navigation/weapon.png';
  const collator=new Intl.Collator('zh-CN',{numeric:true});
  const scalar=v=>typeof v==='string'||typeof v==='number'?String(v).trim():'';
  const first=(...v)=>v.map(scalar).find(Boolean)||'';
  const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  const validArt=v=>typeof v==='string'&&/^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(v);
  const elementIcon=e=>elements.includes(e)?'assets/elements/'+encodeURIComponent(e)+'.webp':'';
  function records(list){
    const result=[];
    (Array.isArray(list)?list:[]).forEach((c,index)=>{
      if(!obj(c))return;
      const e=c.equipment||{},cp=c.characterType==='companion'?c.companionProfile472||{}:{};
      const owner=first(cp.name,c.name)||'未命名角色';
      const ownerArt=[cp.avatar,c.avatar,cp.portrait,c.portrait].find(validArt)||'';
      const snapshot=JSON.stringify(e);
      function add(raw,slot,kind,legacy={}){
        const w=obj(raw)?raw:{};
        const artwork=[w.artwork,w.image].find(validArt)||'';
        const name=first(w.name,legacy.name), attack=first(w.attack,w.baseAttack);
        const damage=first(w.elementDamage), inherent=first(w.inherentEffect,w.effect,legacy.effect), resonance=first(w.resonanceEffect);
        const progress=scalar(legacy.progress);
        const levelStr=(Number(progress)>0?progress:'')||first(w.level);
        const level=levelStr!==''&&/^\d+$/.test(levelStr)&&Number.isSafeInteger(Number(levelStr))?Number(levelStr):null;
        if(![name,attack,damage,inherent,resonance,artwork,scalar(w.inherentName),scalar(w.resonanceName)].some(Boolean))return;
        const selected=e.activeWeapon255;
        const active=(selected?selected.kind===kind&&JSON.stringify(selected.slot)===JSON.stringify(slot):kind==='exclusive')&&w.equipped!==false;
        result.push({snapshot,index,kind,slot,active,id:JSON.stringify([index,scalar(c.id),kind,slot]),name:name||'未命名武器',owner,element:first(w.element,w.elementType).replace(/元素$/,'').replace(/^木$/,'草'),type:first(w.generationWeaponType,w.weaponType,w.type,legacy.type),
          stars:Number(first(w.stars,w.star,w.starLevel)),role:first(w.generationRole,w.role),attack,damage,inherent,inherentName:first(w.inherentName),resonance,resonanceName:first(w.resonanceName),level,artwork,ownerId:scalar(c.id),ownerArt});
      }
      add(e.exclusive,'专属','exclusive',{name:first(cp.weaponName,c.weaponName),effect:first(cp.weaponEffect,cp.weaponAbility,c.weaponAbility,c.weaponEffect),type:first(cp.weaponType,c.weaponType),progress:e.progression46?.weapon?.level});
      if(obj(e.slots))for(const [type,items] of Object.entries(e.slots))if(Array.isArray(items))items.forEach((w,i)=>add(w,[type,i],'slot',{type}));
      if(obj(e.weapons)||Array.isArray(e.weapons))for(const [key,w] of Object.entries(e.weapons))add(w,key,'weapon');
    });
    return result;
  }
  function visible(items,{element='',type='',desc=true}={}){
    return items.filter(w=>(!element||w.element===element)&&(!type||w.type===type)).sort((a,b)=>{
      if(a.level===null&&b.level!==null)return 1;
      if(a.level!==null&&b.level===null)return -1;
      return ((a.level??0)-(b.level??0))*(desc?-1:1)||collator.compare(a.name,b.name)||collator.compare(a.owner,b.owner);
    });
  }
  let s=null;
  function node(tag,cls,label,parent){
    const el=document.createElement(tag);el.className=cls;
    if(label!=null)el.textContent=label;
    parent?.append(el);return el;
  }
  function button(cls,label,parent,fn){
    const el=node('button',cls,label,parent);el.type='button';el.onclick=fn;return el;
  }
  function image(parent,cls,src,alt=''){
    const img=node('img',cls,null,parent);img.alt=alt;img.draggable=false;img.src=src;return img;
  }
  function art(w,wrap){
    const img=image(wrap,'awr-art'+(w.artwork?'':' awr-fallback'),w.artwork||fallback);
    if(w.artwork)img.onerror=()=>{img.onerror=null;img.classList.add('awr-fallback');img.src=fallback;};
    return img;
  }
  function rating(parent,w){
    if(!Number.isInteger(w.stars)||w.stars<1||w.stars>5)return;
    const row=node('span','awr-rating',null,parent);
    row.setAttribute('aria-label',w.stars+'星');
    for(let i=0;i<w.stars;i++)image(row,'','assets/recruitment/startrack/rating-star.png');
  }
  function showCard(w){
    s.selected=w.id;
    paintDetails(s.host.querySelector('.awr-split-detail'),w);
    for(const c of s.host.querySelectorAll('.awr-card'))c.setAttribute('aria-pressed',String(c.dataset.weapon===w.id));

  }
  function drawFilters(panel){
    const box=node('div','awr-filterbox',null,panel);
    const distinct=k=>[...new Set(s.items.map(w=>w[k]).filter(Boolean))].sort(collator.compare);
    const draw=(key,label,options)=>{
      const group=node('div','awr-options',null,box);group.setAttribute('role','group');group.setAttribute('aria-label',label);
      node('strong','',label,group);
      for(const v of ['',...options]){
        const el=button('awr-chip',v||'全部',group,()=>{s.filters[key]=v;s.scroll=0;render();});
        el.setAttribute('aria-pressed',String(s.filters[key]===v));el.dataset.filterKey=key;
      }
    };
    draw('element','元素',distinct('element'));
  }
  function drawOfficialWeapon(pane,view){
    const model=window.AstralWeaponGrowth;
    const data=view.weaponData;
    if(!model)return;
    const wrap=node('section','awr-official-weapon',null,pane);
    const {weapon}=model,owned=data?.weapon;
    wrap.setAttribute('aria-label',weapon.name+'档案');
    const label=n=>Number(n).toLocaleString('zh-CN');
    const overview=node('div','awr-weapon-overview',null,wrap);
    const illustration=image(overview,'awr-weapon-illustration',weapon.artwork,weapon.name+'武器原画');
    illustration.width=1536;
    illustration.height=1024;
    illustration.decoding='async';
    illustration.onerror=()=>{illustration.remove();overview.classList.add('awr-weapon-art-missing');};
    const copy=node('div','awr-weapon-copy',null,overview);
    node('h3','',weapon.name+' · ★★★★★ · 空数 · '+weapon.type,copy);
    const stats=model.stats(owned?.level??1);
    node('p','',`攻击 +${stats.attack}　空数伤害 +${stats.elementDamage}%　暴击率 +${stats.critRate}%　暴击伤害 +${stats.critDamage}%`,copy);
    node('p','',weapon.passive,copy);
    node('p','',weapon.resonance,copy);
    if(!data?.enabled){
      node('p','awr-material-hint','武器资料预览 · 领取、装备和培养待开放。',wrap);
      return;
    }
    const status=node('p','',view.weaponNotice||'',wrap);
    status.setAttribute('role','status');
    const controls=node('div','awr-weapon-actions',null,wrap);
    const disabled=view.weaponBusy||!view.actor()||navigator.onLine===false;
    const action=(title,fn,lock=false)=>{
      const b=button('awr-pill',title,controls,fn);
      b.disabled=disabled||lock;
      return b;
    };
    if(view.pendingWeapon){
      action('重试上次操作',()=>view.mutateWeapon());
      return;
    }
    if(!owned){
      node('p','','斯蕾缇娅羁绊 Lv.20 后可领取一次。',wrap);
      action('领取'+weapon.name,()=>view.mutateWeapon('claim'),!data.eligible);
      return;
    }
    const cap=model.caps[owned.stage];
    node('p','',`Lv.${owned.level} / ${cap}　进阶 ${owned.stage}/2　已存经验 ${label(owned.xp)}　因玛那 ${data.inmana}`,wrap);
    action(owned.equipped?'卸下':'装备给斯蕾缇娅',()=>view.mutateWeapon(owned.equipped?'unequip':'equip'));
    if(owned.level===50)return;
    if(owned.level===cap){
      const price=model.costs[owned.stars][owned.stage];
      action(`进阶 · 虹石 ×${price.stones} + ${label(price.inmana)} 因玛那`,
        ()=>view.mutateWeapon('ascend'),(data.materials['005']||0)<price.stones||BigInt(data.inmana)<BigInt(price.inmana));
      return;
    }
    const quantities={};
    const fields=node('div','awr-train-fields',null,wrap);
    for(const m of (view.materials||[]).filter(m=>m.kind==='weapon-xp')){
      const row=node('label','',m.name+' ',fields),input=node('input','',null,row);
      input.type='number';input.min='0';input.step='1';input.max=String(Math.min(data.materials[m.id]||0,999));input.value='0';
      input.disabled=disabled||input.max==='0';
      quantities[m.id]=input;
    }
    const summary=node('p','',null,wrap);
    summary.setAttribute('aria-live','polite');
    let selection={};
    const train=action('确认强化',()=>view.mutateWeapon('train',selection),true);
    function update(){
      train.disabled=true;
      selection={};
      for(const [id,input] of Object.entries(quantities)){
        if(!input.validity.valid){summary.textContent='强化石数量超出可用范围。';return;}
        if(Number(input.value)>0)selection[id]=Number(input.value);
      }
      if(!Object.keys(selection).length){summary.textContent='选择强化石以查看消耗预览。';return;}
      const plan=model.preview(owned,selection);
      summary.textContent=`Lv.${owned.level} → Lv.${plan.level}　经验 +${label(plan.effective)}　保留 ${label(plan.xp)}　消耗 ${label(plan.inmana)} 因玛那`+
        (plan.wasted?'　满级溢出 '+label(plan.wasted)+' 点经验不计费':'');
      train.disabled=disabled||BigInt(data.inmana)<BigInt(plan.inmana);
    }
    action('自动添加',()=>{
      const need=model.required(owned.level,owned.stars)-owned.xp;
      let left=need;
      const ids=Object.keys(quantities).reverse();
      for(const id of ids){
        const input=quantities[id],q=Math.min(Number(input.max),Math.floor(left/model.xp[id]));
        input.value=String(q);left-=q*model.xp[id];
      }
      if(left>0){
        const extra=ids.reverse().find(id=>Number(quantities[id].value)<Number(quantities[id].max));
        if(extra)quantities[extra].value=String(Number(quantities[extra].value)+1);
      }
      update();
    });
    for(const input of Object.values(quantities))input.addEventListener('input',update);
    update();
  }
  function drawSupplies(stage,view){
    const pane=node('section','awr-panel awr-supplies',null,stage);
    pane.setAttribute('aria-label','武器养成材料');
    const heading=node('header','awr-material-head',null,pane);
    node('h2','asu-section','武器养成材料',heading);
    const status=node('span','awr-material-status',view.inventoryStatus,heading);
    status.setAttribute('role','status');
    const actions=node('div','awr-material-actions',null,heading);
    if(view.actor()){
      const refresh=button('awr-pill','同步库存',actions,()=>view.syncInventory({focus:true}));
      refresh.disabled=view.inventoryBusy||navigator.onLine===false;
    }else button('awr-pill','登录账号',actions,()=>window.AstralAccountUI?.open());
    if(view.openBounty){
      button('awr-pill','武器培养悬赏',actions,()=>view.openBounty('weapon_exp'));
      button('awr-pill','武器进阶悬赏',actions,()=>view.openBounty('weapon_ascension'));
    }
    if(view.catalogFailed)button('awr-pill','重试材料加载',actions,()=>view.syncInventory({focus:true}));
    const list=node('ul','awr-material-grid',null,pane);
    for(const material of view.materials||[]){
      const isXp=material.kind==='weapon-xp';
      const card=node('li','awr-material-card',null,list);
      card.dataset.material=material.id;
      const picture=image(card,'awr-material-art',material.icon);
      picture.onerror=()=>{picture.hidden=true};
      const copy=node('div','awr-material-copy',null,card);
      node('strong','',material.name,copy);
      node('span','awr-material-effect',isXp?'武器经验 +'+material.xp.toLocaleString('zh-CN'):'武器突破材料',copy);
      const count=view.amounts?.get(material.id);
      node('span','awr-material-count',count===undefined?'持有 —':'持有 '+count.toLocaleString('zh-CN'),copy);
    }
    drawOfficialWeapon(pane,view);
  }
  function syncAccountMaterials(view){
    let revision=0,loadCatalog=null;
    const api=window.AstralAccountUI;
    const online=()=>!document.hidden&&navigator.onLine!==false;
    const live=()=>s===view&&view.host.isConnected;
    view.actor=()=>api?.state()?.account?.user_id;
    view.inventoryStatus='正在加载材料…';
    const reload=async({focus=false}={})=>{
      if(!live()||view.weaponBusy)return;
      const owner=view.actor(),ticket=++revision;
      const valid=()=>live()&&ticket===revision&&view.actor()===owner;
      view.amounts=null;
      view.weaponData=null;
      view.inventoryBusy=!!owner&&online();
      view.inventoryStatus=owner?(online()?'正在同步库存…':'离线，库存未同步'):'登录后查看库存';
      if(focus)view.focusMaterialRefresh=true;
      render();
      try{
        if(!view.materials){
          loadCatalog??=window.AstralMaterials.load().then(rows=>rows.filter(
            row=>row.kind==='weapon-xp'||row.kind==='weapon-ascension'
          )).finally(()=>{loadCatalog=null});
          const materials=await loadCatalog;
          if(!valid())return;
          view.materials=materials;
          view.catalogFailed=false;
        }
        if(!owner||!online())return;
        const state=await api.weaponGrowth?.();
        if(!valid()||!online())return;
        const rows=state?.enabled?view.materials.map(m=>({id:m.id,amount:state.materials[m.id]??0})):
          await api.materialInventory();
        if(!valid()||!online())return;
        const amounts=new Map(rows.map(row=>[row.id,row.amount]));
        if(!view.materials.every(row=>Number.isSafeInteger(amounts.get(row.id))&&amounts.get(row.id)>=0))
          throw Error('Weapon material inventory incomplete');
        view.weaponData=state;
        view.amounts=amounts;
        view.inventoryStatus='账号库存';
      }catch{
        if(!valid())return;
        view.catalogFailed=!view.materials;
        view.inventoryStatus=view.catalogFailed?'材料图鉴加载失败':'库存同步失败';
      }finally{
        if(valid()){
          view.inventoryBusy=false;
          render();
          if(view.focusMaterialRefresh){
            view.focusMaterialRefresh=false;
            view.host.querySelector('.awr-material-actions button:not([disabled])')?.focus({preventScroll:true});
          }
        }
      }
    };
    view.mutateWeapon=async(action,stones)=>{
      if(!live()||view.weaponBusy||!online()||!view.actor()||!api?.weaponGrowth)return;
      const owner=view.actor(),ticket=++revision;
      const request=view.pendingWeapon??{action,payload:{p_request:crypto.randomUUID(),
        ...(action==='claim'?{}:{p_expected:view.weaponData.weapon.serial}),
        ...(action==='train'?{p_stones:stones}:{})}};
      view.pendingWeapon=request;
      view.weaponBusy=true;
      view.weaponNotice='正在提交…';
      render();
      try{
        await api.weaponGrowth(request.action,request.payload);
        if(!live()||revision!==ticket||owner!==view.actor())return;
        view.pendingWeapon=null;
        view.weaponNotice='武器数据已保存。';
        void window.AstralWallet?.refresh();
      }catch(e){
        if(!live()||revision!==ticket||owner!==view.actor())return;
        const messages={WEAPON_STALE:'武器数据已变化，请按最新状态重新操作。',WEAPON_ALREADY_CLAIMED:'该武器已领取。',
          WEAPON_BOND_REQUIRED:'斯蕾缇娅羁绊未达到 Lv.20。',WEAPON_NOT_OPEN:'武器养成尚未开放。',
          WEAPON_ASCENSION_LOCKED:'未达到进阶条件。',WEAPON_LEVEL_CAP:'已达到当前等级上限。',
          WEAPON_NOT_OWNED:'当前账号尚未持有此武器。',WEAPON_REQUEST_CONFLICT:'提交已失效，请同步后重试。',
          AMI_INSUFFICIENT_MATERIALS:'强化材料不足。',WALLET_INSUFFICIENT_BALANCE:'因玛那不足。'};
        if(messages[e.code])view.pendingWeapon=null;
        view.weaponNotice=messages[e.code]||'提交结果未确认，可重试原操作。';
      }finally{
        if(live()&&revision===ticket&&owner===view.actor()){
          view.weaponBusy=false;
          if(view.pendingWeapon)render();else void reload();
        }
      }
    };
    const refresh=()=>void reload();
    const changeAccount=()=>{
      ++revision;view.pendingWeapon=null;view.weaponNotice='';view.weaponBusy=false;refresh();
    };
    window.addEventListener('astral-account-change',changeAccount);
    for(const event of ['offline','online'])window.addEventListener(event,refresh);
    document.addEventListener('visibilitychange',refresh);
    view.syncInventory=reload;
    view.cleanup=()=>{
      ++revision;
      window.removeEventListener('astral-account-change',changeAccount);
      for(const event of ['offline','online'])window.removeEventListener(event,refresh);
      document.removeEventListener('visibilitychange',refresh);
    };
    refresh();
  }
  function drawList(stage){
    const panel=node('section','awr-panel awr-list',null,stage);
    const toolbar=node('div','awr-toolbar',null,stage.parentNode.querySelector('.awr-controls'));
    const filtered=s.open||s.filters.type||s.filters.element;
    const filter=button('awr-pill',null,toolbar,()=>{s.open=!s.open;render();});
    image(filter,'awr-mini',assets+'toolbar-filter-'+(filtered?'active':'default')+'.png');
    node('span','','元素筛选',filter);filter.setAttribute('aria-label','元素筛选');filter.setAttribute('aria-expanded',String(s.open));filter.classList.toggle('awr-active',Boolean(filtered));
    const sort=button('awr-pill',null,toolbar,()=>{s.filters.desc=!s.filters.desc;s.scroll=0;render();});
    image(sort,'awr-mini',assets+'toolbar-level.png');
    node('span','','等级',sort);const arrow=node('span','awr-dir',s.filters.desc?'↓':'↑',sort);arrow.setAttribute('aria-hidden','true');
    sort.setAttribute('aria-label','等级排序，当前'+(s.filters.desc?'从高到低':'从低到高'));
    if(s.open)drawFilters(panel);
    const items=visible(s.items,s.filters).filter(w=>!s.group||s.kind(w.type)===s.group);
    const shown=items.find(w=>w.id===s.selected)||items[0];s.selected=shown?.id||null;
    const summary=node('div','awr-summary',null,panel);
    node('h2','asu-section','武器列表',summary);
    node('strong','awr-summary-count',String(items.length),summary).setAttribute('aria-live','polite');
    const grid=node('div','awr-grid',null,panel);grid.setAttribute('aria-label','武器列表');
    stage.classList.toggle('awr-is-empty',items.length===0);
    stage.classList.toggle('awr-is-sparse',items.length>0&&items.length<=3);
    grid.style.setProperty('--awr-visible-columns',String(Math.max(1,Math.min(4,items.length))));
    if(!items.length){
      grid.hidden=true;
      const empty=node('div','awr-empty-center',null,panel);
      image(empty,'awr-empty-icon',fallback);
      node('h2','',s.items.length?'没有符合筛选的武器':'暂无可展示的武器',empty);
      node('p','',s.items.length?'清除筛选可查看其他武器。':'当前版本尚未接入官方武器库存。',empty);
      if(s.items.length)button('asu-action','清除筛选',empty,()=>{s.group='';s.filters.type='';s.filters.element='';s.open=false;s.scroll=0;render();s.host.querySelector('.awr-toolbar button')?.focus({preventScroll:true})});
    }
    for(const w of items){
      const el=button('awr-card',null,grid,()=>showCard(w));
      el.dataset.weapon=w.id;el.setAttribute('aria-pressed',String(w.id===s.selected));el.setAttribute('aria-label',w.name+' · '+w.owner);
      const frame=node('span','awr-frame',null,el);art(w,frame);
      const src=elementIcon(w.element);
      if(src)image(frame,'awr-element',src,w.element+'元素').title=w.element+'元素';

      const meta=node('span','awr-meta',null,el);
      node('span','awr-card-name',w.name,meta);
      rating(meta,w);
      if(w.level!==null)node('span','awr-card-level','Lv.'+w.level,meta);
    }
    if(shown)paintDetails(node('section','awr-panel awr-split-detail',null,stage),shown);
    grid.scrollTop=s.scroll;grid.onscroll=()=>{if(s&&grid.isConnected)s.scroll=grid.scrollTop;};
  }
  function paintDetails(pane,w){
    if(!pane)return;
    pane.replaceChildren();pane.setAttribute('aria-label','武器详情');
    if(!w){node('p','awr-empty','选择武器后显示详情',pane);return;}
    const top=node('section','awr-hero-info',null,pane);
    const hero=node('div','awr-hero',null,top);art(w,hero);
    const info=node('article','awr-info',null,top);
    rating(node('h2','',w.name,info),w);
    const tags=node('div','awr-tags',null,info);
    if(w.element){
      const tag=node('span','awr-tag',null,tags),src=elementIcon(w.element);
      if(src)image(tag,'awr-mini',src);
      node('span','',w.element,tag);
    }
    for(const label of [s.kind(w.type)||w.type,w.role,w.level===null?'':'Lv.'+w.level])if(label)node('span','awr-tag',label,tags);

    const rows=node('dl','awr-stats',null,info);
    const damage=w.damage&&/^[+-]?\d+(?:\.\d+)?$/.test(w.damage)?(Number(w.damage)>0&&!w.damage.startsWith('+')?'+':'')+w.damage+'%':w.damage;
    for(const [label,value] of [['基础攻击',w.attack],[(w.element?w.element+'属性伤害':'元素伤害加成'),damage]]){
      const row=node('div','awr-stat',null,rows);const term=node('dt','',label,row);const icon=image(term,'awr-stat-icon',assets+(label==='基础攻击'?'icon-attack.png':'icon-star.png'));term.prepend(icon);node('dd','',value||'未记录',row);
    }
    const tabs=node('div','awr-abilities',null,info);
    const effect=node('section','awr-description',null,info);
    function selectAbility(i){
      const [name,body]=i?[w.resonanceName,w.resonance]:[w.inherentName,w.inherent];
      Array.from(tabs.children).forEach((btn,j)=>btn.setAttribute('aria-pressed',String(i===j)));
      effect.replaceChildren();
      if(name)node('strong','',name,effect);
      node('p','',body||'未记录',effect);
    }
    ['固有能力','共鸣效果'].forEach((label,i)=>button('asu-tab',label,tabs,()=>selectAbility(i)));
    selectAbility(0);
    const footer=node('footer','awr-equipped',null,info);
    const owner=node('div','awr-equipped-owner',null,footer);
    if(w.ownerArt){const a=image(owner,'awr-owner-art',w.ownerArt);a.onerror=()=>a.remove();}
    node('strong','awr-owner',w.owner+(w.active?' · 已装备':' · 未装备'),owner);
    window.AstralLoadout?.controls(pane,w,()=>{s.items=records(s.read());render()});
  }
  function drawTypeTabs(header){
    const types=['','单手剑','大剑','长柄','弓','魔法器'];
    function kind(t){
      if(/单手剑|短剑/.test(t))return '单手剑';
      if(/大剑|巨剑|双手剑|重剑/.test(t))return '大剑';
      if(/长柄|长枪|长矛|长镰|戟/.test(t))return '长柄';
      if(/弓/.test(t))return '弓';
      if(/法器|魔导书|法杖|法球/.test(t))return '魔法器';
      return '';
    }
    const tabs=node('div','asu-tabs',null,header);tabs.setAttribute('aria-label','武器分类');
    for(const type of types){const x=button('asu-tab',type||'全部',tabs,()=>{s.group=type;s.filters.type='';s.scroll=0;render()});x.setAttribute('aria-pressed',String(s.group===type))}
    return kind;
  }
  function render(){
    if(!s)return;
    if(s.detail){s.selected=s.detail;s.detail=null;}
    s.host.replaceChildren();
    const stage=node('section','awr-stage',null,s.host);stage.setAttribute('aria-label','武器');
    const top=node('div','awr-top',null,stage);
    const header=node('header','awr-head',null,top);
    const b=button('awr-back astral-back-button',null,header,()=>{if(!back())s.leave();});
    b.setAttribute('aria-label','返回星辉大厅');
    node('h1','awr-title','武器',header);
    window.AstralFourChrome?.enhance(header,()=>s.home());
    if(s.accountMaterials){drawSupplies(stage,s);return;}
    const tools=node('div','awr-controls',null,top);
    s.kind=drawTypeTabs(tools);
    drawList(node('div','awr-split',null,stage));
  }
  function sync(next=history.state){
    if(!s)return;
    const last=s.detail;s.detail=next?.weaponCard??null;render();
    if(last&&!s.detail)Array.from(s.host.querySelectorAll('.awr-card')).find(el=>el.dataset.weapon===last)?.focus({preventScroll:true});
  }
  function back(){
    const dialog=document.querySelector('dialog.loadout-dialog[open]');
    if(dialog){dialog.close();return true;}
    if(!s)return false;
    if(s.detail){history.back();return true;}
    if(s.open){s.open=false;render();return true;}
    return false;
  }
  function unmount(){s?.cleanup?.();s=null;}
  window.AstralWeaponRoster=Object.freeze({
    mount(host,{read=()=>[],leave,home=leave,accountMaterials=false,openBounty}){
      unmount();
      host.classList.add('awr-workspace');
      s={host,leave,home,read,accountMaterials,openBounty,items:accountMaterials?[]:records(read()),detail:null,
        selected:null,group:'',scroll:0,open:false,filters:{element:'',type:'',desc:true}};
      if(accountMaterials)syncAccountMaterials(s);else sync();
    },
    unmount,sync,back,records,visible,elementIcon
  });
})();
