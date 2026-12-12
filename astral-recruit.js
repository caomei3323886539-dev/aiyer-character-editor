(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const tabs = [...document.querySelectorAll('.recruit-tabs [role="tab"]')];
  const pane = $('poolPane'), art = pane.querySelector('.recruit-art');
  const dialog = $('recruitDetails');
  let active = tabs[0], opener;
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
    const hide = () => { thumb.hidden = true; };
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
    $('stars').hidden = !active.dataset.stars;
    art.hidden = true;
    artStatus.hidden = true;
    const featured=active.id==='limitedTab';
    $('poolPane').classList.toggle('sun-featured-pool',featured);
    const src=featured?new URL('assets/lobby-suntrack/slaytia.png',document.baseURI).href:active.querySelector('img').src;
    art.src = src;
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
    button.onclick = () => {
      opener = button;
      const title = $('poolName').textContent;
      $('recruitDetailsTitle').textContent = title + ' · ' + button.textContent;
      const feature = active.id === 'regularTab' ? '常驻卡池正在筹备。' :
        '本期展示角色为' + active.dataset.hero + '。';
      $('recruitDetailsCopy').textContent = {
        details:feature + '当前仅供预览，星石消耗为示例。招募与兑换尚未开放。',
        rates:'该卡池尚未公布招募概率及保底规则。',
        history:'该卡池尚未开放，暂不提供招募记录查询。'
      }[button.dataset.info];
      dialog.showModal();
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
  function dispose() { unsubscribe?.(); unsubscribe = null; }
  window.addEventListener('pagehide', dispose, {once:true});
  window.AstralRecruit = Object.freeze({back:closeInfo, dispose});
})();
