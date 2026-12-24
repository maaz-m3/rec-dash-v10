# TalentLens hiring preview

The Pages project must run Functions from this branch. Keep the repository root as the Pages output directory. The two SQL migrations in `supabase/migrations/20261222000*.sql` have already run on the connected Supabase project. Run them in order only for a fresh project.

## Preview configuration

In Cloudflare Pages → Settings → Variables and Secrets → Preview, keep the existing sign-in credentials and configure the following values. Restrict secrets to trusted deployments and keep production records separate.

- `SUPABASE_URL` and encrypted `SUPABASE_SECRET_KEY` are the same server credentials as [screening recovery](supabase-setup.md). The ChatGPT connector does not provide these to Cloudflare.
- `ATS_CLIENT_ID` chooses the database workspace. Set a stable unique identifier per deployment. Omitting it uses the default workspace. Separate organizations should have dedicated deployments, databases and secrets.
- `ATS_TEAM` maps existing usernames from `ATS_USERS` to roles. Use the following example, replacing all usernames. Changes invalidate active sessions. With a configured team, omitted usernames are denied. Without a team, a sole account is an administrator and multiple accounts default to recruiters without job creation rights. Configure explicitly before adding clients.

```json
{
  "maaz": {"role":"admin"},
  "lead": {"role":"manager","client":"East Board"},
  "sam": {"role":"recruiter","client":"East Board"},
  "panel1": {"role":"interviewer"},
  "east": {"role":"client","client":"East Board"},
  "observer": {"role":"viewer","client":"East Board"}
}
```

Admins manage the workspace. Managers manage their named client or all clients if unscoped. Recruiters require an exact job team assignment. Viewers have read access including documents and economics within their scope. Interviewers see assigned sessions and submit their own feedback. Client accounts see their organization's openings and only explicitly shared candidate summaries. Check client names carefully. Use distinct browser profiles, usernames and hostnames. Do not reuse accounts across clients.

- `ATS_PUBLIC_APPLY=true` enables unauthenticated application links for open jobs through their deadline. Default is off. Jobs expose their description to anyone with a link. Public intake also requires all four settings below. Configure a Cloudflare rate limit on public POST requests to /api/hiring before opening applications.

  - Set `TURNSTILE_SITE_KEY` and encrypted `TURNSTILE_SECRET_KEY` for a widget allowed on the deployed hostname.
  - Set `ATS_PRIVACY_URL` to your HTTPS privacy notice.
  - Bind `CV_SCANNER` to a trusted scanning Worker. The binding receives a POST to /scan with raw bytes and must return a successful JSON response with `{"clean":true}` only after malware inspection. Failures block storage. The scanner service is external to this repository. When bound, it also checks staff uploads.

  Check Settings → Deployment settings. Indicators show configuration presence. Submit a synthetic application to verify the actual services. Public applicants submit PDF or DOCX up to 5 MiB. Recruiters can open one CV or select multiple applications in Pipeline → Screen selected to parse and assess them. Review duplicate suggestions before verifying external profiles.
- Optional encrypted `RESEND_API_KEY` and verified sender `ATS_FROM` enable approved messages via Resend. Without these settings, approval opens the local mail app. Check recipients, times and terms. A logged approval is not proof of delivery. No calendar provider is required. Use a common local time zone for interviews.

Redeploy Preview. Sign in as admin and create an opening with a client, recruiter usernames and a complete JD. Use **Screen** to link the vacancy before uploading. Linked uploads register applicants and original documents. Standalone screening remains available. Run screening to save scores, then open Pipeline. Try a synthetic application, reload, verify roles in separate sessions and test the application deadline. The application owner must configure hosting and email secrets privately.

## Operating limits

This release targets small team pilots. Workspace metadata is a single revisioned JSON document. Concurrent changes require refresh and retry. CVs are stored separately in restricted database records. The dashboard fetches authorized metadata on refresh. For larger deployments normalize records, paginate reads and add a durable delivery queue. Stage transitions are manual. Metrics use recorded events and current statuses. Missing milestones can reflect skipped stages. Settings lists applications due for administrator review. An extension requires a recorded reason and restarts the job’s review period. Erasure requires explicit confirmation. Erasing an application removes its documents and scoped activity, leaving separate screening snapshots, browser archives, exports and backups to be handled separately. No automatic purge is enabled. The activity list is not an immutable compliance ledger.
