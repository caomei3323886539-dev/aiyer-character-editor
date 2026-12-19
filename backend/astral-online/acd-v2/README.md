# ACD V2 preflight and compatibility baseline

This is an **offline, non-mutating** milestone. It does not reserve IDs, sign, grant ownership, update pool odds, or deploy services.

1. Load a registry snapshot from the trusted operator environment. Draft assignment honors explicit legacy IDs, preserves existing role revisions, skips published/reserved/retired IDs, and refuses unknown or ambiguous legacy mappings. The assigned range must be explicitly configured. Apply the separate reservation transaction before using an assigned number for packaging; offline planning alone does not reserve it.
2. Validate role package bytes with the existing authority entry point; preserve the existing canonical V1 contract and sealed Felicia R1 path. Build the V2 batch plan from the validated package and signed-manifest digests. Do not renumber a previously issued character.
3. Run `preflightPlan` with the verified registry fingerprint, trusted engine/Android support matrix and reviewed pool roster. It binds the effective review to the target build, registry snapshot, expected role revisions, pool revision/digest and allowed engine class. A browse-only pool remains browse-only; the review digest is not an approval, and pool probabilities are not written.
4. Run the existing dual-signature verification. Before any future activation, recheck reservations, permissions, the exact reviewed bundle and live acceptance; require fresh Owner approval and separately valid recruitment authorization where applicable.

Verified baseline: `integration/acd-v2` at `83b804fd36499f6eb17de717d215dac01d0e20d9`; production reference `main` at `aa95457190a2a761f0788c11014cf37b1a05f6bf`; Felicia acceptance at `dd967bafc2f9d296a08c1f426106d5ffe6a28c3a`. Production is read-only for this milestone: `CHR-900001` Slaytia R2 and `CHR-900002` Felicia R1 are published. Owner Studio V16 is separate from the repo; do not replace it with the equipment workbench.

## Remaining integration gates

- Add isolated transactional activation and a batch approval receipt path on top of the trusted publisher. Cover concurrent batches, exact retries, aborts, and rollback without rewriting player ownership/progress.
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

## Unified candidate input and verification

After reserving an ID, load `get_reservation_snapshot(requestId)` from the
private database. It combines the current official catalog and reserved keys in
one read, including V1 drafts that block reuse. Do not accept a snapshot,
resource trust key, capabilities, or pool settings from upload data.

`prepareReleaseCandidate` consumes canonical V1 character packages and a single
resource manifest targeting the chosen build. It checks all members against the
snapshot, matches each package's image metadata to the manifest, reuses the
engine and pool preflight, and records a single candidate digest covering the
source commit, manifest, exact membership and review. This is not an asset
delivery or signature check yet. A recovered reservation receipt is not enough:
read a fresh snapshot again before the next release step.

`verifyReleaseCandidate` takes the operator's recorded digest, recomputes it,
then uses the existing exact-byte, pinned-resource and per-role Owner
signature checks through `verifyBatch`. It does not create an approval,
authorise pool binding, publish or activate anything. A release still requires
independent Owner approval of the exact batch and a live transactional
recheck; the additional batch authorisation is not implemented by this change.

### Isolated batch activation

`prepareAcceptanceActivation` re-runs the exact candidate's V1 verification
before emitting a private DB operator document. This document is deliberately
not an approval. Do not persist it in a public artifact or accept it from a
client. In an isolated database, the operator can register the exact candidate
against a reserved batch and an active Owner. A batch authorization expires
within 15 minutes and may be revoked before use. Approval creation, each
unchanged V1 issue call, and the final retry receipt commit together. If any
role fails, the whole transaction rolls back. An exact retry retrieves the
original receipt without issuing again.

The acceptance SQL does not grant execution to the V1 worker, application
service role or clients. It does not authenticate a browser session or inspect
MFA; no production adapter is present. Keep it off production. Next: connect
an authenticated Owner approval to the exact review, validate CI provenance
online via the trusted publisher, and add an authoritative pool adapter.
Pool-linked activation is explicitly rejected until that adapter exists.
No ownership grants, account writes, pool opening, or probability changes
are part of this SQL.

