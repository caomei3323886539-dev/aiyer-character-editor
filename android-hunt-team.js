(() => {
  'use strict';
  const SIZE = 4;
  const ELEMENTS = ['火','水','风','雷','冰','草','地','光','暗','空数'];
  const profile = c => c?.characterType === 'companion' ? c.companionProfile472 : null;
  const name = c => String(profile(c)?.name || c?.name || '未命名角色');
  function element(c) {
    const value = String(profile(c)?.element || c?.element || c?.attribute || '').trim().replace(/元素$/, '');
    return value === '木' ? '草' : ELEMENTS.includes(value) ? value : '';
  }
  function art(c) {
    const issued=window.AstralOfficialTraining?.portrait(c);if(issued)return issued;
    const p = profile(c);
    if (p?.astralPortraitRemoved || (!p && c?.astralPortraitRemoved)) return '';
    const src = p?.portrait || p?.image || p?.avatar || (!c?.astralPortraitRemoved && c?.portrait);
    return typeof src === 'string' && /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=\s]+$/i.test(src) ? src : '';
  }
  function summarize(slots, intel) {
    const weak = new Map(intel.resistance.filter(([k,v]) => ELEMENTS.includes(k) && Number.isFinite(v) && v < 0));
    let count = 0, matches = 0, bonus = 0;
    for (const c of slots) {
      if (!c) continue;
      count++;
      const v = weak.get(element(c));
      if (v !== undefined) { matches++; bonus -= v; }
    }
    return {count, matches, bonus, weaknesses: [...weak.keys()]};
  }
  function el(parent, tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    parent.append(node);
    return node;
  }
  function button(parent, cls, text, fn, label) {
    const node = el(parent,'button',cls,text);
    node.type = 'button'; node.onclick = fn;
    if (label) node.setAttribute('aria-label',label);
    return node;
  }
  function badge(parent, kind) {
    if (!ELEMENTS.includes(kind)) return;
    const img = el(parent,'img','aht-element');
    img.src = 'assets/elements/'+encodeURIComponent(kind)+'.webp';
    img.alt = kind;
  }
  function picture(parent,c,small) {
    const src = art(c);
    const box = el(parent,'span',small?'aht-avatar':'aht-art');
    const fallback = el(box,'span','aht-fallback','✧');
    fallback.setAttribute('aria-hidden','true');
    if (src) {
      const pic = el(box,'img','');
      pic.alt = ''; pic.decoding = 'async';
      pic.loading = small?'lazy':'eager';
      pic.onload = () => { fallback.hidden = true; };
      pic.onerror = () => { pic.hidden = true; };
      pic.src = src;
    }
  }
  function mount(root, {stage, roster, draft, confirm, emptyText}) {
    const intel = stage.intel;
    const wrap = el(root,'section','aht-layout');
    wrap.setAttribute('aria-label','选择出战角色');
    const top = el(wrap,'header','aht-top');
    el(top,'span','aht-eyebrow','✦  ASTRAL TEAM');
    el(top,'h2','', '选择出战角色');
    el(top,'span','aht-stage',stage.id+' · '+stage.title);
    const core = el(wrap,'div','aht-core');
    const countPanel = el(core,'aside','aht-side aht-count');
    el(countPanel,'h3','','编队人数');
    const countLabel = el(countPanel,'strong','aht-number');
    const dots = el(countPanel,'div','aht-dots');
    const dotNodes = Array.from({length:SIZE},()=>el(dots,'span','','⬡'));
    dots.setAttribute('aria-hidden','true');
    el(countPanel,'p','', '点击槽位，再选择角色。');
    const grid = el(core,'div','aht-slots');
    const matchPanel = el(core,'aside','aht-side aht-match');
    el(matchPanel,'h3','','元素克制');
    const pair = el(matchPanel,'div','aht-pair');
    const weaknesses = summarize([],intel).weaknesses;
    for (const k of weaknesses) badge(pair,k);
    if (weaknesses.length) el(pair,'span','','→');
    badge(pair,intel.enemy);
    el(matchPanel,'small','','全队克制加成');
    const bonus = el(matchPanel,'strong','aht-number');
    const matches = el(matchPanel,'p','');
    el(matchPanel,'small','aht-preview','按成员弱点相加，仅供编队参考；实际伤害按各自技能元素结算');
    const bottom = el(wrap,'footer','aht-bottom');
    const bench = el(bottom,'div','aht-bench');
    el(bench,'h3','','角色头像');
    const bar = el(bench,'div','aht-bar');
    const prev = button(bar,'aht-nav','‹',()=>go(-1),'上一组角色');
    const pool = el(bar,'div','aht-pool');
    const next = button(bar,'aht-nav','›',()=>go(1),'下一组角色');
    if (!roster.length) el(pool,'p','aht-empty',emptyText||'暂无本地角色档案');
    function go(direction) { pool.scrollBy({left:direction*pool.clientWidth,behavior:'auto'}); }
    function arrows() {
      prev.disabled = pool.scrollLeft <= 1;
      next.disabled = pool.scrollLeft + pool.clientWidth >= pool.scrollWidth - 1;
    }
    pool.addEventListener('scroll',arrows,{passive:true});
    const actions = el(bottom,'div','aht-actions');
    const status = el(actions,'p','', '支持1至4名角色出战');
    status.setAttribute('role','status');
    const launch = button(actions,'aht-launch','确认出战 ›',()=>{
      const party=draft.slots.filter(i=>Number.isInteger(i)&&roster[i]).map(i=>roster[i]);
      if(party.length)confirm(party);
    });
    const demo = button(actions,'aht-demo',null,()=>confirm(null));
    el(demo,'span','aht-demo-label','使用训练角色');demo.hidden=!stage.training;demo.disabled=!stage.training;
    const picks = roster.map((c,i)=>{
      const b = button(pool,'aht-pick',null,()=>{
        const existing = draft.slots.indexOf(i);
        if (existing !== -1) { draft.slots[existing] = null; draft.focus = existing; }
        else {
          draft.slots[draft.focus] = i;
          const nextEmpty = draft.slots.indexOf(null);
          if (nextEmpty !== -1) draft.focus = nextEmpty;
        }
        draw();
      },name(c));
      picture(b,c,true);
      el(b,'span','aht-role-name',name(c));
      return b;
    });
    const cards = Array.from({length:SIZE},(_,i)=>button(grid,'aht-card',null,()=>{draft.focus=i;draw();}));
    function draw() {
      const count=draft.slots.filter(i=>Number.isInteger(i)&&roster[i]).length;
      const summary = summarize(draft.slots.map(i=>roster[i]),intel);
      countLabel.textContent = summary.count+' / '+SIZE;
      bonus.textContent = '+'+summary.bonus+'%';
      matches.textContent = summary.matches+' 名克制角色';
      dotNodes.forEach((d,i)=>{ d.textContent = i<summary.count?'⬢':'⬡'; });
      picks.forEach((b,i)=>b.setAttribute('aria-pressed',String(draft.slots.includes(i))));
      cards.forEach((b,i)=>{
        const c=roster[draft.slots[i]];
        b.setAttribute('aria-pressed',String(draft.focus===i));
        const order='0'+(i+1);
        const state = c ? name(c)+'，实际出战' : '空槽';
        b.setAttribute('aria-label',order+' '+state);
        b.replaceChildren();
        el(b,'span','aht-order',order);
        if (c) {
          picture(b,c,false);
          const line=el(b,'span','aht-slot-name');
          badge(line,element(c));
          el(line,'span','',name(c));
          el(b,'span','aht-lead','出战');
        } else {
          el(b,'span','aht-add','＋');
          el(b,'span','aht-slot-name','未编入');
        }
      });
      launch.disabled = !summary.count;
      status.textContent = count ? '确认 '+count+' 名成员共同出战' : '支持1至4名角色出战';
    }
    draw(); arrows();
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(()=>{
        if (!wrap.isConnected) observer.disconnect();
        else arrows();
      });
      observer.observe(pool);
      return ()=>observer.disconnect();
    }
    return ()=>{};
  }
  window.AstralHuntTeam = Object.freeze({mount,summarize,portrait:art});
})();
