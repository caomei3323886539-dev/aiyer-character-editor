# Astral Build & Release System

Production baseline: 0.14.6 (build 92). Target: 0.15.0 (build 94); build 93 is not separately released.

## Release lanes
- Client: signed APK, three-part versionName and monotonically increasing versionCode; title shows four parts. Candidate: Android APK workflow. Publish only after explicit approval and successful candidate checks. Never replace an existing release.
- Resources: signed complete media manifest per installed clientCode; monotonically increasing resourceVersion (R0001 etc.). Images and supported audio are independent of APK updates. Source build and source publish workflows are separate; validate signatures, paths, hashes and compatibility. Preserve immutable version directories.
- Config: signed data-only announcements (C0001 etc.), independent of client and resource versions. Use config-publish workflow with explicit approval; reject stale versions and unknown fields. No remote executable code.
- Schema: track archive compatibility separately (S0001 etc.); do not change existing storage or migrate without tested migration.

## Unified release gates
Record the exact candidate commit, version, workflow runs and artifact. Require Android APK, archive regression, combat regression and Android resource continuity checks for client release; require announcement regression for configuration changes and independent resource regression for resource publishing changes. Verify actual published assets separately from workflow initiation. Never claim device acceptance based on CI.
Keep production unchanged until approval. GitHub remains the distribution channel; no paid infrastructure. Multiple mirrors do not guarantee mainland network access.

## Storage safety
Do not delete archives, signed announcement cache, active or previous media snapshots, historical reusable media, or resumable download files as part of routine cleanup. Only explicitly identified disposable cache may be removed, with active task coordination. Logical file sizes may double-count hard links.

## Acceptance
Verify fresh install, upgrade preserving archives, resource-only update without APK installation, unchanged resource reuse, interrupted download, invalid signature rejection, rollback, offline startup, announcement refresh and unread state. Record commit, artifact, version and actual device results separately from automated build results.
