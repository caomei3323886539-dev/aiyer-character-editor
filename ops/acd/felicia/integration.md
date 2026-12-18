# Felicia R1: gated battle integration

The Android landscape client exposes CHR-900002 R1 in 星桥演练 only when the public
official roster, account collection, signed art manifest hash and test-server
authorization agree. The first slot is Felicia; optional Slaytia uses automatic
basic attacks in the RC3 formation engine. Slaytia-only battles stay on their
original path. The RC3 engine and controller are included locally, not loaded from
a network response; no trial, local archive, or generic damage fallback.

The server resolves owned characters from PostgreSQL, pins current published
revisions to verified issuance envelope/digest records, reads the saved level
and unlocked talent slots, and starts an expiring snapshot with a server seed.
It rechecks revision and progression, then replays commands through the same
pinned RC3 rules before issuing a receipt. The training route has no loot,
inventory, stamina, recruitment or progression writes. A retried finish with
the exact same command log returns the same receipt; mismatched resubmissions
are rejected. Combat additions beyond RC3 (e.g. teammates' own skill selection
and gear settlement) are not introduced by this integration.

## Isolated deployment and device validation
- Do not run `mechanics/staging.sql` against production. Apply on a non-live project
  with authentic Supabase sessions and the verified issuance/private tables.
  The Edge handler defaults to closed and rejects the known live project
  even when manually configured. Do not route a public Android build to testing.
- A restricted staging Android build must point the existing account client
  at that isolated Supabase project and use the same project for authentication,
  official catalog and collection. Never change the checked-in public defaults.
- Stage the signed R1 official release and verified assets there, under the
  approved player paths. Set `ASTRAL_FELICIA_MODE=isolated-acceptance`, provide a
  dedicated TLS staging DB connection with only needed table permissions, and
  set `ASTRAL_FELICIA_CANDIDATE_POLICY` to an operator-reviewed JSON with
  `catalog:{id:{digest,envelope}}` and `enemies:[...]`. The `digest` uses
  `digest([revision, battle_config])` from match.mjs; `envelope` is from verified
  issuance, never computed from the unsigned candidate. Provision a limited
  database role with needed reads/lock privileges and match-table read/write
  only, across the involved schemas. The Edge uses auth and staging test
  membership plus a live auth-session ID. Sign-in, assets, and an issued role in
  this isolated server are prerequisites; none are inferred from a CI pass.
- Open U 终端 → 讨伐 → 01-01 星桥演练 → 选择出战角色. Cover solo and one
  supported ally. Use 普攻 to place a mark, select a marked enemy for 生命链·转,
  select a living ally for 生命链·共享, then verify 魂·雷击, exhaustion and the
  server-confirmed result. Reconnect before retrying a result. Check unauthorized
  account, account change, off-line role roster and existing Slaytia path.
- Owner-signed production R1, production endpoint, assets availability, true
  handset verification, and release approval remain distinct gates.

## Reproduction
```sh
npm install --prefix /tmp/felicia-tests --no-save @electric-sql/pglite@0.6.3
NODE_PATH=/tmp/felicia-tests/node_modules node --test tests/felicia-official-battle.test.mjs
node --test tests/hunt-stages.test.mjs tests/portrait-combat.test.cjs tests/bounty-replay.test.mjs
```

With Playwright installed: `CHROME=/path/to/chrome python tests/felicia-landscape.py`.
CI is isolated, does not sign a role, deploy the Edge, or publish an APK.

## Verify exact R1 signing artifacts before deployment

The current production publisher only accepts its growth engine and does not
accept the soul extension package. Do not flatten R1 to fit it. The isolated
issuer has a separate `astral-felicia-stage-issuance/1` envelope: approved
package and all three PNGs, exact RC3 engine and source commit, staging project,
key fingerprint and expiry. Use a dedicated staging authority key; the
verification public key must come from trusted staging configuration, not the
uploaded candidate. A verified staging envelope is not a production release.

Run the offline signing rehearsal against the unzipped approved
`Felicia-R1-Mechanism-RC3.zip`:

```sh
node ops/acd/felicia/check-stage-signature.mjs /path/to/extracted-candidate "$(git rev-parse HEAD)"
```

The test generates and discards a temporary key and rejects changes to the
project, candidate, avatar and signature, as well as expiry. It does not create
a real project, issue any database rows, upload art or register a player. A live
staging deployment must import only the exact verified payload and verify the
returned catalogue and checksum before allowing the device to see the role.