### Owner review and confirmation (acceptance only)

The private controller reuses the V1 verifier for the exact trusted GitHub workflow,
commit, branch and successful job attempt and the existing dual-signature candidate
verification. The existing Supabase Auth and operator-status checks also require a
live, TOTP-backed Owner session on the designated acceptance project, not just an
authenticated admin. Confirmation requires a saved, unexpired review for the same
Owner session and binds the candidate, package/asset evidence and exact CI attempt.
It revalidates before writing an authorization. Review confirmation is serialized
with the private DB authorization; it does not perform activation.

`owner-confirmation.sql` provides operator-only save/read/confirm functions, with no
new grants. The controller still needs a trusted credential broker and immutable
candidate storage wired by the release service. No public endpoint, live Site/deploy,
key material, or production database connection is shipped here. Pool-linked
activation remains disabled until authoritative pool validation is installed.

### Approved recruitment configuration

For linked candidates the Owner preview discards the submitted pool map and
loads the season-one file from an operator-approved immutable Git commit and
verifies the full file hash and configured revision. Pool membership comes
from that exact config, not from the character package. The preview lists the
approved slot count and unresolved configuration slots; those counts are not
proof of current publication or eligibility. An updated config revision or
changed bytes invalidate the old candidate review.

Pool-linked candidates are still review-only: the controller issues no
confirmable review ID and creates no activation authorization for them. The
existing unlinked role flow is unchanged. No draws, balance changes, reward
grants or updates to the approved configuration are implemented here. A
transactional pool-binding adapter and live publication checks are still
required before enabling pool-linked activation.

### Acceptance Studio HTTP and browser integration

Mount `makeAcceptanceStudioHandler` on a dedicated HTTPS acceptance origin with
the existing trusted Owner confirmation configuration (artifact loader, review
store, CI policy, current approved pool source, acceptance Auth). It exposes two
same-origin JSON POSTs, `/acd-v2/owner/review` and `/acd-v2/owner/confirm`.
Authentication uses the existing acceptance session bearer, not cookies or
client-supplied release configuration. The browser adapter
`makeAcceptanceStudioClient` accepts the Studio's existing token-read callback,
keeps the review in memory only, and sends the exact reviewed ID and digest.
Call `reset()` when switching accounts or closing the review. Render confirm
only when `canConfirm` is true, and show a confirmation response as
**authorized, not activated**. There is intentionally no activate route.

Browser-to-controller tests exercise both authorized and pool-review-only
paths using the actual sealed Felicia asset fixture and simulated upstream
account/CI responses. No listening service or Studio website is installed by
this change. Deployment still requires a staging host, trusted immutable
artifact loading and a private database broker; none of these may use player
credentials, grant new V1 worker privileges, or point to production.

### Stored acceptance Studio

`makeStoredAcceptanceStudio` wires the browser review/confirm routes to a
read-only staging directory and parameterized private PostgreSQL statements.
It has no activate route and must not use the V1 publisher worker, service-role
REST client, or a production connection. Set the project ref on the host to
`ertlbibrsblzyhlijmir` and separately verify that both the private PostgreSQL
connection and staging Auth point there before serving traffic. This factory
does not provision credentials, roles, an HTTP listener, or deploy a website.

For each server-allowlisted request UUID, place these files below
`<root>/<request UUID>/`: `candidate.json`, `manifest.json`, `manifest.sig`,
`resources/assets/…`, and `roles/<CHR-ID>/{package.json,envelope.json,owner.sig}`.
The operator controls the read-only mount (including its parents). Pin the exact
SHA-256 bytes of `candidate.json` in trusted configuration; the descriptor pins
all other input documents and signatures. Use the package bytes already
approved by V1, the original signature bytes (not base64 files) and the signed
manifest's original bytes. Generate a new review (not an in-place change)
when the approved descriptor changes. The descriptor has schema
`acd-studio-staged-candidate/1`, target `isolated-acceptance`, request ID, source
commit, build code, CI run, the recorded candidate hash, the two resource
document hashes and the role entries; see the stored Studio regression for the
exact shape. The reservation snapshot comes from the private DB at each review
and confirmation. Signed asset digests and Owner signatures are still checked
by the unchanged V1 verifier. Linked pools remain read-only.

