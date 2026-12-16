# Astral Asset Governance — Round 5

Baseline: f0e4e51e878cb65c5bc5921fc2036f46675d26b6

31 candidates, 27,083,095 bytes. All are excluded by the existing Android packaging rules at the baseline. This does not demonstrate that they are unused on the Web or by external clients.

Run from a Git checkout: `python3 tools/asset_governance.py > asset-audit.json`.

Review possible references, including generated paths, cache manifests, build configuration and tests. Keep formal aliases and signed resource-updates intact. Archive the high-resolution launcher master separately before retirement. No automatic deletion is permitted by this tool. After explicit review, use a separate cleanup commit and verify Web, Android, OTA and official character resources. APK savings must be measured from a new build, not from excluded source files.
