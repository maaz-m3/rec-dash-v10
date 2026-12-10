# Project plan
What has been built, what is next and what is waiting on someone. Last updated: 2026-12-10

## Where things stand

TalentLens runs as one `index.html` plus one Cloudflare Pages Function. A full screening run works end to end: upload, Gemini scoring with a local fallback, eligibility, ranking, cost-benefit and exports. The repo is `maaz-m3/rec-dash-v10`, and `main` is owned by its maintainer. Work in progress happens on the `manahil/dev` branch, which is not pushed yet.

## Next

| Item | Owner | Status |
|---|---|---|
| Deploy `manahil/dev` to a separate Cloudflare Pages project | Manahil | Waiting on a Cloudflare login and a Gemini API key |
| Restructure the code (below) | Manahil | Proposed, not started |

## Proposed restructure

`index.html` holds about 3,000 lines of JavaScript in 13 sections. Six functions are defined once and then replaced by a later section, so the script order decides which version runs. The proposal is to move the code into files without changing behaviour, in this order:

1. Move the JavaScript out of `index.html` into `js/` files, one per section, loaded in the same order. Behaviour stays identical, and this is checked by running the built-in sample inputs before and after and comparing the ranking and scores.
2. Fold each replacement into the function it replaces, so every function has one definition.
3. Separate the pure logic (parsing, scoring, eligibility, `FinEngine`) from the page rendering, so the logic can be tested without a browser.
4. Add tests for the pure logic, using the sample CVs as fixtures.

Each step is one commit, and nothing reaches `main` without a pull request.
