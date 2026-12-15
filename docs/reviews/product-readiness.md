# TalentLens product readiness review

## What the local test found

The feature branch was compared with the prior engine using the 39 existing text fixtures across three jobs. Run `node tests/eval/screening-regression.mjs` from the root with Node 24. This in-memory run calls the job-copy filter, local analysis, normalization, enrichment and automated eligibility. It bypasses upload, OCR, the browser UI, recruiter overrides and the optional Gemini route.

| Measure | Before | After |
| --- | ---: | ---: |
| Agreement with degree and years labels | 60/78 | 61/78 |
| Cloud architect pairs ordered as labelled | 44/54 | 47/54 |
| Exams director pairs | 53/54 | 53/54 |
| Talent acquisition manager pairs | 52/56 | 52/56 |
| Shortlisted fixtures marked eligible | 12/12 | 12/12 |

Each pair uses two different label tiers in the same job. This checks final rank, including mandatory checks. The existing browser evaluation checks numeric scores and gives half credit for a tie, so its pairwise results are a different metric. All labels are provisional. The fixtures informed the repairs and are unsuitable as an independent validation set. Scores can change with the calendar because ongoing employment uses today's date.

Cloud fixture a06 is the clearest change. “Since March 2016 he has been Lead Cloud Architect at Devsinc” now contributes a dated role. The experience check passes, the degree still needs verification and the candidate goes to pending review. The estimate for concurrent work uses the strongest applicable relevance and recency weight in each month. It never adds two weights for one month.

## Product recommendation

Start with a recruiter-reviewed screening workspace that exports evidence to an existing ATS. A complete ATS also needs job approvals, application tracking, interviews, communications, offers and retention workflows. The current application does not provide a shared system of record.

### Before handling a client's applicant data

1. **Separate clients and accounts.** Pages middleware restricts entry but browser storage in `js/01-core.js` persists after logout. The UI role switch cannot enforce permissions. Use managed identity, server-enforced organization membership and role checks on each object. Store applications, job revisions and reviews by organization and user. Test that switching users on the same computer never reveals a prior user's notes or decisions. For initial pilots use isolated environments and synthetic data.
2. **Control data flows.** Inventory every place CV text, images, exports and logs can go. Bundle and pin third-party browser dependencies. Keep external processing disabled until each client's contracts, notice, retention, deletion and data residency requirements are agreed. Add retention jobs, deletion receipts and access logs. Check recovery from backup. Avoid applicant data in analytics, URLs and application logs.
3. **Separate decisions from scores.** The legacy fit bands still use “Eligible” and “Ineligible” around a 50% threshold, while the actual eligibility workflow uses mandatory evidence and overrides. Rename fit bands across the UI and exports before rollout. Show the recruiter's final decision separately from automated rank. Record who changed each requirement or decision, when and why. Route missing information to review. Remove estimated age from the commercial default and keep protected characteristics out of scoring. Obtain jurisdiction-specific employment and privacy advice.
4. **Make branding client-specific.** Confirm permission to distribute the logo, fonts and brand elements commercially. Support per-client configuration with a neutral default.

### Improve the engine next

- **Capture evidence at extraction.** Store page, source span, original text, normalized value, parser version and confidence for every date, title and qualification. Provide a side-by-side correction view. Never silently infer an employer from the preceding role across a section boundary. Include tables, scans, two-column files, career gaps, interrupted degrees and overlapping appointments in the test set.
- **Calibrate each job.** Ask the recruiter to confirm essential gates, preferred skills, equivalent qualifications and scoring examples before seeing applicant names. Freeze that version for the batch. Current defaults in `js/12-screening-v3.js` reward seniority and tenure even when the job does not ask for them. Review the default eight domain years, five leadership years, seniority thresholds and short-tenure penalty against job requirements. Validate any change before changing weights.
- **Check domain relevance.** The public-sector lookup in `classifyRole` can grant credit from employer sector alone. Require evidence of the actual responsibility and its duration. A single migration pilot does not establish years of cloud architecture. Test employer swaps, duplicated bullets, negation and pasted JD language. Use semantic retrieval to find potential evidence, then require exact source spans and allow abstention.
- **Validate with independent data.** Two reviewers should label unseen applications independently, resolve differences and freeze a test set by job and format. Track field accuracy, missed qualified candidates, review rates, precision at the shortlist cutoff, ranking agreement and unsupported claims. Investigate group disparities with appropriate legal safeguards. Never advertise the match percentage as a probability of job success.

## Industry references

- [Greenhouse Real Talent](https://www.greenhouse.com/real-talent-candidate-matching) describes matching against recruiter-defined criteria and presenting results for human evaluation. Its public description does not establish the proprietary weights or model.
- [Greenhouse Harvest API](https://developers.greenhouse.io/harvest.html#scorecards) documents application-linked scorecards. A useful integration should preserve reviewer, criterion, rating and supporting evidence.
- [Affinda documentation](https://docs.affinda.com/handbook/straight-through-processing.md) describes extraction confidence and validation rules. Use confidence to route uncertain fields to a reviewer, keeping it separate from candidate fit.
- [PwC global site](https://www.pwc.com/gx/en.html) and its published styles informed the visual treatment. This review does not imply endorsement.
