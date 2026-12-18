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
    ctx.soulCleanup?.();ctx.soulCleanup=null;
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
    const saved=readProgress(),problem=progressError();
    const area=make('div','ahs-area',null,layout);
    make('small','','第 01 章　/　神之谷',area);
    make('h2','','星桥训练区',area);
    make('div','ahs-progress',problem?'本地讨伐存档读取异常；原始数据未覆盖。训练可用，暂不能保存进度。':
      '讨伐凭证　'+P.total(saved)+'　 ·　已通关 '+Object.keys(saved.clears).length+' / '+STAGES.length,layout);
    const recent=saved.history[0];
    if(recent)make('div','ahs-recent','最近　'+recent.stage+'　'+({win:'胜利',lose:'失败',draw:'平局'}[recent.result])+' · '+recent.turns+' 行动',layout);
    const map=make('div','ahs-route',null,layout);
    const footer=make('footer','ahs-strip',null,layout);
    const current=STAGES.find(stage=>P.open(stage.id,saved)&&!saved.clears[stage.id])||STAGES.at(-1);
    let focus;
    for(const stage of STAGES){
      const unlocked=P.open(stage.id,saved);
      const b=button(map,'ahs-node',null,unlocked?()=>enter(stage.id):null);
      b.setAttribute('aria-label',unlocked?'进入 '+stage.title:stage.title+'，未开放');
      b.setAttribute('aria-current',String(stage===current));
      make('b','',stage.id,make('span','ahs-code',null,b));
      make('strong','',stage.title,b);
      if(saved.clears[stage.id])make('small','','已通关',b);
      if(!unlocked)make('small','','通关 '+stage.requires+' 解锁',b);
      if(stage.id===(ctx.lastStage||current.id))focus=b;
    }
    make('strong','',current.id+'　'+current.title,footer);
    make('span','ahs-kind',current.training?'训练关':current.detail,footer);
    make('span','','推荐等级 Lv.'+current.intel.level,footer);
    elemental(footer,current.intel.recommended,'推荐元素 '+current.intel.recommended);
    button(footer,'ahs-open','关卡情报　»',()=>enter(current.id));
    if(restoreFocus)focus?.focus({preventScroll:true});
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
    ctx.lastStage=stage.id;
    ctx.heading.textContent='讨伐 · 关卡情报';
    ctx.backButton.setAttribute('aria-label','返回选关');
    const a=stage.intel;
    const dialog=make('dialog','ahi-dialog',null,ctx.root);
    ctx.dialog=dialog;ctx.phase='intel';
    dialog.setAttribute('aria-labelledby','huntIntelTitle');
    dialog.addEventListener('cancel',event=>{event.preventDefault();back();});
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
    make('h3','',stage.title,ct).id='huntIntelTitle';make('p','','神之谷 / 星桥训练区',ct);
    make('h3','ahi-section-title','行动简报',left);
    const details=make('dl','ahi-objectives',null,left);
    for(const [k,v] of [['作战目标','击败全部 '+stage.enemies.length+' 名敌方单位'],['出战限制','1至3名档案角色出战']]){
      const row=make('div','ahi-objective',null,details);
      make('dt','',k,row);make('dd','',v,row);
    }
    make('p','ahi-note',stage.detail,left);
    const right=make('section','ahi-target',null,body);
    const info=make('header','ahi-target-head',null,right);
    make('h3','', '目标档案',info);make('span','ahi-pill','训练投影',info);
    const projection=make('figure','ahi-projection',null,right);
    const unit=make('img','',null,projection);unit.src='assets/character/hunt/training-sentinel.png';unit.alt='冰蓝色晶体训练魔物投影';unit.decoding='async';
    const unitRow=make('div','ahi-unit',null,right);
    make('strong','',stage.enemies.map(e=>e.name).join(' / '),unitRow);elemental(unitRow,a.enemy,a.enemy+'属性');
    const stats=make('div','ahi-attributes',null,right);
    function describe(enemy){
      stats.replaceChildren();
      for(const [k,title] of Object.entries({hp:'生命',mp:'魔力',attack:'攻击',defense:'防御',speed:'速度'})){
        const cell=make('span','',title,stats);
        make('strong','',enemy.base[k],cell);
      }
    }
    describe(stage.enemies[0]);
    if(stage.enemies.length>1){
      unitRow.replaceChildren();
      const tabs=stage.enemies.map(enemy=>button(unitRow,'ahi-enemy',enemy.name,()=>{
        describe(enemy);
        tabs.forEach((b,i)=>b.setAttribute('aria-pressed',String(stage.enemies[i]===enemy)));
      }));
      tabs[0].setAttribute('aria-pressed','true');
      elemental(unitRow,a.enemy,a.enemy+'属性');
    }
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
    dialog.show();
    actions.lastElementChild?.focus({preventScroll:true});
  }
  function showTeam(ctx,stage) {
    if (ctx.phase==='team') return;
    leavePage(ctx);
    ctx.phase='team';
    setTitle(ctx,false,true);
    ctx.root.replaceChildren();
    const saved=ctx.draft;
    const previous=saved?.slots.map(i=>saved.roster[i]?.id)||[];
    const render = (roster=[],message='',retry=null) => {
      ctx.teamCleanup?.();ctx.root.replaceChildren();
      ctx.draft=(!ctx.loadRoster&&saved)||{roster,slots:Array.from({length:window.AstralHuntTeam.SIZE},(_,i)=>{
        const idx=previous[i]?roster.findIndex(c=>c.id===previous[i]):-1;return idx<0?null:idx;
      }),focus:saved?.focus||0};
      ctx.teamCleanup=window.AstralHuntTeam.mount(ctx.root,{
        stage,roster,draft:ctx.draft,message,retry,official:Boolean(ctx.loadRoster),
        confirm:c=>launchStage(stage.id,c)
      });
    };
    if(!ctx.loadRoster){render(ctx.read().filter(Boolean));return;}
    ctx.release=null;
    render([],'正在同步官方角色…');
    const request=++ctx.rosterRequest;
    ctx.loadRoster().then(result=>{
      if(session!==ctx||ctx.phase!=='team'||ctx.rosterRequest!==request||
        history.state?.huntTeam!==stage.id||!window.AstralPlayerRoster.current(result))return;
      ctx.release=result;
      render(result.roster.filter(c=>window.AstralPlayerRoster.canBattle(c)&&(!c.mechanism||stage.id==='01-01')),result.message,
        result.state==='unavailable'?()=>{ctx.phase='';showTeam(ctx,stage)}:null);
    });
  }
  function party(ctx) {
    if(!ctx.draft||ctx.loadRoster&&(!ctx.release||!window.AstralPlayerRoster.current(ctx.release)))return undefined;
    const {roster,slots}=ctx.draft;
    const selected=slots.filter(i=>Number.isInteger(i)&&roster[i]).map(i=>roster[i]);
    return selected.length&&selected.length<=window.AstralHuntTeam.SIZE?selected:undefined;
  }
  function showLoading(ctx, stage, character) {
    if (ctx.phase==='loading'||ctx.phase==='battle') return;
    leavePage(ctx);
    ctx.phase='loading';
    ctx.root.replaceChildren();
    ctx.loadingCleanup=window.AstralHuntLoading.mount(ctx.root,{
      stage,portrait:character?window.AstralHuntTeam.portrait(character[0]):'',cancel:()=>back(),
      complete:()=>{
        if(session!==ctx||ctx.phase!=='loading'||ctx.backPending||history.state?.huntStage!==stage.id)return;
        showBattle(ctx,stage,character);
      }
    });
  }
  function showBattle(ctx, stage, character) {
    if(ctx.phase==='battle')return;
    leavePage(ctx);
    ctx.phase='battle';
    setTitle(ctx,true);
    if(character?.some(c=>c.mechanism==='soul-link-v1')){
      ctx.soulCleanup=window.AstralSoulBattle.mount(ctx.root,{stage,party:character,leave:back,
        request:window.AstralAccountUI.feliciaBattle});
      return;
    }
    window.AstralPortraitBattle.mount(ctx.root,{read:()=>character||[],partyMode:!!character,official:Boolean(ctx.loadRoster),leave:()=>back(),
      initialRole:character?'0':'demo',lockRole:true,portrait:window.AstralHuntTeam.portrait,autoStart:true,stageTitle:stage.title,encounter:{id:stage.id,enemyElement:stage.intel.enemy,resistance:stage.intel.resistance,enemies:stage.enemies,training:stage.training,reward:stage.reward},onResult:result=>{if(session!==ctx||ctx.phase!=='battle'||history.state?.huntStage!==stage.id)throw Error('战斗会话已结束');return P.save(window.localStorage,{...result,stage:stage.id,demo:!character})}});
  }
  const openStage=id=>P.open(id,readProgress())?P.find(id):undefined;
  function sync(state = history.state) {
    const ctx=session;if(!ctx)return false;
    ctx.backPending=false;
    const battle=openStage(state?.huntStage), team=openStage(state?.huntTeam), intel=openStage(state?.huntIntel);
    if(battle) {
      const character=state?.huntDemo===true ? (battle.training&&!ctx.loadRoster?null:undefined) : party(ctx);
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
    if(character===null&&(session.loadRoster||!openStage(id).training))return false;
    if(character&&window.AstralHuntTeam.formationIssue(session.draft.slots.map(i=>session.draft.roster[i]),openStage(id)))return false;
    const expected=party(session);
    if(character!==null&&(!Array.isArray(character)||!expected||character.length!==expected.length||character.some((c,i)=>c!==expected[i])))return false;
    const state={workspace:'讨伐',huntStage:id,huntDemo:character===null};
    history.pushState(state,'',stageURL(id));
    return sync(state);
  }
  function back() {
    if(session?.phase==='team'){
      const bench=session.root.querySelector?.('.aht-bench');
      if(bench&&!bench.hidden){bench.hidden=true;return true;}
    }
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
    session={root,...options,phase:'',rosterRequest:0};
    sync();
  }
  window.addEventListener?.('astral-account-change',()=>{
    const ctx=session;if(!ctx?.loadRoster||!['team','loading','battle'].includes(ctx.phase))return;
    const stage=openStage(history.state?.huntTeam||history.state?.huntStage);if(!stage)return;
    leavePage(ctx);ctx.draft=null;ctx.phase='';
    history.replaceState({workspace:'讨伐',huntTeam:stage.id},'',stageURL(stage.id)+'/team');
    showTeam(ctx,stage);
  });
  window.AstralHuntStages = Object.freeze({mount, unmount, back, sync});
})();
