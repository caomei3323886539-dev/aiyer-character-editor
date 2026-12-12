/* Read-only inventory view: existing archive records, never a separate item store. */
(() => {
  'use strict';
  const base='assets/backpack-v1/';
  const tabs=['全部','材料','消耗品','任务物品'];
  const tabIcons=['all','material','consumable','quest'];
  const aliases=new Map([['材料','材料'],['material','材料'],['materials','材料'],['消耗品','消耗品'],['consumable','消耗品'],['consumables','消耗品'],['任务道具','任务物品'],['任务物品','任务物品'],['quest','任务物品']]);
  const art={材料:'item-material',消耗品:'item-consumable',任务物品:'item-quest',全部:'item-general'};
  const tones={材料:'blue',消耗品:'violet',任务物品:'teal',全部:'blue'};
  const scalar=v=>typeof v==='string'||typeof v==='number'?String(v).trim():'';
  const record=v=>v!=null&&typeof v==='object'&&!Array.isArray(v);
  const imageSrc=v=>typeof v==='string'&&/^data:image\/(?:png|webp|jpeg|gif);base64,[a-z0-9+/=]+$/i.test(v)?v:'';
  function inventory(profile){
    const bag=profile?.backpack??profile?.inventory??profile?.resources??profile?.equipment?.inventory;
    const items=[];
    const add=(row,group='',key='')=>{
      if(!record(row)&&!scalar(row))return;
      if(!record(row))row=key?{name:key,qty:row}:{name:row};
      const category=scalar(row.category??row.type)||group;
      const label=scalar(row.name??row.title??row.label)||key;
      const qty=scalar(row.qty??row.quantity??row.count??row.amount),quality=scalar(row.quality??row.rarity??row.stars);
      const note=scalar(row.note??row.description??row.use),source=scalar(row.source??row.obtain??row.obtainFrom);
      if(!label&&!qty&&!note)return;
      items.push({name:label||'未命名物品',category:aliases.get(category)??category,tab:aliases.get(category)??'全部',qty,note,...(source?{source}:{}),...(quality?{quality}:{}),image:imageSrc(row.image??row.icon)});
    };
    const read=(data,group='')=>{
      if(Array.isArray(data)){data.forEach(row=>add(row,group));return;}
      if(!record(data))return;
      if('name' in data||'title' in data||'label' in data){add(data,group);return;}
      for(const [key,value] of Object.entries(data)){
        if(['currency','categories','items','capacity'].includes(key))continue;
        if(Array.isArray(value))value.forEach(row=>add(row,key));
        else if(record(value)&&aliases.has(key)&&!['name','title','label','qty','quantity','count','amount'].some(field=>field in value))read(value,key);
        else add(value,group,key);
      }
    };
    read(record(bag)?bag.categories??bag.items??bag:bag);
    return {items,currency:scalar(bag?.currency)};
  }
  let cleanup=null;
  function unmount(){cleanup?.();cleanup=null}
  function mount(root,{read,leave,preferred}){
    unmount();
    root.classList.add('abp-workspace');
    const {list,active}=read();
    const profiles=list.filter(record);
    let profile=profiles.find(c=>preferred!=null&&String(c.id)===String(preferred))??profiles.find(c=>active!=null&&String(c.id)===String(active))??profiles[0];
    let loading=true,failed=false,data={items:[],currency:''},tab='全部',selected=null,quality=-1,qualityKey='';
    const node=(tag,cls,txt,parent)=>{const el=document.createElement(tag);el.className=cls;if(txt!=null)el.textContent=txt;parent?.append(el);return el;};
    const button=(cls,label,parent,click)=>{const el=node('button',cls,label,parent);el.type='button';el.onclick=click;return el;};
    const icon=(item,parent,cls)=>{
      const fallback=base+art[item.tab]+'.png',img=node('img',cls,null,parent);
      img.alt='';img.draggable=false;
      if(item.catalogOnly)img.onerror=()=>{img.hidden=true;img.parentElement?.setAttribute('data-image-error','资源缺失')};else if(item.image)img.onerror=()=>{img.onerror=null;img.src=fallback;};
      img.src=item.image||fallback;
    };
    const stage=node('section','abp-stage abp-confirmed',null,root);stage.setAttribute('aria-label','背包');
    const chrome=window.AstralFourChrome;
    if(chrome)chrome.mount(stage,{title:'背包',back:leave,home:leave});
    else {
      const header=node('header','abp-fallback-head',null,stage);
      button('abp-back astral-back-button',null,header,leave).setAttribute('aria-label','返回星辉大厅');
      node('h1','','背包',header);
    }
    const categories=node('div','abp-categories',null,stage);
    const filters=node('div','abp-tabs',null,categories);filters.setAttribute('aria-label','物品分类');
    const body=node('div','abp-body',null,stage);
    const left=node('section','abp-panel abp-left',null,body);
    const heading=node('div','abp-summary',null,left);
    const summary=node('h3',null,null,heading);
    const count=node('strong','abp-summary-count',null,heading);count.setAttribute('aria-live','polite');
    const currency=node('span','abp-currency',null,heading);
    const toolbar=node('div','abp-tools',null,categories);
    const filterToggle=button('abp-filter-toggle',null,toolbar,()=>{filterPanel.hidden=!filterPanel.hidden;filterToggle.setAttribute('aria-expanded',String(!filterPanel.hidden));if(!filterPanel.hidden)filterPanel.querySelector('select:not([hidden])')?.focus()});
    filterToggle.setAttribute('aria-label','筛选');filterToggle.setAttribute('aria-expanded','false');
    const filterIcon=node('img','',null,filterToggle);filterIcon.src='assets/character-roster-v1/icon-filter.png';filterIcon.alt='';
    const filter=button('abp-sort','品质 ↓',toolbar,()=>{quality=-quality;filter.textContent='品质 '+(quality<0?'↓':'↑');render(true)});
    const filterPanel=node('div','abp-filter-panel',null,stage);filterPanel.hidden=true;filterPanel.setAttribute('aria-label','背包筛选');
    const filterMenu=node('select','abp-choose-quality',null,filterPanel);filterMenu.setAttribute('aria-label','品质筛选');
    filterPanel.addEventListener('keydown',ev=>{if(ev.key==='Escape'){filterPanel.hidden=true;filterToggle.setAttribute('aria-expanded','false');filterToggle.focus();}});
    const status=node('span','ami-status','读取中…',heading);
    const refresh=button('ami-btn','同步',heading,()=>sync(true));
    const ledger=button('ami-btn','收支',heading,openPanel);
    const mode=button('ami-btn','本地档案',heading,()=>{
      local=!local;invalidate();selected=null;qualityKey='';tab='全部';filterPanel.hidden=true;
      mode.textContent=local?'账号材料':'本地档案';refresh.hidden=ledger.hidden=local;
      const picker=filterPanel.querySelector('.ami-picker');if(picker)picker.hidden=!local;
      if(local){status.textContent='本地物品';data=inventory(profile);render(true)}
      else{status.textContent=failed?'图鉴读取失败':'读取中…';display();sync(true)}
    });
    mode.hidden=!profiles.length;
    if(profiles.length){
      const picker=node('div','ami-picker',null,filterPanel);picker.hidden=true;
      const pick=node('select','abp-profile',null,picker);pick.setAttribute('aria-label','选择角色背包');
      profiles.forEach((c,i)=>{const label=scalar(c.name??c.companionProfile472?.name)||'未命名角色';pick.add(new Option(label,String(i),false,c===profile));});
      pick.onchange=()=>{if(!local)return;profile=profiles[Number(pick.value)];data=inventory(profile);selected=null;render(true);};
      window.AstralSelect?.enhance(pick,'选择角色背包');
    }
    const grid=node('div','abp-grid',null,left);grid.setAttribute('aria-label','物品列表');
    const detail=node('section','abp-panel abp-detail',null,body);detail.setAttribute('aria-label','物品详情');
    const controls=tabs.map((label,i)=>{
      const control=button('abp-tab',null,filters,()=>{tab=label;render(true);});
      const img=node('img','abp-tab-icon',null,control);
      img.alt=''; img.draggable=false; img.src=base+'category-'+tabIcons[i]+'.png';
      node('span','abp-tab-label',label,control);
      return control;
    });
    function showDetail(){
      detail.replaceChildren();
      if(!selected){
        const empty=node('div','abp-empty',null,detail);
        icon({tab:'全部'},empty,'abp-empty-art');
        const filtering=tab!=='全部'||Boolean(qualityKey);
        if(!local){node('h2','',loading?'正在读取材料图鉴':failed?'材料资源读取失败':'没有符合条件的物品',empty);return}
        node('h2','',!profile?'暂无角色档案':filtering?'没有符合条件的物品':'背包暂无物品',empty);
        node('p','abp-empty-copy',!profile?'导入角色档案后，可在这里查看随档案保存的物品。':filtering?'清除筛选后，可查看背包中的其他物品。':'来自现有角色档案的物品会在左侧格子显示。',empty);
        if(profile&&filtering)button('abp-clear','清除筛选',empty,()=>{tab='全部';qualityKey='';render(true);controls[0].focus({preventScroll:true})});
        return;
      }
      const hero=node('div','abp-hero',null,detail);
      node('h3','abp-detail-title','物品详情',hero);
      icon(selected,hero,'abp-hero-icon');
      const metadata=node('div','abp-metadata',null,detail);
      const nameLine=node('div','abp-name-line',null,metadata);
      node('h2','abp-name',selected.name,nameLine);
      node('span','abp-type',selected.catalogOnly?selected.quality+' · 材料':selected.category||'物品',nameLine);
      const addRow=(name,value)=>{
        const row=node('div','abp-stock',null,metadata);
        node('span','',name,row); node('strong','',value||'未记录',row);
      };
      addRow('持有数量',selected.qty||(local?'未记录':'未同步'));
      addRow('持有者',!local?(actor()?'星界账号':'未登录'):scalar(profile?.name??profile?.companionProfile472?.name));
      if(selected.kind==='reserved-cap')node('p','abp-reserved','等级扩展暂未开放',metadata);
      node('p','abp-note',selected.note||'暂无用途说明',metadata);
      if(selected.kind==='reserved-cap')node('p','abp-reserved','等级扩展暂未开放',detail);
      if(selected.catalogOnly)detail.insertBefore(stock,detail.querySelector('.abp-note'));
      const route=button('abp-obtain','获取途径',metadata,()=>window.AstralMessage?.notice(selected.source||'该物品未配置获取途径。',{title:'获取途径'}));
      route.setAttribute('aria-label','获取途径');
    }
    function select(item){
      selected=item;
      for(const el of grid.querySelectorAll('button'))el.setAttribute('aria-pressed',String(el.inventoryItem===item));
      showDetail();
    }
    function render(reset){
      currency.hidden=!data.currency;currency.textContent=data.currency?'货币 '+data.currency:'';
      const qualities=[...new Set(data.items.map(i=>i.quality).filter(Boolean))];
      if(!qualities.includes(qualityKey))qualityKey='';
      filterMenu.replaceChildren(new Option('全部品质',''),...qualities.map(q=>new Option(q,q)));filterMenu.value=qualityKey;
      filterMenu.hidden=!qualities.length;
      filterMenu.onchange=()=>{qualityKey=filterMenu.value;render(true)};
      controls.forEach((control,i)=>control.setAttribute('aria-pressed',String(tabs[i]===tab)));
      const visible=data.items.filter(i=>(tab==='全部'||i.tab===tab)&&(!qualityKey||i.quality===qualityKey));
      if(quality){const rank={普通:1,优秀:2,稀有:3,史诗:4,传说:5};const level=i=>i.catalogOnly?i.quality.length-1:rank[i.quality]||Number(i.quality)||0;visible.sort((a,b)=>!level(a)?(level(b)?1:0):!level(b)?-1:quality*(level(a)-level(b)));}
      summary.textContent=tab==='全部'?'全部物品':tab==='任务物品'?'任务物':tab;
      const capacity=local&&Number(profile?.backpack?.capacity??profile?.inventory?.capacity);
      count.textContent=String(visible.length)+(Number.isSafeInteger(capacity)&&capacity>0?' / '+capacity:'');
      if(!visible.includes(selected))selected=visible[0]??null;
      grid.replaceChildren();
      for(const item of visible){
        const cell=button('abp-cell abp-'+tones[item.tab],null,grid,()=>select(item));
        cell.inventoryItem=item;cell.title=item.name;
        cell.setAttribute('aria-label',item.qty?item.name+'，数量 '+item.qty:item.name);
        icon(item,cell,'abp-cell-icon');
        if(item.qty)node('span','abp-qty',item.qty,cell);
        node('span','abp-cell-caption',item.name,cell);
      }
      for(let i=visible.length;i<20;i++){const cell=node('div','abp-cell abp-slot-empty','+',grid);cell.setAttribute('aria-hidden','true');}
      if(reset)grid.scrollTop=0;
      select(selected);
    }
    const api=window.AstralAccountUI;
    let seq=0,disposed=false,catalog=null,overlay=null,local=false,sending=false;
    const actor=()=>api?.state()?.account?.user_id;
    const live=()=>!disposed&&stage.isConnected&&!root.closest('.work')?.hidden;
    const online=()=>!document.hidden&&navigator.onLine!==false;
    const valid=(n,user)=>n===seq&&live()&&online()&&actor()===user;
    function closePanel(){overlay?.close();overlay?.remove();overlay=null}
    function display(rows=[]){
      const chosen=selected?.materialId;
      const items=catalog?window.AstralMaterials.catalogItems(catalog):[];
      const map=new Map(rows.map(m=>[m.id,String(m.amount)]));
      for(const m of items)m.qty=map.get(m.materialId)??'';
      data={items,currency:''};
      selected=items.find(m=>m.materialId===chosen)||null;
      render(false);
    }
    function invalidate(){
      ++seq;closePanel();
      if(local||disposed)return;
      display();status.textContent='库存未同步';
    }
    async function sync(force=false){
      if(!live()||local||!catalog||sending||overlay)return;
      const n=++seq,user=actor();
      if(force||!user||!online())display();
      if(!user||!online()){status.textContent=user?'离线 · 图鉴':'未登录 · 图鉴';return}
      status.textContent='同步中…';
      try{
        const rows=await api.materialInventory();
        if(!valid(n,user))return;
        display(rows);status.textContent='账号库存';
      }catch{if(n===seq&&live()){display();status.textContent=actor()?'同步失败':'请重新登录'}}
    }
    function accountChanged(){invalidate();sync(true)}
    function visibility(){if(document.hidden)invalidate();else sync(true)}
    async function openPanel(){
      if(overlay||local||!catalog||sending)return;
      ++seq;
      const user=actor(),n=seq;
      overlay=node('dialog','ami-panel',null,stage);
      const panel=overlay;
      const current=()=>panel===overlay&&valid(n,user);
      panel.onclose=()=>{if(overlay===panel)overlay=null;if(!overlay&&live()&&!sending)sync(true)};
      panel.oncancel=e=>{e.preventDefault();closePanel()};
      const bar=node('div','ami-bar',null,panel);
      node('strong','','材料收支',bar);button('ami-btn','关闭',bar,closePanel);
      const content=node('div','ami-list','正在读取…',panel);
      panel.showModal();
      if(!user||!online()){content.textContent=user?'联网后可查看收支。':'登录星界账号后可查看收支。';return}
      try{
        const x=await api.materialActions();if(!current())return;
        content.replaceChildren();
        const names=new Map(catalog.map(m=>[m.id,m.name]));
        const row=(r,available)=>{
          const box=node('div','ami-row',null,content);
          node('strong','',r.label,box);
          if(r.target)node('p','','对象 '+r.target+(r.slot?' · 技能 '+r.slot:''),box);
          node('p','',Object.entries(r.changes).map(([k,v])=>names.get(k)+' '+(v>0?'+':'')+v).join('　'),box);
          if(!available){
            const date=new Date(r.at);
            if(Number.isFinite(date.getTime()))node('small','',date.toLocaleString(),box);
            return;
          }
          const consume=Object.values(r.changes).some(v=>v<0);
          const action=button('ami-btn',consume?'确认消耗':'领取',box,async()=>{
            if(!current()||sending)return;
            if(consume&&!action.dataset.confirm){action.dataset.confirm='yes';action.textContent='再次点击确认';return}
            sending=true;content.textContent='正在提交…';
            try{
              await api.materialExecute(r.id);
              if(current())content.textContent=consume?'养成成功，关闭后刷新库存。':'领取成功，关闭后刷新库存。';
              if(consume)window.dispatchEvent(new Event('astral-account-change'));
            }catch{if(current())content.textContent='未确认结果，请刷新后核对收支。'}
            finally{sending=false;if(!overlay&&live())sync(true)}
          });
        };
        node('h3','',x.enabled?'奖励与养成':'奖励与养成暂未开放',content);
        if(x.enabled&&!x.actions.length)node('p','','暂无可领取奖励或可用养成项目',content);
        x.actions.forEach(r=>row(r,true));
        node('h3','','最近收支',content);
        if(!x.history.length)node('p','','暂无收支记录',content);
        x.history.forEach(r=>row(r,false));
      }catch{if(current())content.textContent='暂时无法读取收支，请稍后再试。'}
    }
    const listeners=[['astral-account-change',accountChanged],['offline',invalidate],['online',accountChanged],['focus',()=>sync()]];
    for(const [event,fn] of listeners)window.addEventListener(event,fn);
    document.addEventListener('visibilitychange',visibility);
    const timer=setInterval(()=>{if(!document.hidden)sync()},45000);
    cleanup=()=>{disposed=true;invalidate();clearInterval(timer);for(const [event,fn] of listeners)window.removeEventListener(event,fn);document.removeEventListener('visibilitychange',visibility)};
    window.AstralMaterials.load().then(rows=>{
      if(disposed)return;loading=false;catalog=rows;if(!local){display();sync()}
    }).catch(()=>{if(disposed)return;loading=false;failed=true;status.textContent='图鉴读取失败';if(!local)render(true)});
    render(true);
  }
  window.AstralBackpack=Object.freeze({mount,unmount,inventory});
})();
