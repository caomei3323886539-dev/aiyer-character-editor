# 星环航迹 · UI 素材切换与验收

181 starts from the completed 180 recruit page, not from the older Clearblue layouts. Retired 3 legacy recruit banners (4,113,754 source bytes). Old commits retain copies for rollback. Active 180 art, shared navigation icon, Back, wallet icons, invitations, game records and resource manifests are not removed. Failed art now uses a neutral contextual state rather than loading another pool's old banner.

The redesigned lobby, official/local roster, backpack, weapon and contract pages are not joined to this patch. Their existing assets and styling currently render in the client. Retire ownership per surface only after its replacement has landed. Keep anything that is still also used by a picker, data editor, lobby backdrop, alternate status or loading transition.

For each next page:
1. Record the exact approved composition and build entry, then inventory its background, control chrome, disabled/selected art, placeholders and shared assets from static references and runtime network/computed styles.
2. Connect the new parts to existing controllers. Do not bake buttons, balances, status, labels or sample inventory into a full screenshot. Remove obsolete CSS at the same point as the final old asset reference; include the no-data and failed-art path.
3. Verify current, empty, missing art, overflow and narrow landscape states in the Android entry. Compare actual screenshots to the approved design, including the restoration of focus/back routing. Inspect APK inventory before requesting real-device acceptance.
4. Remove only unreferenced retired assets. Keep rollback through Git history. OTA remains a separate release decision.
