# Battle Authority actual APB audit
Executes supported existing weapon rules in APB, compares baseline, checks trigger interval, follow-up, element resonance activation; contract stat curve 1–90; gear skill effects use explicit reviewed tables. Synthetic fixed scenarios are not full character balance certification. Unknown weapon/contract effects fail closed. No production release gating changed: dynamic official review remains blocked until evidence is integrated with signed real character archive and client support. No client changes.

## Locked candidate review and evidence

The locked review runtime accepts V2 battle evidence under the independent,
pinned Battle Authority RSA key and recomputes deterministic probes with APB.
The signed evidence binds the candidate identity, exact package digest, Git
source commit, static settlement digest, explicit skill growth tables (gear
only), policy, result digest and validity window. Legacy static evidence
continues to work for truly static candidates only. Registered assets, three
separate signing keys, acceptance workflow and fresh MFA remain required.
No issuance route, production database write, key registration, or OTA is
introduced here.

Supported contract commands operate on the bound owner (not a separate
summon), with independent cooldown state:

- `主人释放主力技能后恢复最大魔力的10%。每3回合最多触发一次。`
- `主人释放治疗技能时，治疗量提高20%。每2回合最多触发一次。`

The explicit numeric limit is 0.01–100% with an interval of 1–120 own actions.
Other contract text (including independently acting summons and DoT) stays
descriptive and blocks an official candidate pending a matching APB rule.
The 164 build does not execute these new contract effects; 165 is a separate
test candidate, not an approval to distribute new dynamic equipment to 164.

To generate candidate evidence offline with the designated key, use a new
output directory. The optional JSON argument is an explicitly reviewed
four-slot multiplier table; do not invent missing values.

```sh
node backend/astral-online/equipment-battle-review-cli.mjs \
  package.ael.json SOURCE_COMMIT "$BATTLE_KEY_FILE" NEW_OUTPUT_DIR \
  reviewed-skill-tables.json
```

This emits `battle-review.json`, `battle-review.sig`, and human-readable
`battle-probes.json`. The command does not upload files or sign the release
envelope. The evidence expires in one hour. Keep the private key offline.
