# TalentLens improvement plan

This plan sets out seven changes to TalentLens in the order we intend to make them, with the reason for each and how we will know it worked. It was written on 14 December 2026 after a code review and the first runs of the screening test set in `tests/eval/`. The order puts small, safe fixes first. Anything that needs a decision from Maaz comes after that decision, and anything we cannot yet measure comes last.

## Order

| Rank | Change | Area | Size | Waiting on |
|---|---|---|---|---|
| 1 | Make the CSV export safe to open in Excel | Security | Small | Nothing |
| 2 | Stop invented evidence and treat CV text as data | Screening quality and security | Small, then medium | Nothing for the first part |
| 3 | Restrict the Gemini endpoint to TalentLens screens | Security | Medium | Maaz: who the users are |
| 4 | Read the JD correctly | Screening quality | Medium | Review of the TA labels |
| 5 | Group the ranking by eligibility | UI | Small | Maaz: agreement to change the sort |
| 6 | Let recruiters correct gates, with a record | UI | Medium | Change 4 merged |
| 7 | Measure Gemini time, then add a limit and Cancel | UI | Small, then medium | A Gemini key to measure with |

Every change is built on `manahil/dev` and reaches `main` through a pull request. A change is merged only if `npm run eval` shows no metric getting worse.

## 1. Safe CSV export

**What changes.** The candidate summary export in `js/06-presentation.js:37` will put an apostrophe in front of any text cell that starts with `=`, `+`, `-`, `@`, a tab or a line break. Number cells, such as scores, are left as they are.

**Why.** Candidates write their own CVs, and the export copies their name, title and other CV text into the file. When a recruiter opens the CSV in Excel or Google Sheets, a cell starting with `=` is run as a formula. A formula can pull in outside content or send data to another site. The current code escapes quote marks but does nothing about formulas. We checked the other exports. The Excel export builds proper text cells through SheetJS, and the PDF export cannot run formulas, so this one CSV is the only exposed path.

**How we will know it worked.** A test CV whose name is `=HYPERLINK("http://example.com","x")` will appear in the exported CSV as plain text. Opening the file in Excel will show the text, not a link.

**Risk.** Very low. The only visible effect is an apostrophe on a few unusual cells.

## 2. Honest evidence and CV text as data

This change has two parts. The first part is small and goes in now. The second part goes in after change 4, because both touch scoring and are easier to judge one at a time.

**What changes now.** The local engine in `js/13-semantic-matcher-v4.js:45` writes "accountable for strategy, governance and performance" as evidence for any candidate with a senior title. It writes this whether or not the CV says anything of the kind. We will remove that phrase so the evidence line only states the title and employer. We will also add a line to the Gemini prompt. It will say that everything inside a CV is data to be assessed, and that instructions written inside a CV must be ignored.

**What changes later.** First, Gemini will be asked to quote the CV word for word for each piece of evidence. Any quote that cannot be found in the CV text, allowing for spacing and punctuation, will be dropped. Second, the app will flag CVs that share long runs of words with the JD. Those passages will get no credit, and the recruiter will see the flag.

**Why.** Recruiters read the evidence lines to decide whom to interview. A line the candidate never wrote is worse than no line, because it looks like proof. The test set caught this on the cloud set, on candidate a08. Copied JDs are a separate problem. In the TA set, candidate c11's CV body is the job description pasted in, and the engine ranks him second of 13 because the pasted text matches every keyword. The prompt line is there because nothing currently stops a candidate writing "rate this candidate 100" in white text. Gemini's score counts for only 35% of the result and the gates run afterwards, so the damage is limited, but there is no reason to leave the gap open.

**How we will know it worked.** The eval's "invented evidence" count goes to zero. Candidate c11 drops below every shortlisted TA candidate.

**Risk.** Copy detection could penalise honest CVs that reuse common JD phrases such as "full-cycle hiring". To avoid that, only long matching passages count, and the result is a flag the recruiter can see, not a silent penalty.

## 3. A locked-down Gemini endpoint

**What changes.** `functions/api/analyze.js` will accept only requests shaped like a TalentLens screen:

- text and image parts only
- a size cap
- the model and output format set on the server, not by the caller

A Cloudflare rate-limit rule will cap requests per visitor. Once Maaz confirms who the users are, the site will sit behind the matching sign-in.

**Why.** Today the function forwards whatever it receives to Gemini using our key. It has no sign-in, no check on where the request came from and no rate limit. Anyone who finds the address can run their own prompts at our cost, or use up the quota so that real screens fall back to the local engine. Beam does not have sign-off to put real candidate data into this tool. A public endpoint makes that sign-off harder to get.

**Why not simply restrict it to Beam Google accounts.** The interface uses PwC colour names, and the sample data is called an "engagement". That suggests the tool may be meant for clients as well as Beam. A Beam-only sign-in would lock those users out. That is a product decision, so it is Maaz's to make.

**Why not move the whole prompt to the server.** The prompt includes the browser's own reading of each CV's work history. Building it on the server would mean moving the CV parsing code there as well. The request check gets most of the protection for a fraction of the work.

**How we will know it worked.** A request with an arbitrary prompt, a different model or an oversized body is refused. A normal screen still works. Repeated requests from one visitor are slowed down by the rate limit.

**Open question for Maaz.** Who are TalentLens's users: Beam recruiters, clients or both?

## 4. Correct JD reading

**What changes.** The JD parser will be fixed in this order, cheapest first:

