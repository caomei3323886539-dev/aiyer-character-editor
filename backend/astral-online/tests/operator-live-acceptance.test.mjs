import test from 'node:test';
import assert from 'node:assert/strict';
import { acceptOperator } from '../operator-live-acceptance.mjs';
const factor = '00000000-0000-4000-8000-000000000001';
const challenge = '00000000-0000-4000-8000-000000000002';
const aal1 = 'isolated.fixture.password-token';
const aal2 = 'isolated.fixture.elevated-token';
const ok = body => Response.json(body);
function setup(mutations = {}) {
  const calls = [];
  let revoked = false;
  async function fetcher(url, opt) {
    const u = new URL(url);
    const path = u.pathname + u.search;
    const auth = opt.headers.Authorization?.slice(7);
    const data = opt.body && JSON.parse(opt.body);
    assert.equal(u.origin, 'https://pzpqkcaqqkkglvbatosc.supabase.co');
    assert.match(opt.headers.apikey, /^sb_publishable_/);
    assert.equal(opt.redirect, 'error');
    calls.push([path, auth]);
    if (path === '/rest/v1/rpc/astral_operator_status') {
      if (!auth || (revoked && !mutations.revokeIgnored)) return new Response(null, { status: 403 });
      return ok({ schemaVersion: 1, authority: 'owner', sessionActive: true, totpBound: true,
        mfaSession: auth === aal2, authorityKeyConfigured: true, publisherLoginConfigured: true,
        issuanceEnabled: !!mutations.unlocked });
    }
    if (path === '/auth/v1/token?grant_type=password') return ok({ access_token: aal1 });
    if (path === '/auth/v1/user') return ok({ factors: [{ id: factor, factor_type: 'totp', status: 'verified' }] });
    if (path === '/auth/v1/factors/' + factor + '/challenge') return ok({ id: challenge });
    if (path === '/auth/v1/factors/' + factor + '/verify') {
      assert.deepEqual(data, { code: '123456', challenge_id: challenge });
      return mutations.badOtp ? new Response(null, { status: 400 }) : ok({ access_token: aal2 });
    }
    if (path === '/auth/v1/logout?scope=local') {
      revoked = true; return new Response(null, { status: 204 });
    }
    assert.fail('Unexpected request');
  }
  return { calls, run: () => acceptOperator({ fetcher, readLogin: async () => ({ email: 'owner@example.test', password: 'fixture' }), readCode: async () => '123456' }) };
}
test('real-flow adapter: no credentials logged; revokes only acceptance session and validates denial', async () => {
  const { calls, run } = setup();
  assert.deepEqual(await run(), { anonymous: 'denied', aal1: 'not-elevated', aal2: 'verified',
    revokedSession: 'denied', productionCredentials: 'registered', officialIssuance: 'locked' });
  assert.deepEqual(calls.slice(-2), [['/auth/v1/logout?scope=local', aal2], ['/rest/v1/rpc/astral_operator_status', aal2]]);
});
test('unlocked configuration stops before any MFA challenge', async () => {
  const { calls, run } = setup({ unlocked: true });
  await assert.rejects(run(), /AAL1_OR_PRODUCTION_CONFIGURATION_MISMATCH/);
  assert.equal(calls.some(([p]) => p.includes('/factors')), false);
  assert.deepEqual(calls.at(-1), ['/auth/v1/logout?scope=local', aal1]);
});
test('bad TOTP fails and cleans up the fresh password session', async () => {
  const { calls, run } = setup({ badOtp: true });
  await assert.rejects(run(), /TOTP_VERIFY_HTTP_400/);
  assert.deepEqual(calls.at(-1), ['/auth/v1/logout?scope=local', aal1]);
});
test('positive response after signout cannot pass acceptance', async () => {
  await assert.rejects(setup({ revokeIgnored: true }).run(), /REVOKED_SESSION_NOT_DENIED/);
});
