# Astral Build & Release System

Target client: 0.14.0 (build 85), not yet released.

## Release lanes
- Client: signed APK, three-part versionName and monotonically increasing versionCode; title shows four parts. Publish only after explicit approval and successful candidate checks.
- Resources: signed complete image manifest per installed clientCode; monotonically increasing resourceVersion (display R0001 etc.). Resource-only changes do not increment client version. Current runtime supports images only; audio remains bundled until range-serving compatibility is implemented.
- Config: planned signed data-only configuration (C0001 etc.); no remote executable code. Not yet enabled.
- Schema: track archive compatibility separately (S0001 etc.); do not change existing storage or migrate without tested migration.

## Release gates
Resource staging currently extracts from a candidate APK. Next implementation must support direct source staging, validate paths and hashes, retain immutable version directories, verify signatures with pinned key, publish files before manifest, reject stale versions, and test offline fallback. Cross-client reuse requires digest verification and compatibility checks; do not relax clientCode validation. Never overwrite a published version. Keep current production release unchanged until approval. GitHub remains the distribution channel; no paid infrastructure. Resource-only updates reduce bytes but do not guarantee mainland network access.

## Acceptance
Verify fresh install, upgrade preserving archives, resource-only update without APK installation, unchanged resource reuse, interrupted download, invalid signature rejection, rollback and offline startup. Record commit, artifact, version and actual device results separately from automated build results.