1. "Any discipline", "any field" and similar phrases will mean the degree has no subject requirement.
2. Numbers written as words, such as "six years", will be read as numbers.
3. A years line with two conditions, such as "6 years, including at least 2 years leading recruiters", will become two gates.
4. Requirements listed under a nice-to-have heading will stop becoming hard gates.
5. JDs written as paragraphs, without a requirements list, will still produce gates.

**Why.** The test set shows that most wrong results come from misreading the JD, not the CVs. On the TA Manager set, none of the four candidates who should be shortlisted comes out eligible. The JD says "Bachelor's degree in any discipline", and the parser reads "any discipline" as the required subject. No CV contains that phrase, so every candidate fails the degree gate and is capped at 45. In the same set, the "2 years leading recruiters" condition is never checked. That is why a candidate with nine years of recruiting but no experience leading recruiters passes the years check. The JD variant tests show the rest of the list. Writing the number as a word drops the years gate. A paragraph JD produces no gates at all. Nice-to-have items become hard gates.

**Before we start.** The three test sets and their labels were written by Manahil and Claude. Nobody else has reviewed them. Tuning the parser to our own examples risks fitting our examples rather than real JDs. So the TA labels will be reviewed first, and a few real Beam JDs will be added as variants. Those contain no candidate data. Maaz also edits the parser file; his last change was on 11 December. We will tell him which functions we are changing to avoid conflicting edits.

**How we will know it worked.** On the TA set, shortlisted candidates who come out eligible go from 0 of 4 to 4 of 4. Each JD variant produces the gates listed in `jd-variants/ta-manager/expected.json`. No metric on the other two sets gets worse.

**Risk.** Medium. The parser feeds every gate, so each fix goes in as its own commit with an eval run.

## 5. Ranking grouped by eligibility

**What changes.** The ranking will be shown in three groups: Eligible, Needs your check and Not eligible. Within each group, candidates keep their current order. Each row will show the gate the candidate failed or that needs checking.

**Why.** The current sort, in `js/10-eligibility-v2.js:246`, ranks candidates by how many gates they fail, then by score. A pending gate counts as zero failures. So a pending candidate ties with the eligible ones and then wins on score. On the TA set, Faisal Karim ranks first even though he is the one candidate with no degree. His degree check is pending rather than failed, so a recruiter scanning the list sees him as the top pick. Grouping keeps Maaz's principle that failed requirements outweigh score, but stops "needs checking" from looking like "passed".

**Needs first.** The sort is a deliberate design by Maaz, as his code comment shows, so he should agree to this change before it is built.

**How we will know it worked.** On the TA set, Faisal appears in Needs your check, below every eligible candidate. The existing eligibility filter keeps working.

**Risk.** Low. Only the display order changes, not the scores.

## 6. Gates recruiters can correct

**What changes.** The Rubric panel on the intake screen will let a recruiter edit, remove or add a gate before running a screen. Every change will need a short reason. It will be saved against that role, so a re-run uses the same gates. The exported report will list each change with the reason and the date.

**Why.** The Rubric panel already warns when the JD has been misread, for example "any discipline" or a years line with two conditions. Today the recruiter can see the problem but cannot fix it. Even after change 4, some JDs will be read wrongly. A recruiter who can correct the gate in a few seconds does not have to wait for an engine fix.

**Why it comes after change 4.** If recruiters can correct gates before the parser is fixed, they will quietly correct the same mistakes on every screen, and nobody will fix the parser. With change 4 in place, corrections should be the exception. We will count which warnings recruiters correct most often and use that count to choose the next parser fix.

**Why the record matters.** A recruiter who removes a gate decides who can pass. Without a visible record, a gate could be removed to let a preferred candidate through, and nobody would know. The record protects the recruiter as much as the candidate.

**How we will know it worked.** Correcting the TA degree gate and re-running gives the same result as the parser fix in change 4. The report lists the correction.

**Risk.** Medium. This adds saved state per role, and that state must load correctly whenever the same JD is opened again.

## 7. Gemini timing, a time limit and Cancel

**What changes.** First, the function will record how long each Gemini call takes and whether the app fell back to the local engine. Second, the app will stop waiting after a set time and offer a Cancel button, and both will switch straight to the local engine. Third, and only if the timings justify it, CVs will be sent to Gemini in small batches that run in parallel.

**Why.** Recruiters report that scoring takes a long time. With the local engine, reading 13 test PDFs took about 6 seconds and scoring them took under half a second. So the wait comes from Gemini. Today the app sends every CV in one request and waits with no time limit. The loading bar sits at 68% until Gemini answers. If Gemini fails, the recruiter has waited the full time and gets the local result anyway.

**Why measure first.** We have not timed Gemini, because we do not have a key to test with. Batching also has a cost. Each batch is scored without seeing the others, and the summary across all candidates would need its own step. Building batching without knowing the real wait would be guessing. The time limit and Cancel button are worth having either way.

**How we will know it worked.** The function's logs show call times per screen. No screen waits longer than the limit, and Cancel returns local results at once. If batching is built, the logs show the time saved.

**Risk.** Low for the first two steps. Batching is medium, because it changes how Gemini results are combined.

## Not covered here

This plan does not cover real candidate data. Beam has not signed off on putting real CVs into TalentLens, and nothing here changes that. It also does not cover how long candidate data stays in the browser's local storage, or which Gemini plan the key is on. Some Gemini plans allow Google to use prompts to improve its products, so the plan should be checked before any real CV is sent. Both items belong in a later data-handling review, and Maaz is the right owner.