Apply the staging SQL through `owner-confirmation.sql`. Its writes recheck the
live verified Owner session and bound TOTP under database locks, in the same
transaction as the approval. The adapter accepts a server-only
`query(sql, values)` function compatible with PostgreSQL drivers. Provisioning a
restricted staging identity and verifying the real hosted path are separate
steps; do not expose the SQL functions through a public API.

### Staging database connector

Install `studio-db.sql` only in the locked Felicia acceptance project. It is
additive: the new review worker cannot log in, cannot activate a batch, and
cannot read player tables or the generic V1 publication schema. Its private
bridge exposes only candidate snapshot, save, owner/session-scoped read, and
confirmation. Existing game permissions are unchanged. Do not expose this
schema through the Supabase Data API.

A dedicated server adapter can construct `makeHostedAcceptanceStudio` with
a PostgreSQL Pool constructor, dedicated staging login, and the provider's
trusted CA. The adapter only permits the direct staging DB or its Singapore
session pooler on port 5432, requires verified TLS, and runs the four
parameterized statements under a transaction-local worker role. Successful
approval does not activate anything. No login is provisioned by the migration;
future provisioning must use a restricted staging-only identity and grant it
only the ability to switch to this worker. Do not reuse production keys, a
general-purpose database login or a service-role token.

### Loopback staging HTTP entry point

`serveHostedAcceptanceStudio(config)` assembles the same stored approval
handler and restricted PostgreSQL connection behind a Node loopback
listener. Use a separate staging HTTPS host. Forward only the two same-origin
POST routes to the loopback port, without rewriting Origin or terminating
authentication at the proxy. Do not serve this listener directly on a
public network; the HTTPS proxy and its rate limits are separate deployment
configuration. Configure the ingress process from the host's secret store,
not the browser or Git. Call `close()` during shutdown to drain requests and
close the DB pool.

The regression now sends requests over a real local socket from the browser
transport through the handler, pinned files, and the existing verifiers.
Auth and the PostgreSQL query transport in that test are fixtures; no live
Owner, TLS ingress, or production credentials are exercised by it.

### Prepare the private acceptance candidate directory

From trusted staging tooling, call `stageVerifiedStudioCandidate` in
`studio-candidate-bundle.mjs` with an existing private staging root,
the exact candidate inputs and recorded candidate SHA-256, the existing
signature-verification bindings and public key, and the candidate CI run ID.
The helper does not take a private key. It copies only referenced signed assets,
writes the existing Studio directory format under the request ID, then reloads
it through the same loader the review server uses and verifies the copy. An
existing request directory is never overwritten; a failed copy is not pinned.

A successful result provides the descriptor SHA-256 to record in the private
host's `approvedDescriptors` map. It is **not** Owner approval, live CI
attestation, deployment, or permission to activate the role. Keep the root
private and writable only by trusted staging tooling, and mount it read-only
for the hosted reviewer. Real review still reads the current reservation and
CI evidence and checks the Owner's active MFA session.

### CI evidence for a non-production candidate

Push the exact candidate commit to a staging candidate branch named
`release/acd-v2-acceptance-<candidate>` in this repository. The foundation
workflow runs the five existing checks on that commit, while the ACD V2
workflow independently runs the offline and database regressions. Collect
both run IDs for the acceptance record; the two-job regression is not the
five-job foundation evidence consumed by the Owner review service. The
staging operator must independently approve the exact revised foundation
workflow file digest and candidate branch before pointing the Studio to it.
Do not reuse the workflow digest from the original Felicia R1 commit.

These are read-only test workflows. They do not use a production environment,
sign releases, publish artifacts, or substitute for a real hosted Owner
session, approved candidate signatures, and device acceptance.

