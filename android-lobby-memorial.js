(() => {
  'use strict';
  const lobby = document.getElementById('lobby');
  if (!lobby) return;

  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'astralLobbyMemorial';
  button.setAttribute('aria-pressed', 'false');
  button.innerHTML = `<span>记忆大厅</span><i aria-hidden="true"><svg viewBox="0 0 32 32" fill="none">
    <path d="M7 26h16M10 25V13A5.5 5.5 0 0 1 21 13v5" stroke="currentColor" stroke-width="2.25" stroke-linecap="round"/>
    <path d="M12 12.8c0-2.2 1.6-3.4 3.6-3.4 1.4 0 2.5.7 3 1.4L14 15v10h-2z" fill="#66c7ec"/>
    <path d="M24 2.5c0 3.1-1.7 4.8-4.8 4.8 3.1 0 4.8 1.7 4.8 4.8 0-3.1 1.7-4.8 4.8-4.8-3.1 0-4.8-1.7-4.8-4.8Z" fill="#49d5f4"/>
    <path d="M18 22h11m-3-3 3 3-3 3" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  </svg></i>`;
  const label = button.querySelector('span');
  let character = null;
  let request = null;
  let scene = null;

  function back() {
    if (!request && !scene) return false;
    request?.abort();
    request = null;
    scene?.remove();
    scene = null;
    lobby.classList.remove('astral-lobby-memory');
    button.disabled = false;
    button.setAttribute('aria-pressed', 'false');
    label.textContent = '记忆大厅';
    return true;
  }

  function setCharacter(id) {
    if (id !== character) back();
    character = id;
  }

  async function enter() {
    if (back()) return;
    const message = window.AstralMessage;
    if (character !== 'CHR-900001') {
      message?.notice(character ? '当前看板角色暂无记忆大厅。' : '请先选择已持有的看板角色。', {title: '记忆大厅'});
      return;
    }

    const pending = new AbortController();
    request = pending;
    button.disabled = true;
    label.textContent = '加载中…';
    try {
      const art = await window.AstralMemorialPack.readSlaytia(pending.signal);
      if (request !== pending) return;
      if (!art) {
        if (window.AstralUpdater?.memorialPackDownload) {
          window.AstralUpdater.memorialPackDownload();
        } else {
          await message?.notice('请在安卓端下载或导入《夜航灯下》后重试。', {title: '记忆大厅'});
        }
        return;
      }
      art.className = 'astral-lobby-memory-art';
      scene = art;
      lobby.append(scene);
      lobby.classList.add('astral-lobby-memory');
      button.setAttribute('aria-pressed', 'true');
      label.textContent = '返回大厅';
    } catch {
      if (request === pending) message?.notify('记忆大厅加载失败，请重试。', 'error');
    } finally {
      if (request === pending) {
        request = null;
        button.disabled = false;
        if (!scene) label.textContent = '记忆大厅';
      }
    }
  }

  function backFromLobby() {
    if (lobby.inert || !button.getClientRects().length || document.querySelector('dialog:modal')) return false;
    return back();
  }

  button.onclick = enter;
  window.addEventListener('astral-account-change', () => setCharacter(null));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && backFromLobby()) event.preventDefault();
  });
  window.AstralLobbyMemorial = Object.freeze({mount: top => top.append(button), setCharacter, back: backFromLobby});
})();
