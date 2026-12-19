#!/usr/bin/env bash
# Test the Edge entry contract with Deno; do not contact a hosted service.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
work="$(mktemp -d /tmp/astral-acd-edge-runtime.XXXXXX)"
trap 'rm -rf "$work"' EXIT

# Keep the CommonJS marker scoped to this throwaway runtime layout.
# Explicit directory allowlist: never copy credentials or working files that
# are not tracked. Root JS modules contain the existing shared combat engine.
git ls-files -z -- ':(top,glob)*.js' backend/astral-online \
  official-characters/CHR-900002 resource-updates/292 assets/recruitment \
  android/app/src/main/assets/resource-signing-public.b64 |
  tar --null --verbatim-files-from -T - -cf - | tar -C "$work" -xf -
printf '%s\n' '{"type":"commonjs","private":true}' > "$work/package.json"
(
  cd "$work"
  unset ACD_ACTIVATION_FIXTURE ACD_REGISTRY_FIXTURE
  TMPDIR="$work" ACD_TEST_EDGE_ONLY=1 deno test --allow-read=/tmp --allow-write=/tmp \
    --allow-env=ACD_TEST_EDGE_ONLY,ACD_ACTIVATION_FIXTURE,ACD_REGISTRY_FIXTURE,TMPDIR,TMP,TEMP \
    backend/astral-online/acd-v2/{release-candidate,studio-edge,studio-private-objects}.test.mjs
)
