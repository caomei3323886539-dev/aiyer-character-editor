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
    $('poolName').textContent = active.textContent.trim();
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
  function element(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }

  function renderRates(config, pool, container) {
    const { entries, featured, summary } = AstralRecruitmentRules.disclosure(config, pool);
    const base = document.createElement('section');
    base.append(element('h3', '基础概率'));
    const rates = document.createElement('dl');
    for (const group of summary) {
      const label = element('dt', group.label);
      if (group.featured) label.append(element('small', '当期限定五星'));
      rates.append(label, element('dd', (group.weight / 100).toFixed(2) + '%'));
    }
    base.append(rates);

    const { pity } = pool;
    const rules = document.createElement('section');
    rules.append(element('h3', featured ? '限定保底' : '常驻保底'));
    const lines = [];
    if (featured && pity.soft_start) {
      lines.push(`第 ${pity.soft_start} 抽起，${featured.display_name}的招募概率每抽提高 ${pity.increment_bp / 100} 个百分点`);
    }
    const target = featured?.display_name ?? '常驻五星';
    lines.push(`连续 ${pity.draw - 1} 抽未获得${target}时，第 ${pity.draw} 抽必得${target}`);
    if (featured) {
      lines.push(`抽到${target}后保底计数重置，抽到常驻五星时继续累计`);
    } else {
      lines.push('保底时，符合资格的常驻五星角色等概率获得', '抽到任意常驻五星后，保底计数重置');
    }
    const list = document.createElement('ul');
    for (const line of lines) list.append(element('li', line));
    rules.append(list);

    const details = document.createElement('details');
    details.append(element('summary', '角色明细与招募说明'));
    const ticket = config.ticket_items?.[pool.ticket_item];
    const costs = `单抽 ${config.prices[1]} 星石，十连 ${config.prices[10].toLocaleString('zh-CN')} 星石，逐抽结算。`;
    details.append(element('p', (ticket ? `本池专用礼券：${ticket.display_name}。　` : '') + costs));
    const table = document.createElement('table');
    const header = table.createTHead().insertRow();
    for (const label of ['角色', '星级', '基础概率']) header.append(element('th', label));
    const body = table.createTBody();
    for (const role of entries) {
      const row = body.insertRow();
      row.append(element('td', role.display_name), element('td', role.rarity + '★'),
        element('td', (role.weight / 100).toFixed(4).replace(/\.?0+$/, '') + '%'));
    }
    details.append(table);
    const milestone = pool.milestone;
    const duplicates = config.duplicate.by_rarity;
    const gift = milestone ? `累计 ${milestone.total_draws} 抽赠 ${milestone.quantity} 枚当期角色专属心魂石。　` : '';
    details.append(element('p', gift + `首次获得解锁角色，重复五星、四星分别赠 ${duplicates[5]}、${duplicates[4]} 枚对应角色心魂石。`));
    container.replaceChildren(base, rules, details);
  }

  document.querySelectorAll('.recruit-detail').forEach(button => {
    button.onclick = async () => {
      opener = button;
      const tab = active, token = ++request;
      const copy = $('recruitDetailsCopy'), rows = $('recruitRates');
      const history = button.dataset.info === 'history';
      rows.replaceChildren();
      $('recruitDetailsTitle').textContent = history ? '招募记录' : '招募概率';
      $('recruitDialogPool').textContent = $('poolName').textContent;
      $('recruitDialogKind').textContent = tab.dataset.kind;
      copy.textContent = history ? '该卡池尚未开放，暂无招募记录。' : '正在读取卡池配置…';
      dialog.querySelector('.recruit-dialog-content').scrollTop = 0;
      dialog.showModal();
      if (history) return;
      try {
        const config = await loadDesign();
        if (token !== request || !dialog.open) return;
        const pool = config.pools.find(pool => pool.id === tab.dataset.pool);
        if (!pool) throw Error('未找到卡池配置');
        renderRates(config, pool, rows);
        copy.textContent = config.recruitment_enabled && pool.enabled ? '' : '方案公示 · 卡池尚未开放';
      } catch {
        if (token === request && dialog.open) copy.textContent = '卡池配置读取失败，请关闭后重试。';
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
      const amount = valid ? value.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : '—';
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
