# TalentLens

TalentLens is a recruitment screening dashboard. A recruiter uploads one job description and a batch of CVs, and the app scores and ranks every candidate against the job. It explains each ranking with evidence quoted from the CV and models the hiring cost of each candidate in PKR. It supports a recruiter's judgement and does not make hiring decisions: every automated eligibility result can be overridden, and the override is what the reports show.

## How it is built

The app runs entirely in the browser behind Cloudflare Pages authentication. `index.html` holds the page markup and styles. The JavaScript, about 2,600 lines, is in 13 plain script files under `js/`, which `index.html` loads in numbered order. `functions/api/analyze.js` is a Cloudflare Pages Function that forwards the screening request to Google Gemini, so the API key never reaches the browser.

There is no build step or database. Libraries load from CDNs: Tailwind, Chart.js, pdf.js, Mammoth (Word files) and Lucide icons on page load, and Tesseract (OCR), jsPDF and SheetJS only when a feature first needs them. Recruiter inputs such as reviews, overrides, weights and salary figures are saved in the browser's `localStorage` under the `talentlens:` prefix. They therefore stay on one machine and one browser, and clearing site data deletes them. The `Store` object in `js/01-core.js` is the single place to swap that for a server-side store.

## What a screening run does

1. **Reading the inputs.** The job description is pasted or imported from PDF, Word or text. CVs can be PDF, Word, text or images. PDFs are read with a layout-aware parser that handles two-column CVs, and scanned pages and images are read with OCR in the browser. Duplicate files are ignored.
2. **Scoring.** Gemini is switched off as of 14 December 2026: `AI_ENABLED` in `js/01-core.js` is `false`, so the app never calls `/api/analyze` and every screening uses the local engine. Set it to `true` to turn Gemini back on. When it is on, the app sends the job description, the CV text and any page images to `/api/analyze`, which asks Gemini to score each candidate on five fixed dimensions. These are Domain & Technical Fit, Role Responsibility Alignment, Leadership & Ownership, Delivery & Execution Depth, and Qualification Calibration. Each score must come with evidence from the CV. The response is checked against a JSON schema and a quality check. If the key is missing, the call fails or the check fails, the app falls back to a local engine that scores from the CV text alone and says so on screen.
3. **Local re-scoring.** A local screening engine then scores every candidate again, whichever engine ran first. It uses seniority of roles, years in the relevant domain, coverage of the job's responsibilities and quantified achievements. When Gemini ran, the final score is 65% local engine and 35% Gemini. When it did not, the local score stands alone.
4. **Eligibility.** The job description is parsed into requirements for degree, years of experience and skills. Degree and years requirements are hard gates. A candidate who fails one is Ineligible, an unclear result is Pending Review, and a candidate who meets all of them is Eligible. Skills are shown as soft checks and do not gate. A recruiter's decision always replaces the automated one.
5. **Ranking.** Candidates are ranked by fit score. Each rank carries a comparison with the next candidate in plain numbers, such as years of domain experience or the number of responsibilities covered.

Candidate profiles show the CV's self-reported age separately from a presumed age of 22 + (2026 − earliest completed bachelor’s year). Missing or ongoing degrees yield no estimate. The reference year stays fixed. Graduation ages vary, so this is unreliable for individuals. Keep age out of hiring decisions, scoring, ranking and eligibility.

## Screens

| Screen | What it shows |
|---|---|
| Engagement Intake | Job description, CV upload queue, the AI status chip and the run button |
| High-Level Summary | Every candidate ranked, with current role, fit, past employers, total experience and eligibility; CSV export |
| Candidate Assessment | One candidate at a time: overview, job-description matching, competency radar, eligibility evidence and the recruiter's review and overrides |
| Cost-Benefit Analysis | Salary variance, agency fee, first-year cost, revenue, net benefit and ROI for one candidate, in PKR |
| Reports & Analytics | KPIs and charts for the whole pool, the ranking with rationale, competency benchmarking of up to 8 candidates, financial comparison, scoring weights and methodology; PDF, Excel and printable report exports |

The cost-benefit formulas are in `FinEngine.compute`. Total first-year cost is candidate salary plus agency fee plus other costs. Revenue is candidate salary times a multiplier the recruiter enters, and ROI is net benefit divided by total cost.

## Where the code is

Each file in `js/` is one section of the app and starts with a `TALENTLENS:` banner comment. They are classic scripts, not modules, so everything they declare is global and the inline `onclick` handlers in `index.html` can call it. Later files were added as layers on top of earlier ones. Several of them replace an earlier function by reassigning its name (`enrichResult`, `autoEligibility`, `assessEligibility`, `extractWorkHistory`, `extractEducationRecords`, `termTest`), so the load order matters and the last definition is the one that runs.

