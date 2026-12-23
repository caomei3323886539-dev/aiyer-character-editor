(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const tabs = [...document.querySelectorAll('.recruit-tabs [role="tab"]')];
  const pane = $('poolPane'), art = pane.querySelector('.recruit-art');
  const dialog = $('recruitDetails');
  let active = tabs[0], opener, request = 0;
  let design;
  function loadDesign(){
    return design??=fetch('assets/recruitment/season-one.json').then(r=>{
      if(!r.ok)throw Error('无法读取卡池配置');
      return r.json();
    }).catch(error=>{design=null;throw error});
  }
  const host = (() => {
    try {
      if (parent !== window && parent.location.origin === location.origin) return parent;
    } catch { /* Standalone preview, no access to the host. */ }
  })();

  // Only show decoded art for the selected pool. Missing art is not a reason
  // to show another pool's illustration or revive a retired visual.
  const artStatus = pane.querySelector('.recruit-art-empty');
  function updateArtState() {
    if (!art.complete) return;
    const ready = art.naturalWidth > 0 && art.currentSrc === art.src;
    art.hidden = !ready;
    artStatus.hidden = ready;
  }
  art.addEventListener('load', updateArtState);
  art.addEventListener('error', updateArtState);
  tabs.forEach(tab => {
    const thumb = tab.querySelector('img');
    const hide = () => { thumb.hidden = true; tab.classList.add('missing-banner'); };
    thumb.addEventListener('error', hide);
    if (thumb.complete && !thumb.naturalWidth) hide();
  });
  updateArtState();
  function select(tab, focus = false) {
    if (focus) tab.focus({preventScroll:true});
    if (active === tab) return;
    active.tabIndex = -1;
    active.setAttribute('aria-selected','false');
    active = tab;
    active.tabIndex = 0;
    active.setAttribute('aria-selected','true');
    pane.setAttribute('aria-labelledby', active.id);
    $('poolName').textContent = (active.querySelector('span')||active).textContent.trim();
    $('hero').textContent = active.dataset.hero;
    $('kind').textContent = active.dataset.kind;
    $('stars').hidden = active.dataset.stars !== '5';
    const avatar = active.dataset.avatar;
    $('recruitProgress').hidden = !avatar;
    $('recruitStatus').textContent = '招募尚未开放';
    if (avatar) {
      $('recruitAvatar').src = 'assets/recruitment/startrack/avatar-' + avatar + '.png';
    }
    art.hidden = true;
    artStatus.hidden = true;
    art.src = active.dataset.art;
    const portrait=pane.querySelector('.recruit-portrait');
    if(portrait){
      const shot=active.dataset.avatar==='slaytia'?'resource-updates/295/2/assets/character/official/CHR-900001/r2/portrait.png':active.dataset.avatar==='felicia'?'assets/recruitment/startrack/avatar-felicia.png':'';
      portrait.hidden=!shot;
      if(shot)portrait.src=shot;
    }
    updateArtState();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      art.animate([{opacity:0.45, transform:'scale(1.035)'}, {opacity:1, transform:'none'}],
        {duration:350, easing:'ease-out'});
    }
  }
  tabs.forEach((tab, i) => {
    tab.onclick = () => select(tab);
    tab.onkeydown = e => {
      const n = tabs.length;
      const next = {ArrowUp:(i+n-1)%n, ArrowLeft:(i+n-1)%n,
        ArrowDown:(i+1)%n, ArrowRight:(i+1)%n, Home:0, End:n-1}[e.key];
      if (!Number.isInteger(next)) return;
      e.preventDefault();
      select(tabs[next], true);
    };
  });

  function closeInfo() {
    if (!dialog.open) return false;
    dialog.close();
    return true;
  }
  document.querySelectorAll('.recruit-detail').forEach(button => {
    button.onclick = async () => {
      opener = button;
      const tab = active.id, token=++request;
      const copy=$('recruitDetailsCopy'), rows=$('recruitRates');
      rows.replaceChildren();
      $('recruitDetailsTitle').textContent = $('poolName').textContent + ' · ' + button.textContent;
      copy.textContent = button.dataset.info==='history'?'该卡池尚未开放，暂无招募记录。':'正在读取首期方案…';
      dialog.showModal();
      if(button.dataset.info==='history')return;
      try{
        const config=await loadDesign();
        if(token!==request||!dialog.open)return;
        const pool=config.pools.find(p=>p.id===(({limitedTab:'limited-slaytia-s1',letterTab:'limited-felicia-s1',regularTab:'standard-s1'})[tab]));
        const roster=AstralRecruitmentRules.entries(config,pool);
        const ticket=config.ticket_items?.[pool.ticket_item];
        if(ticket?.icon){
          const icon=document.createElement('img');
          icon.className='recruit-ticket-icon';
          icon.src=ticket.icon;
          icon.alt='';
          rows.append(icon);
        }
        copy.textContent=(ticket?'本池专用礼券：'+ticket.display_name+'。':'')+'首期设计概率，卡池待发行与招募授权。单抽 120 星石，十连 1,200 星石，逐抽结算。';
        const table=document.createElement('table');
        for(const values of [['角色','星级','普通概率'],...roster.map(role=>[role.display_name,role.rarity+'★',(role.weight/100).toFixed(4).replace(/0+$/,'').replace(/\.$/,'')+'%'])]){
          const row=table.insertRow();
          for(const value of values)row.insertCell().textContent=value;
        }
        rows.append(table);
        const detail=document.createElement('p');
        detail.textContent=(pool.milestone?
          '限定基础概率 1.50%，第 61 抽起每抽增加 2 个百分点，第 80 抽必出当期限定。仅抽到当期限定时清零，常驻五星不重置。累计 120 抽赠 10 枚当期角色专属心魂石。':
          '连续 79 抽未出五星后，下一抽在常驻五星中等概率选取。常驻保底独立累计。')
          +' 首次获得解锁角色，重复五星、四星分别赠 5、2 枚对应角色心魂石。';
        rows.append(detail);
      }catch{
        if(token===request&&dialog.open)copy.textContent='卡池配置读取失败，请关闭后重试。';
      }
    };
  });
  dialog.onclose = () => opener?.focus({preventScroll:true});

  function leave(home) {
    if (closeInfo() || host?.AstralRecruit?.close()) return;
    if (!home && document.referrer && new URL(document.referrer).origin === location.origin &&
        history.length > 1) history.back();
    else location.replace('index.html');
  }
  $('recruitBack').onclick = () => leave(false);
  $('recruitHome').onclick = () => leave(true);
  // Leave the modal before opening another lobby overlay so hardware Back stays ordered.
  const settings = host?.document.getElementById('settings');
  if (settings && host.AstralRecruit) {
    $('recruitSettings').hidden = false;
    $('recruitSettings').onclick = () => {
      if (host.AstralRecruit.close()) settings.click();
    };
  }

  const stamina = host?.AstralStamina;
  const releaseStamina=stamina?.mount?.(document.querySelector('.astral-hud-actions'),()=>{
    if(host.AstralRecruit?.close())stamina.open();
  });
  if(releaseStamina){
    const actions=document.querySelector('.astral-hud-actions');
    actions.prepend(actions.querySelector('.sta-hud'));
  }
  const wallet = host?.AstralWallet;
  const currencies = document.querySelectorAll('[data-wallet]');
  function paintWallet(balances) {
    for (const button of currencies) {
      const key = button.dataset.wallet;
      const value = balances?.[key];
      const valid = typeof value === 'string' && /^(0|[1-9][0-9]{0,14})$/.test(value);
      const amount = valid ? value.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : '未同步';
      button.querySelector('strong').textContent = amount;
      button.setAttribute('aria-label', (key === 'inmana' ? '因玛那' : '星石') +
        (valid ? ' ' + amount : '，余额未同步'));
    }
  }
  if (wallet?.open && host.AstralRecruit) {
    currencies.forEach(button => {
      button.disabled = false;
      button.onclick = () => { if (host.AstralRecruit.close()) wallet.open(); };
    });
  }
  const requested=tabs.find(tab=>tab.id===location.hash.slice(1));
  if(requested)select(requested);
  let unsubscribe;
  if (wallet?.subscribe) unsubscribe = wallet.subscribe(paintWallet);
  else paintWallet({starstone:wallet?.readStarstone?.()});
  function dispose() { releaseStamina?.(); unsubscribe?.(); unsubscribe = null; }
  window.addEventListener('pagehide', dispose, {once:true});
  window.AstralRecruit = Object.freeze({back:closeInfo, dispose});
})();
