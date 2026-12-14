(() => {
  const dialog = document.createElement('dialog');
  dialog.id = 'astralAccount';
  dialog.setAttribute('aria-labelledby','accountHeading');
  dialog.innerHTML = `
    <header><h2 id="accountHeading"></h2><small></small><button aria-label="关闭">×</button></header>
    <form>
      <label><svg viewBox="0 0 24 24"><circle cx="12" cy="6" r="5"/><path d="M2 22v-2a10 8 0 0 1 20 0v2z"/></svg>
        <input type="email" name="email" autocomplete="username" placeholder="请输入账号（邮箱）" aria-label="邮箱账号" required></label>
      <label><svg viewBox="0 0 24 24"><rect x="3" y="10" width="18" height="12" rx="2"/><path d="M6 10V7a6 6 0 1 1 12 0v3"/></svg>
        <input type="password" name="password" placeholder="请输入密码" aria-label="密码" required>
        <button type="button" aria-label="显示密码" aria-pressed="false"><svg viewBox="0 0 24 24"><path d="M1 12Q12 -4 23 12Q12 28 1 12Z"/><circle cx="12" cy="12" r="4"/><path class="slash" d="M2 2L22 22"/></svg></button></label>
      <div class="account-options"><label><input type="checkbox" name="remember">记住账号</label>
        <button type="button" data-mode="recover">忘记密码？</button></div>
      <output role="status"></output>
      <button class="primary" type="submit"></button>
      <div class="account-links"><button type="button" data-mode="signup">注册账号</button>
        <button type="button" data-mode="login">返回登录</button>
        <button type="button" class="local">本地进入</button></div>
    </form>`;
  document.body.append(dialog);
  const find = s => dialog.querySelector(s);
  const form = find('form');
  const {email,password,remember} = form.elements;
  const message = find('output');
  const submit = find('.primary');
  const eye = find('[aria-pressed]');
  const saved = 'astral.rememberedEmail';
  let mode, request;
  const labels = {
    login:['账号登录','LOGIN','登录','token?grant_type=password'],
    signup:['注册账号','SIGN UP','注册','signup'],
    recover:['找回密码','RECOVERY','发送重置邮件','recover']
  };
  function cancel() {
    request?.abort();
    request = null;
    submit.disabled = false;
    password.value = '';
    password.type = 'password';
    eye.setAttribute('aria-pressed','false');
    eye.setAttribute('aria-label','显示密码');
  }
  function switchMode(next) {
    cancel();
    mode = next;
    [find('h2').textContent,find('small').textContent,submit.textContent] = labels[mode];
    password.disabled = password.parentElement.hidden = mode === 'recover';
    password.autocomplete = mode === 'signup' ? 'new-password' : 'current-password';
    find('.account-options').hidden = mode !== 'login';
    find('[data-mode=signup]').hidden = mode !== 'login';
    find('[data-mode=login]').hidden = mode === 'login';
    message.textContent = '';
  }
  dialog.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => switchMode(b.dataset.mode));
  eye.onclick = () => {
    const show = password.type === 'password';
    password.type = show ? 'text' : 'password';
    eye.setAttribute('aria-pressed',String(show));
    eye.setAttribute('aria-label',show ? '隐藏密码' : '显示密码');
  };
  function proceed() {
    dialog.close('enter');
  }
  find('.local').onclick = proceed;
  find('header button').onclick = () => dialog.close();
  window.AstralAccount = {
    open() {
      if (dialog.open) return Promise.resolve(false);
      switchMode('login');
      dialog.returnValue = '';
      email.value = localStorage.getItem(saved) || '';
      remember.checked = !!email.value;
      return new Promise(resolve => {
        dialog.onclose = () => {
          cancel();
          resolve(dialog.returnValue === 'enter');
        };
        dialog.showModal();
      });
    }
  };
  remember.onchange = () => { if (!remember.checked) localStorage.removeItem(saved); };
  form.onsubmit = async event => {
    event.preventDefault();
    if (request) return;
    let config, url;
    try {
      config = JSON.parse(localStorage.getItem('aiyer_cloud_v40_config'));
      url = new URL(config.url);
      if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' ||
          url.search || url.hash || !config.key) throw Error();
    } catch {
      message.textContent = '请先在编辑器中配置云端连接，或选择本地进入。';
      return;
    }
    const controller = request = new AbortController();
    const timer = setTimeout(() => controller.abort(),15000);
    const body = {email:email.value.trim()};
    if (mode !== 'recover') body.password = password.value;
    submit.disabled = true;
    message.textContent = '正在连接…';
    try {
      const response = await fetch(url.origin+'/auth/v1/'+labels[mode][3], {
        method:'POST', signal:controller.signal, redirect:'error',
        headers:{apikey:config.key,'Content-Type':'application/json'},body:JSON.stringify(body)
      });
      const result = await response.json();
      if (request !== controller || !dialog.open) return;
      if (!response.ok) {
        message.textContent = response.status === 429 ? '请求频繁，请稍后再试。' :
          mode === 'login' ? '登录失败，请检查邮箱、密码及邮箱验证状态。' :
          mode === 'signup' ? '注册失败，请检查邮箱和密码要求。' : '邮件发送失败，请稍后重试。';
      } else if (mode === 'recover' || (mode === 'signup' && !result.access_token)) {
        switchMode('login');
        message.textContent = '请查看邮箱并按邮件中的提示操作。';
      } else if (result.access_token && result.user) {
        sessionStorage.setItem('aiyer_cloud_v40_session',JSON.stringify(result));
        if (mode === 'login' && remember.checked) localStorage.setItem(saved,body.email);
        proceed();
      } else message.textContent = '登录响应不完整，请重试。';
    } catch {
      if (request === controller) message.textContent = '连接失败，请检查网络和云端配置。';
    } finally {
      clearTimeout(timer);
      if (request === controller) { request = null; submit.disabled = false; }
    }
  };
})();
