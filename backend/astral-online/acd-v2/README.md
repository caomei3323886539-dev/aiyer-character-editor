# ACD V2 preflight and compatibility baseline

This is an **offline, non-mutating** milestone. It does not reserve IDs, sign, grant ownership, update pool odds, or deploy services.

1. Load a registry snapshot from the trusted operator environment. Draft assignment honors explicit legacy IDs, preserves existing role revisions, skips published/reserved/retired IDs, and refuses unknown or ambiguous legacy mappings. The assigned range must be explicitly configured. Database reservation still needs a transaction and a unique constraint; this offline stage never claims it occurred.
2. Validate role package bytes with the existing authority entry point; preserve the existing canonical V1 contract and sealed Felicia R1 path. Build the V2 batch plan from the validated package and signed-manifest digests. Do not renumber a previously issued character.
3. Run `preflightPlan` with the verified registry fingerprint, trusted engine/Android support matrix and reviewed pool roster. It binds the effective review to the target build, registry snapshot, expected role revisions, pool revision/digest and allowed engine class. A browse-only pool remains browse-only; the review digest is not an approval, and pool probabilities are not written.
4. Run the existing dual-signature verification. Before any future activation, recheck reservations, permissions, the exact reviewed bundle and live acceptance; require fresh Owner approval and separately valid recruitment authorization where applicable.

Verified baseline: `integration/acd-v2` at `83b804fd36499f6eb17de717d215dac01d0e20d9`; production reference `main` at `aa95457190a2a761f0788c11014cf37b1a05f6bf`; Felicia acceptance at `dd967bafc2f9d296a08c1f426106d5ffe6a28c3a`. Production is read-only for this milestone: `CHR-900001` Slaytia R2 and `CHR-900002` Felicia R1 are published. Owner Studio V16 is separate from the repo; do not replace it with the equipment workbench.

## Remaining integration gates

- Reconcile the diverged V2 branch against current main before wiring runtime; preserve existing Felicia signed resource history, R1/R2 client routing and candidate fixes.
- Add an isolated transactional registry reservation/activation and approval receipt path on top of the trusted publisher. Cover concurrent batches, exact retries, aborts, and rollback without rewriting player ownership/progress.
- Add the compatibility client/server path for generic standard combat, growth and equipment/roster projections. Existing published clients and bounty code hard-code particular roles; **one compatibility client rollout is needed before routine compatible data-only releases can avoid new APKs**. Felicia remains on her sealed soul-mechanism path until replay and settlement parity are proven.
- Hook packaging, existing trust keys, GitHub preflight, and the separate Owner Studio together. Keep credentials/Owner confirmation server-side; do not copy production secrets into tests. Verify against a free isolated environment, then request production permission and real-device acceptance separately.

## Database draft ID reservation (isolated acceptance only)

`registry-reservations.sql` adds a private side registry. The trusted database
operator supplies the planner's `key`, `characterId`, and `expectedRevision`
projection and a stable request UUID. Repeating the same request returns the
original reservation; reusing that UUID for other content fails. Constraints
and a transaction serialize competing V2 reservations. IDs stay bound to
their key even if a later release is abandoned. A failed batch saves nothing.

This is not a production migration or approval endpoint. Existing role IDs and
revisions are checked against the canonical catalog; no catalog row, ownership,
battle data, or pool is changed. Unbound historical IDs must come from the
trusted reviewed legacy map, not player input. The V1 issuer is unchanged, so
V2 reservations must be allocated in a dedicated operator-configured range.
Activation must recheck V1/catalog collisions, revisions, signed package bytes,
Owner approval and pool bindings before publishing. An acknowledged replay
does not attest that catalog or approval state is still current.
