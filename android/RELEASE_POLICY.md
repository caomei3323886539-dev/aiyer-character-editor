# Astral Build & Release System

Migration baseline: public Android `0.17.62` (build `301`, tag `android-v0.17.62`). First `0.18.0` candidate: build `302`. The candidate is not an OTA release.

## Release lanes
- Client: signed APK. Keep `versionName` numeric `X.Y.Z`: feature milestone increments `Y`; a hotfix increments `Z`; reserve `1.0.0` for the separately approved first formal release. The title menu shows `vX.Y.Z`; **版本与存储** shows both version and build. Candidate labels such as RC belong in notes or filenames, not `versionName` or the OTA tag `android-vX.Y.Z`.
- Allocate `versionCode` centrally and monotonically across all distributed Android candidates and public APKs, independently of `versionName`. A changed APK sent for testing needs a new code; promoting a tested APK keeps the identical binary, code, and checksum. Record name, code, SHA, CI artifact, and acceptance status before distribution. Never reuse a distributed build code or replace a published release. Existing owner approval and same-commit gates still apply.
- Before distributing a newly numbered candidate, verify the Android application ID and signing certificate against the previous public APK, prepare and verify resources for the exact new client code without removing older manifests, then test an in-place upgrade with existing data preserved. Production publication requires separate explicit approval.
- Resources: signed complete media manifest per installed clientCode; monotonically increasing resourceVersion (R0001 etc.). Images and supported audio are independent of APK updates. Source build and source publish workflows are separate; validate signatures, paths, hashes and compatibility. Preserve immutable version directories.
- Config: signed data-only announcements (C0001 etc.), independent of client and resource versions. Use config-publish workflow with explicit approval; reject stale versions and unknown fields. No remote executable code.
- Schema: track archive compatibility separately (S0001 etc.); do not change existing storage or migrate without tested migration.

## Unified release gates
Record the exact candidate commit, version, workflow runs and artifact. Require Android APK, archive regression, combat regression and Android resource continuity checks for client release; require announcement regression for configuration changes and independent resource regression for resource publishing changes. Verify actual published assets separately from workflow initiation. Never claim device acceptance based on CI.
Keep production unchanged until approval. GitHub remains the distribution channel; no paid infrastructure. Multiple mirrors do not guarantee mainland network access.

## Automatic Android candidate chain
Bump the approved Android client version/build on main. The Android APK workflow builds the signed APK, then stages and verifies the resource manifest from the same commit. A successful run contains the APK, `independent-signed-resource-staging`, and `android-release-receipt` with the commit, run, APK digest, and resource manifest digest. Unified release preflight waits for all exact-commit regressions and the three nonexpired artifacts. Do not start Navigation regression, Resource publishing test, or independent resource staging manually for normal version bumps.
The resource staging job is main-only and has no repository write permission. Staging does not change live resource manifests or publish an APK. The resource promotion workflow can consume the staging artifact from that Android APK run. Preserve the existing device acceptance and explicit production approval, and verify the actual resource endpoint for the selected client before pushing OTA. If main advances or an artifact is replaced, rerun the entire gate and retest as required. Resource-only changes can still use the independent build lane.

## Storage safety
Do not delete archives, signed announcement cache, active or previous media snapshots, historical reusable media, or resumable download files as part of routine cleanup. Only explicitly identified disposable cache may be removed, with active task coordination. Logical file sizes may double-count hard links.

## Acceptance
Verify fresh install, upgrade preserving archives, resource-only update without APK installation, unchanged resource reuse, interrupted download, invalid signature rejection, rollback, offline startup, announcement refresh and unread state. Record commit, artifact, version and actual device results separately from automated build results.
