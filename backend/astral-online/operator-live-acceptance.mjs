// Owner runs this on their own device, never CI. Does not call the publisher.
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const base = 'https://pzpqkcaqqkkglvbatosc.supabase.co';
const publishableKey = 'sb_publishable_XsYhfKarMl3cM2W6SvuMbw_WSDR8R98';
const statusPath = '/rest/v1/rpc/astral_operator_status';
const logoutPath = '/auth/v1/logout?scope=local';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isToken = x => typeof x === 'string' && /^[\w.-]{20,8192}$/.test(x);
function requireResult(ok, code) { if (!ok) throw new Error(code); }

export async function acceptOperator({ readLogin, readCode, fetcher = fetch }) {
  let token1, token2, revoked = false;
  async function request(path, method, data, access) {
    const res = await fetcher(base + path, {
      method, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15000),
      headers: { apikey: publishableKey, ...(access ? { Authorization: 'Bearer ' + access } : {}),
        ...(data === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(data === undefined ? {} : { body: JSON.stringify(data) })
    });
    return res;
  }
  async function success(path, method, data, access, stage) {
    const r = await request(path, method, data, access);
    requireResult(r.ok, stage + '_HTTP_' + r.status);
    try { return await r.json(); } catch { throw new Error(stage + '_RESPONSE_INVALID'); }
  }
  const status = (token, stage) => success(statusPath, 'POST', {}, token, stage);
  const ready = (s, mfa) => s?.schemaVersion === 1 && s.authority === 'owner' &&
    s.sessionActive === true && s.totpBound === true && s.mfaSession === mfa &&
    s.authorityKeyConfigured === true && s.publisherLoginConfigured === true && s.issuanceEnabled === false;

  try {
    const anonymous = await request(statusPath, 'POST', {});
    requireResult([401, 403].includes(anonymous.status), 'ANONYMOUS_NOT_DENIED');
    let credentials = await readLogin();
    try {
      requireResult(typeof credentials?.email === 'string' && /^\S+@\S+\.\S+$/.test(credentials.email) &&
        typeof credentials.password === 'string' && credentials.password.length > 0, 'LOGIN_INPUT_INVALID');
      const login = await success('/auth/v1/token?grant_type=password', 'POST', credentials, undefined, 'LOGIN');
      requireResult(isToken(login?.access_token), 'LOGIN_TOKEN_MISSING');
      token1 = login.access_token;
    } finally { credentials = undefined; }
    requireResult(ready(await status(token1, 'AAL1'), false), 'AAL1_OR_PRODUCTION_CONFIGURATION_MISMATCH');
    const identity = await success('/auth/v1/user', 'GET', undefined, token1, 'OWNER_FACTORS');
    const factors = (identity?.factors || []).filter(f => f.factor_type === 'totp' && f.status === 'verified' && uuid.test(f.id));
    requireResult(factors.length === 1, 'EXPECTED_ONE_VERIFIED_TOTP_FACTOR');
    const factorPath = '/auth/v1/factors/' + factors[0].id;
    const code = await readCode();
    requireResult(typeof code === 'string' && /^\d{6}$/.test(code), 'TOTP_INPUT_INVALID');
    const challenge = await success(factorPath + '/challenge', 'POST', {}, token1, 'TOTP_CHALLENGE');
    requireResult(uuid.test(challenge?.id), 'TOTP_CHALLENGE_INVALID');
    const verified = await success(factorPath + '/verify', 'POST', { code, challenge_id: challenge.id }, token1, 'TOTP_VERIFY');
    requireResult(isToken(verified?.access_token), 'AAL2_TOKEN_MISSING');
    token2 = verified.access_token;
    requireResult(ready(await status(token2, 'AAL2'), true), 'AAL2_OR_PRODUCTION_CONFIGURATION_MISMATCH');
    // Only revoke the new acceptance session, never sign out the user's other sessions.
    const logout = await request(logoutPath, 'POST', undefined, token2);
    requireResult(logout.ok, 'LOCAL_SIGNOUT_HTTP_' + logout.status);
    revoked = true;
    const after = await request(statusPath, 'POST', {}, token2);
    requireResult([401, 403].includes(after.status), 'REVOKED_SESSION_NOT_DENIED');
    return { anonymous: 'denied', aal1: 'not-elevated', aal2: 'verified',
      revokedSession: 'denied', productionCredentials: 'registered', officialIssuance: 'locked' };
  } finally {
    if ((token1 || token2) && !revoked) {
      const cleanup = await request(logoutPath, 'POST', undefined, token2 || token1).catch(() => null);
      if (!cleanup?.ok) throw new Error('TEST_SESSION_CLEANUP_UNCONFIRMED');
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (process.argv.length !== 2 || process.env.CI || !process.stdin.isTTY || !process.stdout.isTTY) {
    console.error('LOCAL_INTERACTIVE_TERMINAL_REQUIRED'); process.exitCode = 1;
  } else {
    const quiet = new Writable({ write(_chunk, _encoding, done) { done(); } });
    async function prompt(label) {
      process.stdout.write(label);
      const rl = createInterface({ input: process.stdin, output: quiet, terminal: true, historySize: 0 });
      const sigint = new AbortController();
      rl.once('SIGINT', () => sigint.abort());
      try { return await rl.question('', { signal: sigint.signal }); }
      finally { rl.close(); process.stdout.write('\n'); }
    }
    try {
      const result = await acceptOperator({
        readLogin: async () => ({ email: (await prompt('游戏 Owner 邮箱：')).trim(), password: await prompt('游戏 Owner 密码（不显示）：') }),
        readCode: async () => (await prompt('验证器的 6 位验证码（不显示）：')).trim()
      });
      console.log(JSON.stringify(result, null, 2));
    } catch (e) {
      console.error(/^[A-Z][A-Z0-9_]*$/.test(e?.message || '') ? e.message : 'LOCAL_ACCEPTANCE_INTERRUPTED');
      process.exitCode = 1;
    }
  }
}