### Staging-only Edge transport

`studio-edge.mjs` adds the locked-down transport for a potential Edge
deployment. The browser adapter sends the existing review/confirm payload and
bearer only to the isolated Supabase project and its two named routes. The
server adapter validates the exact acceptance Site origin and allowed
preflight headers, then invokes the unchanged reviewer in-process. It does
not accept a different host, configure gateway JWT checks, set up the
database connection or provide an activation route. Keep the existing
bounded reviewer and Owner/TOTP checks in the host.

The test runs the staged Felicia fixture through both the loopback and Edge
transport contracts. This is a local transport test, not proof of a deployed
Edge gateway, live Owner approval, or a real issuance.

### Stage a private candidate for the Edge runtime

The offline bundler returns a non-secret `objectInventory` of relative paths,
sizes and hashes. On the isolated Supabase project only, stage the files in a
private bucket named `acd-v2-private-review`, with the request UUID as prefix.
Give the server short-lived, per-object signed GET URLs for that inventory as
`candidates.approvedObjects`; do not put them in Git, browser assets, log
messages or client responses. No bucket list/write credentials or Supabase
service-role key are needed by this loader. When using private objects do not
supply a local root or local descriptor pins.

The transport first authenticates the Owner. The materializer streams each
operator-pinned object into an invocation-local temporary directory; it
enforces fixed URL paths, sizes, hashes and expiry/failure through Storage.
Then the existing loader and reviewer check the exact descriptor, signatures,
CI, current reservation and Owner session. After each review or confirmation
attempt the directory is removed. On unavailable or changed storage, it fails
closed. The local tests use signed fixture bytes with a simulated Storage
response; they do not create a cloud bucket or issue a real approval.

### Run the Edge runtime acceptance fixture

Run `bash backend/astral-online/acd-v2/studio-edge-runtime.test.sh` with
Deno 2.6.3. This copies the tracked code and signed fixture into a disposable
directory and grants Deno scoped file access, with no network access. Its
temporary CommonJS marker is required for Deno to interpret the original UMD
combat modules loaded by the V1 verifier. Keep that packaging marker in any
future Edge artifact without introducing a repo-wide package type change.

This tests the Fetch API Edge transport with the unchanged signed resource
and release verifier in Deno. It does not mock the runtime using Node. The
Node job continues to cover the standalone Node HTTP listener and symlink
handling. Auth, GitHub responses, database, and object downloads are still
fixtures: this is not a live Supabase Edge deployment or production receipt.

### Hosted read-only readiness pilot

Deploy the separate `astral-acd-v2-readiness` function only on the isolated
project, not on the production project. Package `studio-readiness.entry.mjs`,
`studio-readiness.mjs`, and a generated `studio-readiness.config.mjs` that
default-exports the project's publishable browser key. Require gateway JWT
verification. This pilot calls the unchanged operator-status RPC with the
user's bearer and only returns limited checks to a live Owner at MFA level
2. It never reads credentials, deploys candidates, issues roles, creates
approvals or rolls back. Its capability flags must not be repurposed for
writes; the real approval/activation/rollback transports require independent
verified wiring. No explicit readiness response, wrong origin, expired or
non-owner session implies a locked UI.

### Prepare a forward rollback

For standard supported roles, `prepareForwardRollback` compares exact
operator-pinned current and immediately prior canonical packages from trusted
history, retaining the character ID. It proposes a new monotonic revision
that uses the prior configuration and lists the exact historical resource
bytes to copy into new revision paths. The result is not signed or approved.
The new resource manifest, existing signature checks, fresh Owner approval,
and normal transactional release are still required. Pool assignments are
not modified; sealed extensions remain outside this standard automation.

The disposable PostgreSQL fixture exercises independent Owner-confirmation
and activation for an R1 → R2 → restored-as-R3 sequence with fixture evidence;
it checks replay receipts, audit and the unchanged player's level and
breakthrough. It is not a live, signed release or a deployed rollback route.
