# docs/ — project memory

This folder keeps what the code can't show: what each feature is for, why decisions were made, how to run operations and what reviews found. People and AI agents both read it before working and update it after. Last updated: 2026-12-10

## Where things go

| Folder | One file per | Name |
|---|---|---|
| `features/` | feature (slugs below) | `<slug>.md` |
| `decisions/` | decision someone could reasonably undo without knowing why | `NNNN-short-title.md` (next free number) |
| `runbooks/` | operational task (deploy, rotate a secret, …) | `<verb>-<thing>.md`, e.g. `deploy-cloudflare.md` |
| `reviews/` | audit, review or incident write-up | `YYYY-MM-DD-<topic>.md` |

`plan.md` is the project plan: what has shipped, what is next and what is waiting on someone. Update it in the same commit as any change that finishes, starts or blocks work.

Create a folder the first time a file of its kind is written. Don't invent new folders; ask first.

## Feature slugs

Use exactly these file names.

| Slug | What | Main code |
|---|---|---|
| `intake` | JD and CV upload, file reading, OCR | `js/01-core.js` |
| `cv-parsing` | Names, work history, education, contact and age from CV text | `js/01-core.js` (parsing helpers), `js/07-extras.js`, `js/08-age-history-v2.js`, `js/11-cv-parser-v2.js` |
| `screening` | Scoring the five dimensions, the AI call, the local engines and ranking | `js/02-screening-engine.js`, `js/03-ai-analysis.js`, `js/12-screening-v3.js`, `js/13-semantic-matcher-v4.js`, `functions/api/analyze.js` |
| `eligibility` | JD requirement parsing, hard gates, recruiter overrides | `js/07-extras.js` (eligibility), `js/10-eligibility-v2.js` |
| `cost-benefit` | PKR hiring economics per candidate and comparison | `js/04-cost-benefit.js` |
| `reports` | Overview, ranking, assessment pages, benchmarking, weights, exports | `js/05-reports.js`, `js/06-presentation.js`, `js/09-profile-v2.js` |

New feature → add a row here in the same commit that adds the code.

## Feature doc template

```markdown
# <Feature name>
<One line: what this feature is for.> Last updated: YYYY-MM-DD

## Business rules
- Rules confirmed with the hiring team, each with who confirmed it and when (role, not name).

## Data it touches
- Which candidate fields it reads and writes, and which `localStorage` keys.

## Key files
- `function or file`: one line on its role.

## Gotchas
- Things that look wrong but are deliberate, and things that broke before.
```

## Rules

- Read the matching feature doc before changing that feature, and update it in the same commit when behaviour or rules change.
- Edit the existing file; don't create `screening-2.md` or `notes.md`. Fixed items get marked ✅ with the commit, never deleted.
- Every file starts with a one-line purpose and `Last updated: YYYY-MM-DD`.
- Never write secrets, API keys or real candidates' names, CV content or salaries. Use fake examples.
- Keep it short. Code-level "why" belongs in a code comment, not here.

## Index

- Plan: [project plan](plan.md)
- Reviews: [2026-12-10 screening engine review](reviews/2026-12-10-screening-engine-review.md) (11 findings, fix order)
