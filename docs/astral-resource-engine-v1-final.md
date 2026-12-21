# Automatic production publication after exact-commit preflight

When a main-branch commit produces a successful Android APK candidate (`build` + `stage_resources`) and Unified release preflight succeeds, Automatic production publication runs from that `workflow_run`. Signed hot-update resources are published first with the staged artifact and pinned public key; only after `resource-updates/<client_code>/manifest.json` and `manifest.sig` are on main does the workflow publish `ota/update.json` and GitHub Release `android-v<VERSION>`. Unchanged resource payloads and an existing matching release skip cleanly. `github-actions[bot]` publication commits do not start another build or publish cycle. Manual workflow_dispatch remains available for Android APK, independent resource build, and independent resource publish.

# RC1 final candidate
Build code 131. Prior signed APK succeeded; 134/135 archive checks passed. The sole failing graphics test hardcoded build 130. Replace only that version assertion with a positive integer format check; preserve graphics assertions. All required workflows now share this final marker path so a single candidate commit triggers every required check. No release approval or main change.

## Android 0.17.6.134 release candidate

Trigger the full same-commit release matrix for the centered title menu, announcements, and foreground update prompts. This checkpoint changes only release documentation; build 134 and the tested client code are unchanged. The signed APK, navigation and resource publishing smoke tests, Android offline resource continuity, and the unified preflight must all pass before any release approval is submitted.

## ACP v0.2 candidate 152
Trigger the complete same-commit validation matrix for the character resource namespace and manifest tools. No production resource publication or Android OTA approval.

## ACP v0.3 web bridge candidate
Same-commit preflight for ACP web interchange. No OTA approval.

ACP v0.3 companion four-slot exchange guard: complete validation matrix.

## ACP Express v0.4
Same-commit validation for web-only simplified preparation. No resource publishing or Android OTA approval.

## ACP v0.5 candidate 153
Same-commit preflight for local character deployment and rollback. No remote resource or OTA publication approval.

## ACP 0.6 independent equipment authoring
Same-commit tests, web-only, no release approval.

## AEL v0.1 candidate 154
Same-commit validation for local equipment library. No OTA approval.

## AEL v0.2 candidate 155
Same-commit validation for equipment gallery and atomic replacement. No OTA approval.

AEL v0.2 navigation compatibility follow-up (156): repeat same-commit preflight.

## AEL v0.3 candidate 157
PNG art, optional schema 2 equipment design, prior native back regression repair. Same-commit checks, no OTA approval.

AEL v0.3 native back compatibility follow-up (158); full same-commit validation.

## AEL v0.4 independent generator
Web-only generation preview; same-commit regression. No OTA approval.

## Android 0.17.15.247 release candidate

Run the full same-commit release matrix for the official character atlas layout, bundled and manifest-verified Slaytia artwork, and five-star display. This checkpoint does not change client code or approve OTA publication.

## Android 0.17.16.249 release candidate

Validate the glass roster and character details together with the Android resource and OTA regression matrix.

Check the updated sheet identity and favorite placement as part of the same release.


## AAG V1.0 — Android 0.17.24 / 261 release candidate

Device acceptance reported by owner. Candidate 42a67e0ca887bd2ea7a4b8448af949cb18b014a8 passed Android signing/build, resource governance, independent resource regression and resource publishing checks. Measured APK: 58,771,551 bytes. This documentation-only commit triggers the existing unified preflight and all nine required main-branch checks. No OTA approval or production release is included; publication must use the validated main build and the existing approved-ota gate.

## Android 0.17.25 / 264 release candidate

Player-only Android release with the approved star-crystal artwork for official talent slots. Candidate 6358d7156105063b838f5112a8bc9075952e35f1 passed the signed build and browser entry regression. Build 262 was installed on device; build 264 has not been separately device-tested. The owner requested publication of build 264 after the candidate handoff. This documentation change triggers the existing main-branch preflight, not OTA publication.

## Android 0.17.55 / 294 release candidate

Run the full same-commit release matrix for the official roster's Felicia avatar framing. This release checkpoint also covers the magic-gear transaction regression: its expected values use exact decimal rounding so a defense roll of 59.50 is checked against 60, as PostgreSQL returns. No production magic-gear rules, signed resource files, or card-pool settings are changed. This checkpoint does not approve OTA; use the existing approved-ota gate after all checks pass.

## Android 0.17.56 / 295 Slaytia R2 compatibility candidate

Run the same-commit release matrix for the client that can read both current R1 and the proposed R2. This checkpoint authorizes neither OTA release nor a catalog revision switch. Do not activate Slaytia R2 before the compatible client, backend replay and signed character candidate pass staged acceptance.

### Android 295: Slaytia revision 2 resource checkpoint

- The 295 V2 signed resource inventory retains the 339 V1 entries and adds only the three unchanged images of `CHR-900001/r2`. Inventory SHA-256: `afd09be744fc97a7e464f11e9ff5bd8a4d2f4a7ad58f514826d5a5c4054e36fb`.
- The supported Android candidate must be validated on a commit containing the deployed resource inventory. Rebuild and re-run the same-commit preflight after resource distribution; do not reuse the pre-distribution candidate's approval.
- Resource distribution is independent of character activation. Do not activate revision 2 before the supported player path is available and the existing revision 1 client and in-flight battle behavior are accounted for. This checkpoint neither authorizes OTA publication nor changes the live character.

### Android 296: backwards-compatible Slaytia combat

- Preserve the signed Android 295 V2 images and their existing manifest lineage. Android 296 uses the published resource paths from that release and checks each image against the official catalog hash. No role art is copied into the APK.
- The legacy Android 294/295 protocol projects the previously issued R1 while the new protocol selects the current signed version. A turn or resume continues the exact starting snapshot. Test navigation, account transport, resource verification and combat together on a single immutable commit before offering release.
