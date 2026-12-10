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

Use exactly these file names. The code locations are sections of `index.html` unless a path says otherwise.

| Slug | What | Main code |
|---|---|---|
| `intake` | JD and CV upload, file reading, OCR | Core section: `handleJDUpload`, `parseDocumentFile`, `handleCVFiles` |
| `cv-parsing` | Names, work history, education, contact and age from CV text | Core parsing helpers, Extras, Age and history v2, CV parser v2 |
| `screening` | Scoring the five dimensions, the AI call, the local engines and ranking | Screening engine v1, AI call, Screening engine v3, Semantic matcher v4, `functions/api/analyze.js` |
| `eligibility` | JD requirement parsing, hard gates, recruiter overrides | Extras (eligibility), Eligibility engine v2 |
| `cost-benefit` | PKR hiring economics per candidate and comparison | Cost-benefit section: `FinEngine` |
| `reports` | Overview, ranking, assessment pages, benchmarking, weights, exports | Reports section, Presentation layer, Candidate profile v2 |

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
