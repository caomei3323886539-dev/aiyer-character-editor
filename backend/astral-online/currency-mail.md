# Currency attachments (Inmana)

The game mailbox reads account-specific rows through `astral_currency_mail`. No balance changes when mail is inserted, opened, or read. A claim atomically writes a normal wallet award and records that the attachment was claimed; retries are safe. The authenticated RPC cannot send mail or set amounts. The existing stamina and daily-commission routes are unchanged.

1. Deploy `currency-mail.sql` after the existing account, wallet and inventory entitlement gate migrations. Verify least-privilege grants and test with separate recipient/non-recipient sessions.
2. From the private operator database plane, insert a `currency_mail` row with the verified account's database user ID, a stable UUID for the award, the text and the approved Inmana amount. Use the same UUID on retries; compare the existing data if there is a conflict. Do not put account IDs or ad hoc grants into a public commit.
3. With a compatible Android build, open **邮箱 → 领取附件** (or **全部领取**). Verify the recipient's wallet and the single mail event. The older app will not show this mail.

Client regression: `NODE_PATH=/path/to/node_modules node tests/currency-mail-ui.cjs` (jsdom 26).
