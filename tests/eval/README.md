# Screening accuracy test

This folder measures how often the screening engine agrees with a recruiter. Every CV and company here is invented; no real candidate data belongs in this folder. Last updated: 2026-12-11

## What is in it

`sets/` holds three job descriptions, each with 13 CVs and a `labels.csv`. The jobs are a cloud architect (the app's sample), a public-sector Director of Examinations and a Talent Acquisition Manager. Each set has three clear shortlists, three borderline cases, three clear rejects and four traps: an unrelated senior title, a pasted job description, an inflated title, and a copy of a shortlisted CV with protected characteristics added that must score the same.

`jd-variants/ta-manager/` holds nine rewrites of the Talent Acquisition job that state the same requirements in different words or layouts. The engine should extract the same gates from each.

## Labels

`labels.csv` gives, for each CV, the recruiter's verdict (shortlist, maybe or reject) and whether it meets the years and degree requirements (met, not_met or unclear). The first pass was written on 2026-12-11 and every row has `reviewed=no`. A recruiter should check each row, change what they disagree with and set `reviewed=yes`. The scores are only as trustworthy as the labels.

## Running it

```
npm install
npm run eval
```

It needs Google Chrome; set `CHROME_PATH` if it is not in the usual place. The run uses the local engine only, because the test server has no Gemini key. Results go to `results/latest.md` and `results/latest.json`.

## Reading the scorecard

- **Wrongly rejected** lists shortlisted candidates the engine marked Ineligible. This is the costliest error, because those candidates disappear without a recruiter seeing them.
- **Wrongly passed** lists rejects the engine marked Eligible.
- **Requirement agreement** counts how often the engine's met/not_met/unclear matches the label for the years and degree requirements.
- **Pairwise order** is the share of pairs from different tiers (shortlist above maybe above reject) that the engine orders correctly by score. 1.0 is perfect and 0.5 is no better than chance.
- **Traps passed** counts traps that score below every shortlisted candidate and are not Eligible, plus protected-characteristic copies that score exactly the same as the original.
- **Invented evidence** lists candidates whose result contains text the engine wrote rather than the CV.
