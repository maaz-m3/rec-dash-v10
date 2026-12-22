# Save TalentLens screenings

Use synthetic candidates until your organization approves storage of applicant information. Use a separate Supabase project for each client and environment. Limit preview secrets to trusted deployments. Anyone who can deploy code with the secret can access the database.

1. In your Supabase project, open SQL Editor and run [the migration](../supabase/migrations/202612160001_screenings.sql). It enables row-level security and restricts access to the server.
2. In Cloudflare Workers & Pages, select your Pages project → Settings → Variables and Secrets. Choose the environment for the feature branch (normally Preview).
3. Set `SUPABASE_URL` to the project URL, e.g. `https://your-project-ref.supabase.co`. Add `SUPABASE_SECRET_KEY` as an encrypted secret using the project's secret key from Settings → API Keys. Never put it in browser code, chat, or Git.
4. Redeploy the branch with Pages Functions and the existing TalentLens login configured. Use sample inputs and wait for “Latest screening saved to Supabase”. Open another tab from a fresh sign-in with the same username to verify restoration. A different username should see its own workspace.
5. Use Delete saved screening to clear the latest snapshot and its review decisions on this browser.

## Limits and privacy

Each username has one slot. A successful save replaces the previous screening, including when several tabs are open. Avoid concurrent edits. Never recycle usernames without first removing their saved data. The snapshot contains the job description, candidate details, extracted evidence, rankings and review notes. The upload queue and page images are excluded. Re-upload documents to rerun analysis. The API limit is 8 MiB.

Without credentials or after a failed save, recovery uses session storage within browser limits. A pending tab copy can sync when Supabase becomes available. Wait for confirmation before signing out. Financial inputs and separate local review records remain browser-local and scoped by username. Older unscoped browser data is not automatically imported. Local storage is accessible to anyone with access to that browser profile. Use dedicated profiles and clear site data on shared devices. Deletion does not clear other browsers, exports or database backups. Define retention and access policies before production.
