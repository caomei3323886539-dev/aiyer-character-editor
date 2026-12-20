// Profile preferences are device-local. Account identity, level and owned roster stay authoritative.
(() => {
  'use strict';
  const account = () => window.AstralAccountUI?.state()?.account;
  const profile = document.createElement('dialog');
  profile.className = 'at-profile';
  profile.setAttribute('aria-label', '个人档案');
  const icons = {
    user: 'M12 11a5 5 0 1 0 0-10 5 5 0 0 0 0 10M2 22a10 9 0 0 1 20 0Z',
    friends: 'M12 11a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9M4 22v-2a8 8 0 0 1 16 0v2ZM6 4a6 6 0 0 0 0 7 3.6 3.6 0 1 1 0-7M0 21v-2q0-6 7-6-5 2-4.5 8ZM18 4a6 6 0 0 1 0 7 3.6 3.6 0 1 0 0-7M24 21v-2q0-6-7-6 5 2 4.5 8Z',
    add: 'M9 11a5 5 0 1 0 0-10 5 5 0 0 0 0 10M0 22q0-10 9-10l4 1q-4 4-1 9ZM19 23a6 6 0 1 0 0-12 6 6 0 0 0 0 12m-1-10h2v3h3v2h-3v3h-2v-3h-3v-2h3Z',
    edit: 'm3 15 11-11 5 5L8 20l-6 1Zm13-13q2-2 4 0l1 1q2 2 0 4l-1 1-5-5ZM10 21h12v2H9Z',
    copy: 'M7 6V3Q7 1 9 1H21Q23 1 23 3V15Q23 17 21 17H18V15H21V3H9V6ZM1 9Q1 7 3 7H15Q17 7 17 9V21Q17 23 15 23H3Q1 23 1 21ZM3 9V21H15V9Z',
    camera: 'M8 5l2-3h5l2 3h4q2 0 2 2v12q0 2-2 2H3q-2 0-2-2V7q0-2 2-2ZM12 19a6 6 0 1 0 0-12 6 6 0 1 0 0 12M12 17a4 4 0 1 0 0-8 4 4 0 1 0 0 8',
    eye: 'M0 12Q12-5 24 12 12 29 0 12M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12M12 15a3 3 0 1 0 0-6 3 3 0 1 0 0 6',
    swap: 'M2 5h14V1l7 6-7 6V9H2Zm20 14H8v4l-7-6 7-6v4h14Z'
  };
  const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" fill-rule="evenodd" d="${icons[name]}"/></svg>`;
  // Only static UI markup is interpolated here. Player content always uses textContent/value.
  profile.innerHTML = `
    <img class="at-profile-art" hidden alt="">
    <header class="ap-head">
      <button type="button" class="astral-back-button" aria-label="返回"></button>
      <h2>个人档案</h2>
      <button type="button" class="astral-home-button" aria-label="返回主页"></button>
    </header>
    <nav class="ap-nav" aria-label="档案导航">
      <button data-page="info">${icon('user')}个人信息</button>
      <button data-page="friends">${icon('friends')}好友列表</button>
      <button data-page="add">${icon('add')}添加好友</button>
    </nav>
    <div class="ap-tools">
      <button class="ap-view" aria-label="隐藏界面">${icon('eye')}</button>
      <button class="ap-switch" aria-label="切换档案立绘">${icon('swap')}</button>
    </div>
    <div class="ap-panels">
      <section class="ap-panel ap-details">
        <div class="ap-strip"><h3>账号资料</h3>
          <button class="ap-copy" aria-label="复制 UID"><span></span>${icon('copy')}</button>
        </div>
        <div class="ap-identity">
          <button class="ap-avatar" aria-label="更换头像"><span class="ap-face"></span><i>${icon('camera')}</i></button>
          <button class="ap-name" aria-label="编辑档案昵称"><strong></strong><i>${icon('edit')}</i></button>
          <button class="ap-level" aria-label="权限等级与阶段奖励">
            <b></b><span></span><progress aria-label="账号等级经验" max="100"></progress>
          </button>
          <button class="ap-badges" aria-label="查看升级奖励" title="权限等级与阶段奖励">
            <span>群星旅人</span><i></i><i></i>
          </button>
        </div>
      </section>
      <section class="ap-panel ap-sign">
        <button aria-label="编辑个人签名"><span></span><b>${icon('edit')}签名</b></button>
      </section>
      <section class="ap-panel ap-showcase">
        <button class="ap-show-head" aria-label="编辑展示角色">展示角色${icon('edit')}</button>
        <div class="at-profile-slots"></div>
      </section>
    </div>
    <section class="ap-social ap-panel" hidden>
      <div class="ap-strip"><h3></h3></div>
      <div class="ap-social-body">
        <p>仅在本机为当前账号保存 UID 和备注，不会向对方发送申请。</p>
        <div class="ap-friends"></div>
        <form class="ap-add">
          <label>好友 UID<input name="uid" required inputmode="numeric" maxlength="16" autocomplete="off"></label>
          <label>备注<input name="note" maxlength="20" placeholder="选填"></label>
          <button class="ap-primary">保存到好友列表</button>
        </form>
      </div>
    </section>
    <div class="ap-toast" role="status"></div>
    <dialog class="ap-sheet" aria-labelledby="ap-title">
      <header><h3 id="ap-title"></h3><button class="ap-dismiss" aria-label="关闭">×</button></header>
      <div class="ap-body"></div>
      <div class="ap-rewards" hidden></div>
      <p class="ap-error" role="status"></p>
    </dialog>`;
  document.body.append(profile);
  const find = selector => profile.querySelector(selector);
  const sheet = find('.ap-sheet'), body = find('.ap-body'), rewards = find('.ap-rewards');
  const art = find('.at-profile-art'), slots = find('.at-profile-slots');
  const tabs = profile.querySelectorAll('[data-page]');
  const toast = find('.ap-toast'), error = find('.ap-error');
  const contacts = find('.ap-friends'), addForm = find('.ap-add');
  let owner, prefs, roster = [], page, generation = 0, timer, loading;
  function node(parent, tag, text) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    parent.append(el);
    return el;
  }
  function button(parent, label, action) {
    const el = node(parent, 'button', label);
    el.type = 'button';
    el.onclick = action;
    return el;
  }
  function notify(text) {
    clearTimeout(timer);
    if (sheet.open) { error.textContent = text; return; }
    toast.textContent = text;
    timer = setTimeout(() => {toast.textContent = ''}, 2700);
  }
  function showSheet(title, showRewards = false) {
    body.replaceChildren();
    find('#ap-title').textContent = title;
    rewards.hidden = !showRewards;
    error.textContent = toast.textContent = '';
    if (!sheet.open) sheet.showModal();
    sheet.scrollTop = 0;
  }
  function showPage(next) {
    page = next;
    for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.page === page));
    find('.ap-panels').hidden = page !== 'info';
    find('.ap-social').hidden = page === 'info';
    find('.ap-social h3').textContent = page === 'add' ? '添加好友' : '好友列表';
    contacts.hidden = page !== 'friends';
    addForm.hidden = page !== 'add';
    if (page === 'friends') renderContacts();
  }
  function clean(on) {
    profile.classList.toggle('ap-clean', on);
    find('.ap-view').setAttribute('aria-label', on ? '显示界面' : '隐藏界面');
  }
  function close() {
    generation++;
    if (sheet.open) sheet.close();
    profile.close();
    find('.ap-avatar .ap-face').replaceChildren();
    roster = [];
    owner = prefs = null;
    art.removeAttribute('src');
    slots.replaceChildren();
    body.replaceChildren();
    contacts.replaceChildren();
    addForm.reset();
  }
  function back() {
    if (!profile.open) return false;
    if (sheet.open) sheet.close();
    else if (profile.classList.contains('ap-clean')) clean(false);
    else if (page !== 'info') showPage('info');
    else close();
    return true;
  }
  profile.oncancel = e => { e.preventDefault(); back(); };
  find('.ap-dismiss').onclick = () => sheet.close();
  find('.astral-back-button').onclick = back;
  find('.astral-home-button').onclick = close;
  find('.ap-view').onclick = () => clean(!profile.classList.contains('ap-clean'));
  for (const tab of tabs) tab.onclick = () => showPage(tab.dataset.page);
  find('.ap-level').onclick = find('.ap-badges').onclick = () => showSheet('权限等级与阶段奖励', true);

  const storageKey = () => 'astral-profile-v1:' + owner;
  function readPrefs() {
    if (!owner) return {};
    try {
      const data = JSON.parse(localStorage.getItem(storageKey()));
      if (data && typeof data === 'object' && !Array.isArray(data)) return data;
    } catch {}
    return {};
  }
  function save(patch) {
    if (!owner || owner !== account()?.user_id) { notify('请先登录账号。'); return false; }
    const updated = {...readPrefs(), ...patch};
    try { localStorage.setItem(storageKey(), JSON.stringify(updated)); }
    catch { notify('保存失败，请检查设备存储空间。'); return false; }
    prefs = updated;
    if (sheet.open) sheet.close();
    render();
    notify('已保存到此设备。');
    return true;
  }
  function edit(field, title, limit) {
    if (!owner) return notify('登录后可编辑个人档案。');
    showSheet(title);
    const form = node(body, 'form');
    const input = node(form, 'input');
    input.setAttribute('aria-label', title);
    input.maxLength = limit;
    input.value = prefs[field] ?? (field === 'signature' ? '愿群星照亮前路。' : '');
    input.placeholder = field === 'alias' ? account().nickname : '填写个人签名';
    node(form, 'p', field === 'alias' ? '仅更改本机档案显示。留空恢复账号昵称。' : '最多 60 个字符，仅保存在本机。');
    node(form, 'button', '保存').className = 'ap-primary';
    form.onsubmit = e => { e.preventDefault(); save({[field]: input.value.trim()}); };
    input.focus();
  }
  find('.ap-name').onclick = () => edit('alias', '档案昵称', 40);
  find('.ap-sign button').onclick = () => edit('signature', '个人签名', 60);
  async function copyUid(uid) {
    const stamp = generation;
    try {
      await navigator.clipboard.writeText(uid);
      if (generation === stamp) notify('UID 已复制。');
    } catch {
      if (generation !== stamp) return;
      showSheet('长按复制 UID');
      const input = node(body, 'input');
      input.readOnly = true;
      input.value = uid;
      input.select();
    }
  }
  const friendList = () => Array.isArray(prefs.contacts) ? prefs.contacts.filter(c => typeof c?.uid === 'string' && typeof c.note === 'string') : [];
  function renderContacts() {
    contacts.replaceChildren();
    if (!friendList().length) node(contacts, 'p', owner ? '还没有保存好友。' : '登录后可使用好友列表。');
    for (const {uid, note} of friendList()) {
      const row = node(contacts, 'div');
      const name = node(row, 'strong', note);
      node(name, 'small', 'UID ' + uid);
      button(row, '复制', () => copyUid(uid));
      button(row, '移除', () => {
        showSheet('移除好友');
        node(body, 'p', '从本机好友列表移除 UID ' + uid + '？');
        button(body, '确认移除', () => {
          if (save({contacts:friendList().filter(item => item.uid !== uid)})) renderContacts();
        }).className = 'ap-primary';
      });
    }
    if (owner) button(contacts, '添加好友', () => showPage('add')).className = 'ap-primary';
  }
  addForm.onsubmit = e => {
    e.preventDefault();
    const uid = addForm.elements.uid.value.trim();
    if (!/^[1-9]\d{7,15}$/.test(uid) || Number(uid)<10000001 || !Number.isSafeInteger(Number(uid))) return notify('请输入有效的数字 UID。');
    if (String(account()?.uid) === uid) return notify('不能添加自己的 UID。');
    if (friendList().some(item => item.uid === uid)) return notify('该 UID 已在好友列表。');
    const note = addForm.elements.note.value.trim();
    if (save({contacts:[{uid,note}, ...friendList()]})) {
      addForm.reset();
      showPage('friends');
    }
  };

  // A profile may only select characters returned by the verified, owned roster.
  const owned = id => roster.find(c => c.id === id);
  function face(parent, character) {
    parent.replaceChildren();
    if (!character) {
      parent.innerHTML = icon('user');
      return;
    }
    const img = node(parent, 'img');
    img.alt = '';
    if (character.id === 'CHR-900001') {
      img.src = 'assets/lobby-suntrack/slaytia.png';
      img.className = 'ap-slaytia';
    } else if (character.id === 'CHR-900002' && character.revision === 1) {
      img.src = 'assets/character/official/CHR-900002/r1/avatar.png';
      img.className = 'ap-felicia';
    } else if (character.portrait) img.src = character.portrait;
    else parent.textContent = character.name[0];
  }
  function choose(field, index) {
    if (loading) return notify('正在同步已持有角色…');
    if (!roster.length) return notify(owner ? '暂无可展示的已持有角色。' : '请先登录账号。');
    const isSlot = field === 'slots';
    const ids = slotIds();
    showSheet(isSlot ? '展示角色 ' + (index+1) : field === 'avatar' ? '更换头像' : '切换档案立绘');
    const choices = node(body, 'div');
    choices.className = 'ap-choices';
    for (const c of roster) {
      if (field === 'hero' && !heroSrc(c)) continue;
      const item = button(choices, '', () => {
        if (isSlot) {
          const other = ids.indexOf(c.id);
          if (other >= 0) ids[other] = ids[index];
          ids[index] = c.id;
          save({slots:ids});
        } else save({[field]:c.id});
      });
      const pic = node(item, 'span');
      pic.className = 'ap-face';
      face(pic, c);
      node(item, 'b', c.name);
      item.setAttribute('aria-pressed', String(isSlot ? ids[index] === c.id : prefs[field] === c.id));
    }
    if (isSlot) button(body, '清空此位置', () => { ids[index] = ''; save({slots:ids}); });
    else button(body, '恢复默认', () => save({[field]:''}));
  }
  find('.ap-avatar').onclick = () => choose('avatar');
  find('.ap-switch').onclick = () => choose('hero');
  find('.ap-show-head').onclick = () => {
    if (!roster.length) return choose('slots',0);
    showSheet('编辑展示角色');
    slotIds().forEach((id,i) => button(body, '位置 '+(i+1)+' · '+(owned(id)?.name||'空位'), () => choose('slots',i)));
  };
  function slotIds() {
    const explicit = Array.isArray(prefs.slots);
    return [0,1,2].map(i => explicit ? (owned(prefs.slots[i])?.id || '') : (roster[i]?.id || ''));
  }
  function heroSrc(c) {
    return c?.id === 'CHR-900001' ? 'assets/lobby-suntrack/slaytia.png' : c?.portrait;
  }
  function render() {
    const a = account();
    const copy = find('.ap-copy');
    copy.disabled = !a?.uid;
    for (const control of profile.querySelectorAll('.ap-name,.ap-sign button,.ap-avatar,.ap-switch,.ap-show-head,.ap-add input,.ap-add button')) {
      control.disabled = !owner;
    }
    copy.querySelector('span').textContent = 'UID ' + (a?.uid || '—');
    copy.onclick = () => copyUid(String(a.uid));
    find('.ap-name strong').textContent = prefs.alias || a?.nickname || '访客';
    find('.ap-sign span').textContent = owner ? (prefs.signature ?? '愿群星照亮前路。') || '填写个人签名' : '登录后可编辑个人档案';
    const current = document.getElementById('portrait');
    const lobby = current && !current.hidden && roster.find(c => c.portrait && c.portrait === current.getAttribute('src'));
    const hero = [owned(prefs.hero),lobby,owned('CHR-900001'),...roster].find(heroSrc);
    const src = heroSrc(hero);
    art.hidden = !src;
    art.classList.toggle('ap-book',hero?.id === 'CHR-900001');
    if (!src) art.removeAttribute('src');
    else if (art.getAttribute('src') !== src) art.src = src;
    face(find('.ap-avatar .ap-face'), owned(prefs.avatar) || hero || roster[0]);
    slots.replaceChildren();
    slotIds().forEach((id, i) => {
      const c = owned(id);
      const card = button(slots, '', () => choose('slots',i));
      card.className = 'at-profile-slot';
      card.classList.toggle('at-profile-slot-selected', !!c);
      card.disabled = !owner;
      card.setAttribute('aria-label', '展示角色 '+(i+1)+'，'+(c?.name||'空位'));
      if (c) {
        const pic = node(card, 'span');
        pic.className = 'ap-face';
        face(pic,c);
        node(card,'b',c.name);
      } else node(card,'span',loading ? '…' : '+').className = 'ap-plus';
    });
  }
  async function open() {
    if (profile.open) return;
    const stamp = ++generation;
    owner = account()?.user_id || null;
    prefs = readPrefs();
    roster = [];
    loading = !!owner;
    toast.textContent = '';
    clean(false);
    showPage('info');
    render();
    profile.showModal();
    if (!owner) return;
    try {
      const result = await window.AstralPlayerRoster.load();
      if (stamp !== generation || owner !== account()?.user_id) return;
      if (result.state !== 'ready') throw Error();
      roster = [...result.roster].sort((a,b) => a.id.localeCompare(b.id));
    } catch {
      if (stamp === generation) notify('暂时无法同步角色，请重新打开档案。');
    } finally {
      if (stamp === generation) { loading = false; render(); }
    }
  }
  window.addEventListener('astral-account-change', () => {
    if (profile.open && (account()?.user_id || null) !== owner) close();
  });
  function updateLevel(rank, xp, percent, claimable) {
    find('.ap-level b').textContent = 'Lv. ' + rank;
    find('.ap-level span').textContent = xp;
    find('.ap-level progress').value = percent;
    find('.ap-badges').classList.toggle('ap-claimable',claimable);
  }
  window.AstralProfile = Object.freeze({dialog:profile,open,back,updateLevel,rewards});
})();
