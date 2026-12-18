(() => {
  'use strict';
  const SIZE = 3;
  const ELEMENTS = ['火','水','风','雷','冰','草','地','光','暗','空数'];
  const profile = c => c?.characterType === 'companion' ? c.companionProfile472 : null;
  const name = c => String(profile(c)?.name || c?.name || '未命名角色');
  function element(c) {
    const value = String(profile(c)?.element || c?.element || c?.attribute || '').trim().replace(/元素$/, '');
    return value === '木' ? '草' : ELEMENTS.includes(value) ? value : '';
  }
  function art(c) {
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
  function formationIssue(slots,stage) {
    if(!slots.some(c=>c?.mechanism==='soul-link-v1'))return '';
    if(stage.id!=='01-01')return '菲莉娅目前仅开放星桥演练验收。';
    if(slots[0]?.mechanism!=='soul-link-v1')return '请将菲莉娅放在第一个出战位。';
    if(slots.slice(1).some(c=>c&&c.id!=='CHR-900001'))return '验收队友仅支持已持有的斯蕾缇娅。';
    return '';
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
  function mount(root, {stage, roster, draft, confirm,official=false,message="",retry=null}) {
    const intel = stage.intel;
    const wrap = el(root,'section','aht-layout');
    wrap.setAttribute('aria-label','选择出战角色');
    const top = el(wrap,'header','aht-top');
    el(top,'span','aht-stage',stage.id+' · '+stage.title);
    el(top,'span','','敌方属性');badge(top,intel.enemy);
    el(top,'span','','推荐元素');badge(top,intel.recommended);
    const core = el(wrap,'div','aht-core');
    const countPanel = el(top,'div','aht-count');
    el(countPanel,'h3','','编队人数');
    const countLabel = el(countPanel,'strong','aht-number');
    const grid = el(core,'div','aht-slots');
    const bottom = el(wrap,'footer','aht-bottom');
    const bench = el(bottom,'div','aht-bench');
    el(bench,'h3','','选择角色 · 再次点击已编入的角色可移除');
    bench.hidden=true;
    button(bench,'aht-close','关闭',()=>{bench.hidden=true;cards[draft.focus].focus()});
    const bar = el(bench,'div','aht-bar');
    const prev = button(bar,'aht-nav','‹',()=>go(-1),'上一组角色');
    const pool = el(bar,'div','aht-pool');
    const next = button(bar,'aht-nav','›',()=>go(1),'下一组角色');
    if (!roster.length) el(pool,'p','aht-empty',message||'暂无可出战角色');
    function go(direction) { pool.scrollBy({left:direction*pool.clientWidth,behavior:'auto'}); }
    function arrows() {
      prev.disabled = pool.scrollLeft <= 1;
      next.disabled = pool.scrollLeft + pool.clientWidth >= pool.scrollWidth - 1;
    }
    pool.addEventListener('scroll',arrows,{passive:true});
    const actions = el(bottom,'div','aht-actions');
    const status = el(actions,'p','',message||'支持1至3名角色出战');
    if(retry)button(actions,'aht-launch','重新同步',retry);
    status.setAttribute('role','status');
    const bonus=el(actions,'span','aht-number');
    const launch = button(actions,'aht-launch','确认出战 ›',()=>{
      const party=draft.slots.filter(i=>Number.isInteger(i)&&roster[i]).map(i=>roster[i]);
      if(party.length&&!formationIssue(draft.slots.map(i=>roster[i]),stage))confirm(party);
    });
    if(!official){const demo=button(actions,'aht-demo',null,()=>confirm(null));
    el(demo,'span','aht-demo-label','使用训练角色');demo.hidden=!stage.training;demo.disabled=!stage.training;}
    const picks = roster.map((c,i)=>{
      const b = button(pool,'aht-pick',null,()=>{
        const existing = draft.slots.indexOf(i);
        if (existing !== -1) { draft.slots[existing] = null; draft.focus = existing; }
        else {
          draft.slots[draft.focus] = i;
          const nextEmpty = draft.slots.indexOf(null);
          if (nextEmpty !== -1) draft.focus = nextEmpty;
        }
        bench.hidden=true;draw();cards[draft.focus].focus?.({preventScroll:true});
      },name(c));
      picture(b,c,true);
      el(b,'span','aht-role-name',name(c));
      return b;
    });
    const cards = Array.from({length:SIZE},(_,i)=>button(grid,'aht-card',null,()=>{
      draft.focus=i;draw();bench.hidden=false;arrows();
      picks[0]?.focus({preventScroll:true});
    }));
    function draw() {

      const summary = summarize(draft.slots.map(i=>roster[i]),intel);
      const count=summary.count;
      countLabel.textContent = summary.count+' / '+SIZE;
      bonus.textContent = '+'+summary.bonus+'%';
      bonus.title='队伍元素克制参考，按成员弱点合计。实际按技能元素结算。';
      bonus.hidden=!summary.matches;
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
          const p=profile(c)||c;
          const info=el(b,'span','aht-meta');
          const stars=Number(p.rarity??c.rarity??p.stars);
          const rating=el(info,'span','aht-rating');
          if(Number.isInteger(stars)&&stars>=1&&stars<=5){
            rating.setAttribute('aria-label',stars+'星');
            for(let j=0;j<stars;j++){const star=el(rating,'img','');star.src='assets/recruitment/startrack/rating-star.png';star.alt='';}
          }
          el(info,'span','',p.role||c.role||'');
          el(b,'span','aht-lead','Lv.'+(p.level||c.level||'—'));
        } else {
          el(b,'span','aht-add','＋');
          el(b,'span','aht-slot-name','添加角色');
        }
      });
      const picked=draft.slots.map(i=>roster[i]),invalid=formationIssue(picked,stage);
      launch.disabled = !summary.count||Boolean(invalid);
      if(!message||roster.length)status.textContent = invalid||(picked[0]?.mechanism?'菲莉娅主控，斯蕾缇娅作为队友时自动普攻。':count ? '确认 '+count+' 名成员共同出战' : '支持1至3名角色出战');
    }
    draw(); arrows();
    const escape=e=>{if(e.key==='Escape'&&!bench.hidden){bench.hidden=true;cards[draft.focus].focus()}};
    wrap.addEventListener('keydown',escape);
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
  window.AstralHuntTeam = Object.freeze({SIZE,mount,summarize,formationIssue,portrait:art});
})();
