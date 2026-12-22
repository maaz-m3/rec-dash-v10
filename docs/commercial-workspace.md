# Recruiter workspace

Open **Recruiter workspace** beside the screening save status after sign-in.

- **Engagements** saves named snapshots in this browser profile. Reopening replaces the current screening and its latest cloud copy after confirmation. Save the current engagement first. Original uploads and financial inputs are excluded. Delete copies separately from the active screening. Browser storage is limited and accessible to other users of the same profile. Use a dedicated profile per recruiter.
- **Compare** shows up to three candidates side by side. Use the dropdowns to change candidates. A dash indicates missing information or an unranked candidate.
- **Panel scores** records interviewer names, three 1–5 ratings and evidence. A spread of two or more points flags a discussion. Entering the same name prompts before replacement. Recruiters transcribe scores. Interviewers have no independent login or blind submission here.
- **Activity** lists up to 250 recent review changes, including manual order, eligibility, overrides, decisions and panel updates. This editable snapshot is unsuitable for regulatory audit retention. Panel records and activity follow the latest screening through [Supabase recovery](supabase-setup.md).

## Client deployments

Use a dedicated Pages project and hostname, separate ATS_USERS, ATS_SESSION_KEY, password database and Supabase project per client. Configure the following optional Pages variables before the first screening and redeploy.

| Variable | Example | Effect |
| --- | --- | --- |
| ATS_CLIENT_ID | east_board | Stable namespace for recruiter snapshots, browser records and sessions. Use 1–40 ASCII letters, digits, underscores or hyphens. |
| ATS_BRAND | East Board | Sign-in wordmark, favicon initial, dashboard sidebar, browser title and footer. Use up to 32 letters, digits, spaces, dots, underscores or hyphens. |

Leaving both empty preserves existing accounts and PwC branding. Setting or changing the client ID signs users out and starts a separate namespace. Existing records remain under their former keys. Never reuse an ID or a recruiter name for another person. The workspace has no cross-client switcher. Brand settings do not rebrand report templates or change the colour palette.

Test with fictional data on the preview deployment. Verify another account cannot see saved records and that changing the client ID invalidates a previous session. Keep secret keys server-side.
