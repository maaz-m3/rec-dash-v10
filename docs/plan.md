# Project plan
What has been built, what is next and what is waiting on someone. Last updated: 2026-12-14

## Where things stand

TalentLens runs as a static page with 14 script files plus one Cloudflare Pages Function. A full screening run works end to end: upload, Gemini scoring with a local fallback, eligibility, ranking, cost-benefit and exports. The repo is `maaz-m3/rec-dash-v10`, and `main` is owned by its maintainer. Work in progress happens on the `manahil/dev` branch. It is on GitHub and is pushed by the collaborator account `shaikhmanahil7-cpu`.

## Next

| Item | Owner | Status |
|---|---|---|
| Deploy `manahil/dev` to a separate Cloudflare Pages project | Manahil | Waiting on a Cloudflare login and a Gemini API key |
| Restructure the code (below) | Manahil | Step 1 done 2026-12-10; steps 2–4 not started |
| Fix the screening engine findings ([review](reviews/2026-12-10-screening-engine-review.md)) | Manahil | Suggested changes written 2026-12-10; none applied; product scope question open for Maaz |
| JD rubric: show the gates, the five areas and how each is measured for every JD, plus a per-candidate score sheet | Manahil | Built 2026-12-11 (`js/14-rubric.js`); display only, eval scores unchanged |
| Improvement plan: seven ranked changes ([review](reviews/2026-12-14-improvement-plan.md)) | Manahil | Built 2026-12-14 apart from the Cloudflare sign-in and rate-limit rule (change 3, needs Maaz) and Gemini batching (change 7, needs timings). Gemini switched off the same day. Test set: TA shortlists eligible 0/4 → 4/4, Director 1/4 → 4/4, no wrong passes or rejections in any set |

## Proposed restructure

The JavaScript was about 3,000 lines inline in `index.html`, in 13 sections. Six functions are defined once and then replaced by a later section, so the script order decides which version runs. The plan is to move the code into files without changing behaviour, in this order:

1. ✅ Move the JavaScript out of `index.html` into `js/` files, one per section, loaded in the same order. Checked by running the built-in sample inputs headless before and after: the full screening result and the text of all 31 screens were identical, with no errors. The check used the local engine only, so the Gemini path was moved but not exercised.
2. Fold each replacement into the function it replaces, so every function has one definition.
3. Separate the pure logic (parsing, scoring, eligibility, `FinEngine`) from the page rendering, so the logic can be tested without a browser.
4. Add tests for the pure logic, using the sample CVs as fixtures.

Each step is one commit, and nothing reaches `main` without a pull request.
