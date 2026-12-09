(() => {
  'use strict';
  const STAGES = Object.freeze([
    Object.freeze({id:'01-01', title:'星桥演练', detail:'模拟作战 · 基础指令', open:true}),
    Object.freeze({id:'01-02', title:'晶骸回廊', detail:'后续关卡 · 暂未开放', open:false}),
    Object.freeze({id:'01-03', title:'星轨守门', detail:'后续关卡 · 暂未开放', open:false})
  ]);
  const cover = 'assets/character/hunt/skybridge-cover.png';
  let session = null;

  function make(tag, cls, text, parent) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    if (parent) parent.append(el);
    return el;
  }
  function button(parent, cls, title, fn) {
    const b = make('button', cls, title, parent);
    b.type = 'button';
    if (fn) b.onclick = fn;
    else b.disabled = true;
    return b;
  }
  function setTitle(ctx, isBattle) {
    ctx.work.classList.toggle('ahs-work', !isBattle);
    ctx.root.classList.toggle('ahs-workspace', !isBattle);
    ctx.root.classList.toggle('apb-workspace', isBattle);
    ctx.heading.textContent = isBattle ? '讨伐 · 星桥演练' : '讨伐 · 关卡选择';
    ctx.backButton.setAttribute('aria-label', isBattle ? '返回关卡选择' :
      (ctx.returnsToTerminal() ? '返回 U 终端' : '返回星辉大厅'));
  }
  function showList(ctx, restoreFocus = false) {
    if (ctx.phase === 'battle') window.AstralPortraitBattle.unmount();
    ctx.phase = 'list';
    setTitle(ctx, false);
    ctx.root.replaceChildren();
    const layout = make('section', 'ahs-layout', null, ctx.root);
    layout.setAttribute('aria-label','讨伐关卡选择');
    const area = make('section','ahs-tile ahs-area',null,layout);
    const areaHead = make('header','ahs-area-head',null,area);
    const seq = make('span','ahs-area-seq',null,areaHead);
    make('small','', '第 01 区',seq);
    make('strong','', '01',seq);
    const titles = make('div','ahs-area-title',null,areaHead);
    make('h2','', '星桥演练',titles);
    make('p','', '神之谷 / 星桥训练区',titles);
    make('span','ahs-chip','讨伐区域 01',areaHead);
    const fig = make('figure','ahs-cover',null,area);
    const img = make('img','',null,fig);img.alt='神之谷浮空岛之间的白石星桥';img.decoding='async';img.src=cover;
    make('figcaption','', '✦ 星桥训练区',fig);
    const progress = make('div','ahs-progress',null,area);
    const phead = make('div','ahs-progress-head',null,progress);
    const available = STAGES.filter(stage => stage.open).length;
    make('strong','', '关卡开放',phead);
    make('span','', available + ' / ' + STAGES.length,phead);
    const meter = make('progress','',null,progress);meter.value=available;meter.max=STAGES.length;meter.setAttribute('aria-label','关卡开放');
    make('p','', '从星桥开始，熟悉立绘式战斗指令。',progress);
    const list = make('section','ahs-tile ahs-stages',null,layout);
    const listHead = make('header','ahs-list-head',null,list);
    make('h2','', '关卡列表',listHead);make('span','ahs-chip','✦ 区域 01',listHead);
    const modes = make('div','ahs-modes',null,list);modes.setAttribute('aria-label','难度');
    const normal = make('span','ahs-selected', '普通',modes);normal.setAttribute('aria-current','true');
    const hard = button(modes,'ahs-locked','困难',null);hard.setAttribute('aria-label','困难，暂未开放');
    const rows = make('ol','ahs-rows',null,list);
    let first = null;
    for (const stage of STAGES) {
      const row = make('li','ahs-entry'+(stage.open?' is-open':''),null,rows);
      const code=make('strong','ahs-code',stage.id,row);
      const marks=make('span','ahs-marks','✧ ✧ ✧',code);marks.setAttribute('aria-hidden','true');
      const name=make('div','ahs-stage-name',null,row);
      make('h3','',stage.title,name);make('p','',stage.detail,name);
      const b=button(row,stage.open?'ahs-enter':'ahs-locked',stage.open?'进入 ›':'未开放',stage.open?()=>enter(stage.id):null);
      b.setAttribute('aria-label',stage.open?'进入 '+stage.title:stage.title+'，未开放');
      if(stage.open&&!first)first=b;
    }
    make('p','ahs-foot','✦ 进入关卡后选择出战角色',list);
    if(restoreFocus)first?.focus({preventScroll:true});
  }
  function showBattle(ctx, stage) {
    if(ctx.phase==='battle')return;
    ctx.phase='battle';
    setTitle(ctx, true);
    window.AstralPortraitBattle.mount(ctx.root, {read:ctx.read, leave:()=>back(), autoStart:false, stageTitle:stage.title});
  }
  function sync(id = history.state?.huntStage) {
    const ctx=session;if(!ctx)return false;
    ctx.backPending = false;
    const stage=STAGES.find(s=>s.id===id&&s.open);
    if(stage)showBattle(ctx,stage);
    else if(ctx.phase!=='list')showList(ctx,ctx.phase==='battle');
    return true;
  }
  function enter(id) {
    if(!session||session.phase!=='list'||!STAGES.some(s=>s.id===id&&s.open))return false;
    const url=location.pathname+location.search+'#'+encodeURIComponent('讨伐')+'/'+id;
    history.pushState({workspace:'讨伐',huntStage:id},'',url);
    return sync(id);
  }
  function back() {
    if(!session||session.phase!=='battle')return false;
    if(history.state?.huntStage){
      if(!session.backPending){session.backPending = true;history.back();}
    }
    else showList(session,true);
    return true;
  }
  function unmount() {
    if(!session)return;
    if(session.phase==='battle')window.AstralPortraitBattle.unmount();
    session.root.classList.remove('ahs-workspace','apb-workspace');
    session.work.classList.remove('ahs-work');
    session=null;
  }
  function mount(root, options) {
    unmount();
    session={root,...options,phase:''};
    sync();
  }
  window.AstralHuntStages = Object.freeze({mount, unmount, back, sync});
})();