| File | Section | Main functions |
|---|---|---|
| `01-core.js` | Config, state, storage, navigation, file reading | `state`, `Store`, `switchTab`, `parseDocumentFile`, `handleCVFiles` |
| `02-screening-engine.js` | Screening engine v1: scoring dimensions, normalisation, ranking | `buildJDContext`, `scoreDimsLocal`, `localAnalyze`, `normalizeResult`, `buildRankings` |
| `03-ai-analysis.js` | AI call and analysis run | `checkAIStatus`, `callAnalyzeAPI`, `buildPrompt`, `validateAIResponse`, `runRecruitmentAnalysis` |
| `04-cost-benefit.js` | Cost-benefit engine and comparison | `FinEngine`, `renderCBA`, `renderFinCompare` |
| `05-reports.js` | Reports, assessment, benchmarking, weights, exports, sample inputs | `renderReports`, `renderAssessment`, `updateBenchmark`, `renderWeights`, `export*`, `loadSampleInputs` |
| `06-presentation.js` | Summary table, overview, ranking cards | `renderHighLevelSummary`, `renderOverview`, `renderRankingList` |
| `07-extras.js` | Employment, education, contact, age, eligibility | `analyzeEmployment`, `extractContact`, `autoEligibility`, `setManualElig` |
| `08-age-history-v2.js` | Age and history v2 | `extractEducationRecords`, `extractEmploymentRecords`, `extractAge`, `enrichResult` |
| `09-profile-v2.js` | Candidate profile tables | `empTableHtml`, `eduTableHtml`, `assessOverview` |
| `10-eligibility-v2.js` | Eligibility engine v2 | `ORG_REGISTRY`, `parseJDCriteria`, `evalDegree`, `evalYears`, `applyEligibilityEngine` |
| `11-cv-parser-v2.js` | CV parser v2 | replaces `extractWorkHistory` and `extractEducationRecords` |
| `12-screening-v3.js` | Screening engine v3 | `screenCandidate`, `pairText` |
| `13-semantic-matcher-v4.js` | Local semantic matcher v4 | `CONCEPTS`, `buildIdf`, `semanticCoverage`; replaces `termTest` |
| `14-rubric.js` | JD rubric and score sheet (display only) | `rbBuild`, `rbHtml`, `rbScoreSheet`; the live Rubric panel on intake and the Reports › Scoring Rubric tab |

A new file goes at the end of the list in `index.html` unless it has to run before an existing one.

## The API function

`functions/api/analyze.js` answers on `/api/analyze`. A `GET` returns a health check reporting whether the key is configured and which model is in use, and the intake screen uses it for the AI status chip. A `POST` takes a Gemini `generateContent` body, rejects anything over 18 MB, and forwards it to Gemini with the key in a header. It refuses any request that is not a TalentLens screening (another prompt, extra fields such as tools, non-image files, or a call from another site), fixes the model settings itself, and returns how long Gemini took in an `X-Gemini-Ms` header. Errors come back as JSON with a `code` field, for example `MISSING_GEMINI_API_KEY` or `GEMINI_UPSTREAM_ERROR`.

It reads two settings from the Cloudflare project:

| Name | Kind | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | Secret, required | Google AI Studio key used for every screening call |
| `GEMINI_MODEL` | Variable, optional | Model name; defaults to `gemini-3.8-flash` |

## Running and deploying

Use Cloudflare Pages with Functions enabled. Static hosting bypasses authentication. The public source remains public. Configure these encrypted secrets separately for preview and production before deployment.

1. Run `node scripts/create-user.mjs recruiter1` privately for each approved username. Save the generated password in a password manager and share it securely with that user. Merge the printed JSON entries into one object for `ATS_USERS`. Use only generated passwords because the SHA-256 verifier relies on their high entropy.
2. Set `ATS_SESSION_KEY` to the output of `openssl rand -hex 32`. Never commit credentials. For local testing use ignored .dev.vars with single-quoted values and run `npx wrangler pages dev .` on localhost. GEMINI_API_KEY is optional.
3. Deploy with Pages Functions, leaving all paths under middleware. Rate-limit POST /login in Cloudflare. Verify a signed-out request for /api/analyze returns 401 and / redirects to /login. Run `node tests/features.test.mjs` for the local checks.

Sessions last eight hours. Sign out clears the browser cookie. Remove a user or replace their verifier and redeploy to revoke their sessions. Rotate the signing key to revoke all sessions. Browser storage persists across logout and is shared on the same browser profile. Use separate browser profiles for separate recruiters. Previously downloaded files remain accessible.

## Data handling

CVs contain personal data. The text and any page images are sent to Google's Gemini API on every AI run, and nothing is stored server-side by this app. Don't commit real CVs, job descriptions from live searches or exported reports to this repo; use the built-in sample inputs (the "Load Sample Inputs" button) for testing.

## Known gaps

- The focused tests and evaluation fixtures do not cover every layout. The scoring and eligibility logic is pure JavaScript and could be tested, but it is not separated from the page code yet.
- Recruiter reviews and overrides live in one browser's `localStorage`, so two recruiters screening the same role cannot see each other's decisions.
- The layered sections reassign earlier functions, so reading one function does not tell you which version runs. See `docs/plan.md` for the proposed restructure.
- The page expects a `pwc-logo.png` next to `index.html`. It is not in the repo, and the logo chip hides itself when the file is missing.
