# 星界档案 · Astral UI Master V1.0
2026-12-23 confirmed design: white / ice blue, cyan corner inlay, navy text, star-orbit details.
The approved reference is a visual target, not a screenshot to embed. **Use the standalone raster skins, real state, and existing route handlers.**

## Asset governance
- Single manifest: `assets/ui-master-v1/manifest.json`. The 16 new RGBA PNG skins use `--aum-*` tokens in `android-design-tokens.css`. Do not duplicate the originals for individual pages.
- The shipped back/home, currencies and six main navigation icons remain byte-identical. No generated equivalents replace them. The home key remains on the right of the in-game header.
- Artwork, labels, numeric state and touch areas are separate layers. Decorative panel skins use nine-slice; controls have at least 44 px interaction area. Use state assets, focus visibility and scale press rather than rectangular highlight.
- Existing distinct element, rarity, character, weapon and signed resource art are not part of the skin replacement. Do not change their pixel data, identity or official registry.
- UI migration must modify the existing common components at source rather than placing new full-screen screenshot images or generic CSS-drawn approximation over stale UI. Legacy assets can be removed only after reference and signed-resource inventory review.
- Continue using existing rounded Chinese fonts; no new font package.
- No account, battle, recruitment, costs, rewards or authorization changes.

## Candidate integration
The common system header, currency and utility shells, and lobby navigation rail now use the new skins. Universal back and home routes remain unchanged.
Reusable classes for primary/secondary/disabled buttons, tabs, small icon buttons, panels, dialog shells and slots are available in the design token stylesheet.
Migration: core player stylesheets now reuse the V1.0 asset tokens for common shells, tabs, dialogs, buttons, progress bars and inventory slots. The actual role/card art, weapon/contract thumbnails, content banners, official element icons, original back/home/nav, input and slider-thumb icons, and enemy/allied battle frames keep their approved source. Retain the old packaged assets required by existing preloads and signed-resource checks until a separate reference audit; do not delete paid-for/approved art blindly.

Verification: read-only branch-only CI runs the actual player entry with isolated account fixtures, catalog and backpack six-viewport checks, account profile and audio controls, and exports screenshots. No real accounts, signing credentials, server mutations, APK builds or OTA publication. Full visual acceptance remains open until the captured screens are inspected and physical phone acceptance is performed.
