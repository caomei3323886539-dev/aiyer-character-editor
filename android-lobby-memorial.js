(() => {
  'use strict';
  const lobby = document.getElementById('lobby');
  if (!lobby) return;

  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'astralLobbyMemorial';
  button.setAttribute('aria-pressed', 'false');
  button.innerHTML = `<span>记忆大厅</span><i aria-hidden="true"><img class="memorial-icon" src="assets/suntrack-profile/icon-memorial.png" alt=""></i>`;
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
