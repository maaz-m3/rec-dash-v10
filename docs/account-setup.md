# TalentLens accounts on Cloudflare Pages

The account menu reads the signed-in username from the verified session. Existing ATS_USERS credentials and ATS_SESSION_KEY work without a database. Until the database is bound, password changes are disabled and users see an administrator reset message.

## Enable password changes

1. In Cloudflare, open Storage & Databases → D1 SQL Database and create a database such as talentlens-accounts-preview.
2. In Workers & Pages, open the TalentLens Pages project. Under Settings → Bindings select Preview and add a D1 database binding. Use the exact variable name `ATS_ACCOUNTS` and select the new database.
3. Save and redeploy the feature branch. The middleware creates its table on first login. No manual SQL is required. Restrict preview access and avoid sharing preview data with untrusted branches.
4. Use a test account. Open the username → Change password, enter the current password and a new passphrase of 15–128 characters. Save and sign back in. Confirm that the prior password and old sessions no longer work.
5. Before production, use a separate production database and separate invite and signing secrets. Rate limit POST /login and POST /api/account/password. Verify the Workers CPU budget on the deployed plan under login and password-change load.

## Account recovery and storage

Keep the D1 binding in place. Removing it or switching to an empty database restores the original ATS_USERS invitation credentials. If a binding is lost, restrict access until it is restored and rotate the signing secret. Password records are salted verifiers. Password changes invalidate cookies by changing the credential used to verify the session. Already loaded pages and browser-local data are not remotely erased.

To reset an account, replace that user's ATS_USERS entry with a freshly generated invite verifier, preserve the rest of the list, and redeploy. To revoke an account remove its entry and redeploy. Use fresh credentials when re-adding users. Keep a secure copy of the invite list. The database contains account changes only. Recruiter notes remain local to the browser.

Run `node --test tests/account.test.mjs tests/features.test.mjs` using Node 24. The account tests use SQLite in memory with a D1-compatible adapter.
