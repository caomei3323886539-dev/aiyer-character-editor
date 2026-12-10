# Alpha 2.1 real-account acceptance
This is the remaining end-to-end gate after CI and APK build. Use two dedicated email identities with verified email; do not share passwords or access tokens in chat or commit them. 
1. Open the dedicated Supabase Auth Users page and create dedicated test users using the dashboard (or sign up in the candidate after email delivery is configured). Do not turn off email confirmation globally or reuse radio users.
2. Install signed candidate APK, open topbar identity, log in with A, set nickname A. Note UID, exit, log in again, assert same UID.
3. Logout, log in with B, set nickname B. Verify distinct UID and account label. Both collections should be empty before official character publishing. Actual differential ownership is deferred until a vetted official character and trusted grant service exist.
4. Disconnect network, confirm guest/private archive still works. Logout offline must report remote revocation uncertain; do not claim server logout succeeded.
5. Verify real email signup and delivery separately. The default hosted SMTP may restrict delivery to organization members; review Auth URL configuration and email provider settings before opening registration. No paid SMTP or billing changes made.
6. Delete only explicitly identified disposable test users after acceptance if authorized; do not delete actual player accounts. No production card pool or placeholder grants in this phase.
