(() => {
  'use strict';
  const P=window.AstralHuntProgress,STAGES=P.STAGES;
  function readProgress(){try{return P.read(window.localStorage)}catch{return P.initial()}}
  function progressError(){try{P.read(window.localStorage);return ''}catch(e){return String(e?.message||e)}}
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
  function setTitle(ctx, isBattle, isTeam = false) {
    ctx.work.classList.toggle('ahs-work', !isBattle);
    ctx.root.classList.toggle('ahs-workspace', !isBattle);
    ctx.root.classList.toggle('apb-workspace', isBattle);
    ctx.root.classList.toggle('aht-workspace', isTeam);
    ctx.heading.textContent = isBattle ? '讨伐 · '+(P.find(history.state?.huntStage)?.title||'作战') : isTeam ? '讨伐 · 编队' : '讨伐 · 关卡选择';
    ctx.backButton.setAttribute('aria-label', isBattle ? '返回编队' : isTeam ? '返回讨伐情报' :
      (ctx.returnsToTerminal() ? '返回 U 终端' : '返回星辉大厅'));
  }
  function leavePage(ctx) {
    closeIntel(ctx);
    ctx.teamCleanup?.(); ctx.teamCleanup=null;
    ctx.loadingCleanup?.(); ctx.loadingCleanup=null;
    if (ctx.phase === 'battle') window.AstralPortraitBattle.unmount();
  }
  function showList(ctx, restoreFocus = false) {
    leavePage(ctx);
    ctx.draft=null;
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
    const saved=readProgress(),problem=progressError(),available=STAGES.filter(stage=>P.open(stage.id,saved)).length;
    make('strong','', '关卡开放',phead);
    make('span','', available + ' / ' + STAGES.length,phead);
    const meter = make('progress','',null,progress);meter.value=available;meter.max=STAGES.length;meter.setAttribute('aria-label','关卡开放');
    make('p',problem?'ahs-save-warning':'',problem?'本地讨伐存档读取异常；原始数据未覆盖。训练可用，暂不能保存进度。':'本地讨伐凭证 '+P.total(saved)+' · 已通关 '+Object.keys(saved.clears).length+' / '+STAGES.length,progress);
    const list = make('section','ahs-tile ahs-stages',null,layout);
    const listHead = make('header','ahs-list-head',null,list);
    make('h2','', '关卡列表',listHead);make('span','ahs-chip','✦ 区域 01',listHead);
    const modes = make('div','ahs-modes',null,list);modes.setAttribute('aria-label','难度');
    const normal = make('span','ahs-selected', '普通',modes);normal.setAttribute('aria-current','true');
    const hard = button(modes,'ahs-locked','困难',null);hard.setAttribute('aria-label','困难，暂未开放');
    const rows = make('ol','ahs-rows',null,list);
    let first = null;
    for (const stage of STAGES) {
      const isOpen=P.open(stage.id,saved);
      const row = make('li','ahs-entry'+(isOpen?' is-open':''),null,rows);
      const code=make('strong','ahs-code',stage.id,row);
      const marks=make('span','ahs-marks',saved.clears[stage.id]?'已通关':'✧ ✧ ✧',code);marks.setAttribute('aria-hidden','true');
      const name=make('div','ahs-stage-name',null,row);
      make('h3','',stage.title,name);make('p','',stage.detail+(isOpen?'': ' · 通关前一关解锁'),name);
      const b=button(row,isOpen?'ahs-enter':'ahs-locked',isOpen?'进入 ›':'未开放',isOpen?()=>enter(stage.id):null);
      b.setAttribute('aria-label',isOpen?'进入 '+stage.title:stage.title+'，未开放');
      if(isOpen&&!first)first=b;
    }
    const recent=saved.history[0];make('p','ahs-foot',recent?'最近：'+recent.stage+' '+({win:'胜利',lose:'失败',draw:'平局'}[recent.result])+' · '+recent.turns+' 行动':'✦ 进入关卡后可查看讨伐情报',list);
    if(restoreFocus)first?.focus({preventScroll:true});
  }
  function elemental(parent, kind, label, extra = '') {
    const pill = make('span','ahi-pill '+extra,null,parent);
    const icon = make('img','ahi-element',null,pill);icon.alt='';icon.decoding='async';
    icon.src='assets/elements/'+encodeURIComponent(kind)+'.webp';
    make('span','',label,pill);
    return pill;
  }
  function closeIntel(ctx) {
    if(!ctx.dialog)return;
    if(ctx.dialog.open)ctx.dialog.close();
    ctx.dialog.remove();ctx.dialog=null;
  }
  function showIntel(ctx, stage) {
    if(ctx.phase==='intel'&&ctx.dialog)return;
    if(ctx.phase!=='list'){
      const draft=ctx.draft;showList(ctx);ctx.draft=draft;
    }
    const a=stage.intel;
    const dialog=make('dialog','ahi-dialog',null,ctx.root);
    ctx.dialog=dialog;ctx.phase='intel';
    dialog.setAttribute('aria-labelledby','huntIntelTitle');
    dialog.addEventListener('cancel',event=>{event.preventDefault();back();});
    const top=make('header','ahi-top',null,dialog);
    make('span','ahi-brand','✦',top).setAttribute('aria-hidden','true');
    const headings=make('div','ahi-heading',null,top);
    make('small','','作战档案 / HUNT INTEL',headings);
    const h=make('h2','', '讨伐情报',headings);h.id='huntIntelTitle';
    const x=button(top,'ahi-close','×',()=>back());x.setAttribute('aria-label','关闭讨伐情报');
    const body=make('div','ahi-body',null,dialog);
    const left=make('section','ahi-brief',null,body);
    const coverPanel=make('div','ahi-cover',null,left);
    const pic=make('img','ahi-cover-art',null,coverPanel);pic.src=cover;pic.alt='';pic.decoding='async';
    const badges=make('div','ahi-cover-badges',null,coverPanel);
    const stageBadges=make('div','ahi-group',null,badges);
    make('span','ahi-pill',stage.id,stageBadges);make('span','ahi-pill','普通',stageBadges);
    const recommended=make('div','ahi-group',null,badges);
    make('span','ahi-pill','推荐等级 Lv.'+a.level,recommended);
    elemental(recommended,a.recommended,'推荐元素 '+a.recommended);
    const ct=make('div','ahi-cover-title',null,coverPanel);
    make('h3','',stage.title,ct);make('p','','神之谷 / 星桥训练区',ct);
    make('h3','ahi-section-title','行动简报',left);
    const details=make('dl','ahi-objectives',null,left);
    for(const [k,v] of [['作战目标','击败全部 '+stage.enemies.length+' 名敌方单位'],['出战限制','1至4名档案角色出战']]){
      const row=make('div','ahi-objective',null,details);
      make('dt','',k,row);make('dd','',v,row);
    }
    make('p','ahi-note','✦ 自由练习基础指令，不改动角色档案。',left);
    const right=make('section','ahi-target',null,body);
    const info=make('header','ahi-target-head',null,right);
    make('h3','', '目标档案',info);make('span','ahi-pill','训练投影',info);
    const projection=make('figure','ahi-projection',null,right);
    const unit=make('img','',null,projection);unit.src='assets/character/hunt/training-sentinel.png';unit.alt='冰蓝色晶体训练魔物投影';unit.decoding='async';
    const unitRow=make('div','ahi-unit',null,right);
    make('strong','',stage.enemies.map(e=>e.name).join(' / '),unitRow);elemental(unitRow,a.enemy,a.enemy+'属性');
    const resistance=make('div','ahi-resist',null,right);
    make('strong','','元素抗性',resistance);
    for(const [kind,val] of a.resistance){
      const value=(val<0?'−':'+')+Math.abs(val)+'%';
      elemental(resistance,kind,kind+' '+value+(val<0?' · 弱点':''),val<0?'ahi-weak':'');
    }
    make('p','ahi-data-note','已配置抗性参与对应元素伤害结算；未列出的元素抗性为0。',right);
    const foot=make('footer','ahi-footer',null,dialog);
    make('p','', stage.training?'✦ 训练关不消耗资源，也不发放奖励':'✦ 首通奖励：讨伐凭证 ×'+stage.reward+'（本地测试账本）',foot);
    const actions=make('div','ahi-actions',null,foot);
    button(actions,'astral-back-button',null,()=>back()).setAttribute('aria-label','返回选关');
    button(actions,'ahi-primary','选择出战角色 ›',()=>confirmStage(stage.id));
    dialog.showModal();
    x.focus({preventScroll:true});
  }
  const accountId=()=>window.AstralAccountUI?.state()?.account?.user_id||null;
  function officialTraining(stage){return stage.training&&typeof window.AstralAccountUI?.readOfficialTraining==='function'}
  function showTeam(ctx,stage) {
    if (ctx.phase==='team') return;
    leavePage(ctx);
    ctx.phase='team';
    setTitle(ctx,false,true);
    ctx.root.replaceChildren();
    const official=officialTraining(stage);
    function render(roster,emptyText){
      ctx.root.replaceChildren();
      ctx.draft ||= {roster:roster.filter(Boolean),slots:[null,null,null,null],focus:0};
      ctx.teamCleanup=window.AstralHuntTeam.mount(ctx.root,{
        stage,roster:ctx.draft.roster,draft:ctx.draft,emptyText,confirm:c=>launchStage(stage.id,c)
      });
      ctx.backButton.focus({preventScroll:true});
    }
    if(!official){delete ctx.trainingAccount;render(ctx.read());return}
    const actor=accountId(),prior=ctx.trainingAccount===actor?ctx.draft:null;
    ctx.draft=null;
    ctx.trainingAccount=actor;
    const placeholder=make('p','','正在读取账号的正式出战角色…',ctx.root);
    placeholder.setAttribute('role','status');
    const pending=Symbol();ctx.officialLookup=pending;
    void window.AstralAccountUI.readOfficialTraining().then(out=>{
      if(session!==ctx||ctx.officialLookup!==pending||ctx.phase!=='team'||history.state?.huntTeam!==stage.id||ctx.backPending||ctx.trainingAccount!==accountId())return;
      if(prior&&out.state==='ready'){
        const indices=new Map(out.roster.map((c,i)=>[c.id,i]));
        ctx.draft={roster:out.roster,slots:prior.slots.map(i=>indices.get(prior.roster[i]?.id)??null),focus:prior.focus};
      }
      render(out.roster,out.state==='guest'?'登录后可选择已持有的官方角色；游客可使用训练角色。':
        out.state==='ready'?'当前账号未持有可用于此演练的官方角色。':'暂时无法核验官方角色；请联网后重新进入，或使用训练角色。');
    });
  }
  function party(ctx) {
    if(!ctx.draft)return undefined;
    const {roster,slots}=ctx.draft;
    const selected=slots.filter(i=>Number.isInteger(i)&&roster[i]).map(i=>roster[i]);
    return selected.length?selected:undefined;
  }
  function showLoading(ctx, stage, character) {
    if (ctx.phase==='loading'||ctx.phase==='battle') return;
    leavePage(ctx);
    ctx.phase='loading';
    ctx.root.replaceChildren();
    function animate(roster){
      ctx.loadingCleanup=window.AstralHuntLoading.mount(ctx.root,{
        stage,portrait:roster?window.AstralHuntTeam.portrait(roster[0]):'',cancel:()=>back(),
        complete:()=>{
          if(session!==ctx||ctx.phase!=='loading'||ctx.backPending||history.state?.huntStage!==stage.id)return;
          if(roster&&officialTraining(stage)&&ctx.trainingAccount!==accountId()){back();return}
          showBattle(ctx,stage,roster);
        }
      });
    }
    if(!character||!officialTraining(stage)){animate(character);return}
    make('p','','正在确认正式角色的出战资格…',ctx.root).setAttribute('role','status');
    const pending=Symbol();ctx.officialLookup=pending;
    void window.AstralAccountUI.readOfficialTraining().then(out=>{
      if(session!==ctx||ctx.officialLookup!==pending||ctx.phase!=='loading'||ctx.backPending||history.state?.huntStage!==stage.id)return;
      if(ctx.trainingAccount!==accountId()||out.state!=='ready'||character.some(c=>!out.roster.some(r=>r.id===c.id))){
        ctx.root.replaceChildren();
        make('p','','无法确认所选角色的持有状态。请返回编队重试。',ctx.root).setAttribute('role','status');
        button(ctx.root,'ahi-primary','返回编队',()=>back());
        return;
      }
      ctx.root.replaceChildren();animate(character.map(c=>out.roster.find(r=>r.id===c.id)));
    });
  }
  function showBattle(ctx, stage, character) {
    if(ctx.phase==='battle')return;
    leavePage(ctx);
    ctx.phase='battle';
    setTitle(ctx,true);
    window.AstralPortraitBattle.mount(ctx.root,{read:()=>character||[],partyMode:!!character,leave:()=>back(),
      initialRole:character?'0':'demo',lockRole:true,portrait:window.AstralHuntTeam.portrait,autoStart:true,stageTitle:stage.title,encounter:{id:stage.id,enemyElement:stage.intel.enemy,resistance:stage.intel.resistance,enemies:stage.enemies,training:stage.training,reward:stage.reward},onResult:result=>{if(session!==ctx||ctx.phase!=='battle'||history.state?.huntStage!==stage.id)throw Error('战斗会话已结束');return P.save(window.localStorage,{...result,stage:stage.id,demo:!character})}});
  }
  const openStage=id=>P.open(id,readProgress())?P.find(id):undefined;
  function sync(state = history.state) {
    const ctx=session;if(!ctx)return false;
    ctx.backPending=false;
    const battle=openStage(state?.huntStage), team=openStage(state?.huntTeam), intel=openStage(state?.huntIntel);
    if(battle) {
      const character=state?.huntDemo===true ? (battle.training?null:undefined) : party(ctx);
      if(character!==undefined)showLoading(ctx,battle,character);
      else {
        const fallback={workspace:'讨伐',huntTeam:battle.id};
        history.replaceState(fallback,'',stageURL(battle.id)+'/team');
        showTeam(ctx,battle);
      }
    }
    else if(team)showTeam(ctx,team);
    else if(intel)showIntel(ctx,intel);
    else if(ctx.phase!=='list')showList(ctx,!!ctx.phase);
    return true;
  }
  function stageURL(id) { return location.pathname+location.search+'#'+encodeURIComponent('讨伐')+'/'+id; }
  function enter(id) {
    if(!session||session.phase!=='list'||!openStage(id))return false;
    const state={workspace:'讨伐',huntIntel:id};
    history.pushState(state,'',stageURL(id)+'/intel');
    return sync(state);
  }
  function confirmStage(id) {
    if(!session||session.phase!=='intel'||session.backPending||history.state?.huntIntel!==id||!openStage(id))return false;
    const state={workspace:'讨伐',huntTeam:id};
    history.pushState(state,'',stageURL(id)+'/team');
    return sync(state);
  }
  function launchStage(id, character) {
    if(!session||session.phase!=='team'||session.backPending||history.state?.huntTeam!==id||
       !openStage(id)||character===undefined)return false;
    if(character===null&&!openStage(id).training)return false;
    const expected=party(session);
    if(character!==null&&(!Array.isArray(character)||!expected||character.length!==expected.length||character.some((c,i)=>c!==expected[i])))return false;
    const state={workspace:'讨伐',huntStage:id,huntDemo:character===null};
    history.pushState(state,'',stageURL(id));
    return sync(state);
  }
  function back() {
    if(!session||!['intel','team','loading','battle'].includes(session.phase))return false;
    if(history.state?.huntStage||history.state?.huntTeam||history.state?.huntIntel){
      if(!session.backPending){session.backPending=true;history.back();}
    }else showList(session,true);
    return true;
  }
  function unmount() {
    if(!session)return;
    leavePage(session);
    session.root.classList.remove('ahs-workspace','apb-workspace','aht-workspace');
    session.work.classList.remove('ahs-work');
    session=null;
  }
  function mount(root, options) {
    unmount();
    session={root,...options,phase:''};
    sync();
  }
  window.addEventListener?.('astral-account-change',()=>{
    const ctx=session;
    if(!ctx||!Object.hasOwn(ctx,'trainingAccount')||ctx.trainingAccount===accountId())return;
    ctx.officialLookup=null;
    delete ctx.trainingAccount;
    if(!['team','loading','battle'].includes(ctx.phase))return;
    history.replaceState({workspace:'讨伐'},'',stageURL('').replace(/\/$/,''));
    showList(ctx,true);
  });
  window.AstralHuntStages = Object.freeze({mount, unmount, back, sync});
})();
