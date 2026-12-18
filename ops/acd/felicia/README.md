# Felicia R1 official issuance preparation

This gate is intentionally separate from the public catalog and the isolated
241 trial. It changes no production records, purchases, ownership, or APK.
The approved source, the optimized unsigned RC3 candidate, and the RC3 engine
are supplied by the owner; these are not committed by this gate.

```sh
python3 ops/acd/felicia/preflight.py \
  --source Felicia-CHR-900002-R1.json \
  --candidate Felicia-R1-Mechanism-RC3.zip \
  --engine Astral-Mechanisms-RC3.zip
node ops/acd/felicia/current-client-check.mjs \
  extracted-candidate/candidate.json extracted-engine/game/astral-mechanisms-addon.js
```

The first command requires Pillow. It checks the three file digests and exact
RGBA pixels, the reviewed four skills and four talents, the unsigned candidate
manifest, the compiled runtime pin and the Edge runtime copy. It deliberately
does not declare the result signable. The second command checks the current
portrait battle base plus the old RC3 addon in isolation: existing APB
behavior is unchanged, and a dozen formation and level combinations agree with
the RC3 replay. The RC3 match harness separately tests authenticated ownership,
expiry, revocation, snapshot changes, failure rollback, and duplicate safety
in a temporary database, with no actual reward credit.

## Release blockers

- The current player/source base does not wire the RC3 formation and soul
  target commands into the real sortie route. Preserve the existing player
  interface; do not ship the 241 training route as actual role ownership.
- Account combat and bounty currently use a Slaytia-only selector. Add a
  server-authoritative, revision-bound role snapshot and the soul replay path
  before enabling Felicia in production combat. Do not use public previews to
  authorize the roster or treat an isolated pending reward as credited.
- The official publisher needs a versioned structured extension and a
  matching character resource/signature manifest. Do not sign by falling back
  to ordinary damage/heal or switching the opaque art to preview assets.
- Go-live requires explicit Owner signing/approval and real-device
  validation. Recruitment remains separate.
