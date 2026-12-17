# Official character development (Android 287)

Use the official catalog screen for account-owned characters, starting with
CHR-900001 / R1. No files from local character archives are read by the official
pages. Existing level/breakthrough, bond, account and mail features remain intact.

The skills and talent panels read the V1 account state. The new dimensions RPC
also returns account-scoped gear for three slots, locks, ownership state,
hourglasses and heartstones. Missing RPC / lost connection does not look like
empty gear, and unauthenticated catalog cards only show public descriptions.
The selected skill/talent slots are ordered by the published revision.

## Production rules gate

The migration deliberately creates **empty policy tables**, not an economy
rebalance. Configure skill material/inmana costs per character, slot and
current level, talent heartstone costs per character and slot, and construct /
reforge prices plus an approved affix table per gear slot before opening those
operations. Without corresponding policies both the UI and server refuse the
mutation. The heartstone table is ready for a trustworthy reward transaction;
no recruitment, public grant endpoint or implicit transfer is enabled here.
This release stores magic gear and equipped state; it does not calculate magic
gear effects in combat or create skill scaling curves.

All changes are server-authorized against active session and ownership; a
request UUID plus expected revision prevents double settlement and stale
changes. Charges use the existing wallet and backpack. Skill resource debit,
talent activation and magic gear charges roll back together with their writes
on failure. Construction starts unequipped; reforging preserves locked
affixes and equipment status. Test policies are temporary, isolated and not
bundled into the APK or production migration.

Run the SQL and three-size Android WebView behavior checks before accepting a
same-signature APK. These are not a substitute for a real device acceptance.
