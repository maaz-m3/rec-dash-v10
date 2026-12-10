# Screening engine review
Where the local screening engine produces wrong or misleading results, with the cause traced to the line. Last updated: 2026-12-10

## Scope and method

This review covers the code that turns a job description and a set of CVs into scores, eligibility and a ranking: `js/02-screening-engine.js`, `js/10-eligibility-v2.js`, `js/12-screening-v3.js` and `js/13-semantic-matcher-v4.js`. It does not cover file reading, the cost-benefit tab or the report screens.

The findings come from running the app headless with the built-in sample job description ("Principal Enterprise Cloud & AI Architect"), its four fictional CVs, and a fifth test CV for a head chef. Every number below was read from the app's own scoring trace at commit `b722689`. The Gemini path was tested only with mocked responses, so nothing here says how real Gemini output scores.

## Why this matters more than it looks

The local engine is not just a fallback. When Gemini runs, the final score is 65% local engine and 35% Gemini (`js/10-eligibility-v2.js:185`). Eligibility comes entirely from the local engine, which replaces Gemini's own mandatory checks with its own (`js/10-eligibility-v2.js:179`). Any flaw in the local engine therefore reaches every result, AI or not.

Most of the flaws share one cause. The engine was written for a senior public-sector role in education and assessment in Pakistan, and its vocabulary shows it: the sector registry, the default "core sectors", the degree families and the seniority titles. On a technology job description those rules either do nothing or do the wrong thing.

## The head chef test case

This CV was written for the pressure test and is not a real person:

```
Marco Rossi
Head Chef
Lahore, Pakistan | marco@example.com
EXPERIENCE
Head Chef, Pearl Continental Hotel, Lahore | Jan 2015 - Present
Ran a kitchen brigade of 20 cooks; designed seasonal menus; cut food waste by 18%.
Sous Chef, Avari Hotel, Lahore | Jun 2010 - Dec 2014
Managed pastry and banquet sections.
EDUCATION
Diploma in Culinary Arts, College of Tourism, 2009
```

Against the cloud architect job description it scored 56 before the gates and 45 after them. That placed it third of five, above two real cloud candidates who scored 39 and 23. The breakdown shows where each point came from:

| Dimension | Chef's score | Why |
|---|---|---|
| Domain & Technical Fit | 78 | All 16.6 years counted as cloud experience (finding 1) |
| Role Responsibility Alignment | 19 | Two "partial" matches, both from an invented sentence (finding 4) |
| Leadership & Ownership | 100 | "Head Chef" read as director level (finding 3) |
| Delivery & Execution Depth | 65 | Floor of 25 plus generic credit for "designed" and "18%" (finding 8) |
| Qualification Calibration | 20 | Diploma below the required bachelor's, correctly |

The engine also marked the chef as meeting "8 to 12 years of progressive enterprise cloud architecture and consulting experience". Only the degree requirement stopped the chef from being Eligible.

## Findings

| # | Finding | Where | Effect on the sample |
|---|---|---|---|
| 1 | The years requirement loses its subject and takes the upper bound | `js/10-eligibility-v2.js:52`, `:58`, `:60` | Chef "meets" 12 years of cloud; Hira fails at 11.4 years against a real minimum of 8 |
| 2 | Degree fields only know management, social science, education and public policy | `js/10-eligibility-v2.js:74-88` | Software Engineering fails "Computer Science or a related field"; Information Systems is "unclear" |
| 3 | Leadership is read from job-title words alone | `js/12-screening-v3.js:5-8`, `:38-40` | Head Chef scores 100; "Managed a team of 14 engineers" earns nothing |
| 4 | The matcher invents evidence from senior titles | `js/13-semantic-matcher-v4.js:45` | Chef "partially" covers C-suite workshops and mentoring |
| 5 | Real responsibility matches score below the "covered" bar | `js/13-semantic-matcher-v4.js:53` | No candidate covers any of the 4 responsibilities |
| 6 | Sector weighting is fixed to education, skills and assessment | `js/12-screening-v3.js:19-22` | Every tech employer is "unknown", so sector has no effect |
| 7 | The 45% gate is a ceiling, not a penalty | `js/10-eligibility-v2.js:193` | Ineligible candidates rank by raw strength; chef outranks real candidates |
| 8 | Delivery gives a 25-point floor and counts any action verb | `js/12-screening-v3.js:46` | Chef scores 65 on delivery |
| 9 | Job titles the parser doesn't recognise are lost | `js/01-core.js:108`, `:153` | "Sous Chef, Avari Hotel" stored as an employer with no title |
| 10 | The AI's view is overridden or skipped | `js/10-eligibility-v2.js:179`, `js/12-screening-v3.js:24` | Mocked AI score of 70 ended at 45 |
| 11 | Scores depend on who else is in the batch | `js/13-semantic-matcher-v4.js` (`buildIdf`) | One candidate moves from 54 to 55 when screened alone |

### 1. The years requirement loses its subject and takes the upper bound

The job description says "8 to 12 years of progressive enterprise cloud architecture and consulting experience". Line 52 strips leading bullets with a pattern that also strips digits, so the line becomes "to 12 years of…". Line 58 then reads 12 as the minimum. Line 60 looks for the domain after the words "experience in" or "experience of", but this sentence puts the domain before "experience". The domain terms come back empty, and `classifyRole` (`:129`) treats an empty list as "every role qualifies". That is why the chef's kitchen years count as cloud years. It also inflates the domain score for everyone, because the domain score uses the same classification. Hira Malik is failed at 11.4 years when the real minimum is 8.

### 2. Degree fields only know four non-technical families

`FIELD_FAM` holds management, social science, education and public policy. `FIELD_UNRELATED` on line 80 lists engineering, computer, software, information technology and data science as unrelated by default. A computer science degree passes only by an exact text match. The job description says "or a related field", and the parser records that on the criterion, but `fieldVerdict` never reads it. Software Engineering is ruled "outside Computer Science" and fails a hard gate. That makes Hira Malik Ineligible on two wrong grounds.

### 3. Leadership is read from job-title words alone

`DIRECTOR_RE` matches "head" anywhere, so "Head Chef" is level 80, the same as a director. `APEX_RE` matches "president", so "Vice President" is level 100, the same as a CEO. Leadership is 55% peak title level and 45% years at director level or above, both from titles. Nothing in the role descriptions counts, so "Managed a team of 14 engineers" adds nothing. A senior architect who leads teams scores 14, and a head chef scores 100.

### 4. The matcher invents evidence from senior titles

For any senior title, line 45 adds a sentence that is not in the CV: "Held Head Chef at Pearl Continental Hotel (accountable for strategy, governance and performance)". It scores that sentence against the job's responsibilities like real text. The recruiter then sees it as evidence on the candidate page. This gives the chef two "partial" matches, including one for leading C-suite workshops on cloud roadmaps.

### 5. Real responsibility matches score below the "covered" bar

A responsibility counts as covered at a match strength of 0.45 or more (line 53). Hira Malik's CV says "Engineered ISO 27001 compliant Azure landing zones and Terraform modules". The job asks to "architect resilient AWS and Azure landing zones with automated Infrastructure-as-Code (Terraform)". That scored 0.41, so it shows as partial. Across the four real candidates, the engine found zero covered responsibilities out of 16. The responsibility dimension is therefore mostly noise.

### 6. Sector weighting is fixed to education, skills and assessment

When the job description names no sector, `coreSectors` falls back to education, skills and assessment. The organisation registry lists Pakistani education, assessment and public bodies. Every employer in the sample is "unknown" or tagged as telecom or IT, and each one gets the same 0.5 weight. The sector logic has no effect on this job description, and on a public-sector one it would favour the registry's own organisations.

### 7. The 45% gate is a ceiling, not a penalty

A candidate who fails a mandatory requirement gets `Math.min(fit, 45)`. A strong but ineligible candidate sits at exactly 45, and a weak ineligible one keeps a lower score. Ineligible candidates are therefore ranked against each other by a raw score that includes findings 1, 3 and 8. The chef (raw 56) lands above Hira Malik (raw 39), whose failures come from findings 1 and 2.

### 8. Delivery gives a 25-point floor and counts any action verb

Delivery starts at 25, adds 7 per number with a unit and 4 per verb such as "designed" or "reduced", and adds 10 for a promotion. The unit list is tuned to public-sector nouns such as students, districts and examinations. "40+ production services" therefore earns nothing, while the chef's "18%" does.

### 9. Job titles the parser doesn't recognise are lost

`TITLE_RE` lists corporate titles. When a line reads "Sous Chef, Avari Hotel | dates", the parser doesn't recognise the title, stores an empty title and treats "Sous Chef, Avari Hotel" as the employer. The same happens to any title outside the list, which affects candidates from other professions or with unusual titles.

### 10. The AI's view is overridden or skipped

The eligibility engine overwrites Gemini's mandatory checks with its own, so the AI never decides eligibility. When Gemini returns work history without parseable dates, the candidate has no tags, and `screenCandidate` returns null at line 24. That candidate then keeps the raw AI score, while every other candidate gets the 65/35 blend. In the mocked test, one candidate went from an AI score of 70 to a final 45, because the local check then failed the years requirement for lack of dated roles.

### 11. Scores depend on who else is in the batch

The semantic matcher weights words by how rare they are across all CVs in the run. A candidate's score can therefore change when other CVs are added or removed. The effect in the sample is one point. It is small, but a recruiter comparing two runs of the same role may see scores move for no visible reason.

## What works

Repeated runs give identical results, and upload order changes nothing. Protected characteristics added to every CV changed no score or eligibility. The years calculation counts overlapping jobs once. A recruiter's override of eligibility wins and persists.

## Suggested fix order

Fix 1 and 2 first. They decide eligibility, and on the sample they wrongly fail a real candidate and wrongly pass a chef on the cloud-years requirement. Remove the invented sentence in 4 next, because it puts text the candidate never wrote in front of a recruiter. Then fix 3 and 7, which together explain the chef's rank. Findings 5, 6 and 8 need a decision about whether the engine stays tuned to public-sector roles or becomes general. That decision belongs with whoever owns the product. Each fix should land with the pressure-test case that proves it.

## Suggested changes

None of these changes has been made yet. Each one names the code to change, the change itself and the test case that should pass afterwards. The code snippets are sketches to show intent, and each needs the pressure tests run before and after.

### Change 1: parse the years requirement correctly

In `parseJDCriteria` (`js/10-eligibility-v2.js:52`), strip only bullets and numbered-list markers, so the leading number of a range survives:

```js
.map(s => s.replace(/^[\s•\-–*·]+/, '').replace(/^\d{1,2}[.)]\s+/, '').trim())
```

On line 58, read the lower bound of a range as the minimum:

```js
const ym = l.match(/(\d{1,2})\s*(?:(?:to|-|–)\s*\d{1,2}\s*)?\+?\s*years?/i);
```

On line 60, also take domain terms from between "years of" and "experience", dropping filler words:

```js
const before = (l.match(/years?\s+(?:of\s+)?(.+?)\s+(?:experience|expertise)\b/i) || [])[1] || '';
const rest = (l.split(/\b(?:experience|expertise)\s+(?:in|of|within|as|across)\s+/i)[1] || before)
  .replace(/\b(progressive|relevant|proven|hands-on|professional)\b/gi, '').replace(/\.$/, '');
```

In `classifyRole` (`:129`), when the terms are still empty, return "maybe" rather than "yes". The requirement then reads as needing verification instead of passing every job.

Test: the sample job description yields a minimum of 8 with terms including "enterprise cloud architecture" and "consulting". The chef's years requirement becomes not met, and Hira Malik's 11.4 years meets it.

### Change 2: recognise technical degree fields and honour "related field"

Add a technology family to `FIELD_FAM` (`js/10-eligibility-v2.js:74`):

```js
technology: /comput|software|information (tech|system)|\bit\b|data science|\bcs\b|electrical|electronic|telecom/i,
```

In `jdFamilies`, add `technology` when a JD field matches `/comput|software|information|data|engineer/i`. In `fieldVerdict`, when the criterion has `related: true`, return "match" for a degree in the same family as the JD field, and "unclear" rather than "unrelated" for anything outside the four lists.

Test: Software Engineering and Information Systems both meet "Computer Science or a related field". The chef's Culinary Arts diploma still fails on level.

### Change 3: base leadership on evidence, not title words alone

In `js/12-screening-v3.js:5-8`, make "head" count only as "head of", and stop "Vice President" matching the CEO-level pattern:

```js
const APEX_RE = /\b(chairman|chairperson|chief executive|ceo|(?<!vice[- ])president|…)\b/i;
const DIRECTOR_RE = /\b(director|head of|vice president|\bvp\b|…)\b/i;
```

Then add a people-and-scope signal read from role text, such as "team of 14", "managed 20 engineers", "120-person division" or "$45M budget". Change `sLead` (`:40`) so that title level, senior years and this evidence each carry part of the score, instead of titles carrying all of it. The split should be set against the labelled test cases, not guessed.

Test: the head chef's leadership falls from 100. Ayesha Khan's "Managed a team of 14 engineers" raises hers from 14.

### Change 4: stop inventing evidence

Delete the `pool.push` on `js/13-semantic-matcher-v4.js:45` that adds "Held <title> at <employer> (accountable for strategy, governance and performance)". If seniority should count toward responsibilities, Change 3 handles it from real text. Nothing shown to a recruiter as evidence should be text the candidate did not write.

Test: no evidence string in any result contains "accountable for strategy, governance and performance". The chef covers 0 of 4 responsibilities, with no partial matches.

### Change 5: calibrate the "covered" bar against labelled cases

Build a small labelled set first: pairs of job duties and CV lines that a recruiter would call covered, partial and missing. Include Hira Malik's landing-zone line as a clear "covered" case. Then set the 0.45 and 0.2 thresholds on `js/13-semantic-matcher-v4.js:53` from that set, and extend the concept lexicon where real matches are missed. Picking a new number without the labelled set would just move the problem.

Test: Hira Malik's landing-zone line is covered, and the chef covers none.

### Change 6: make sector weighting neutral unless the job asks for a sector

In `coreSectors` (`js/12-screening-v3.js:20`), return an empty set when the job description names no sector. In `secWeight` (`:19`), give every role a weight of 1 when the set is empty. The education, assessment and public-sector registry then applies only to job descriptions that call for those sectors.

Test: on the sample job description, the sector no longer changes any score. On a public-sector education job description, the existing behaviour is unchanged.

### Change 7: rank ineligible candidates below eligible ones, by how much they miss

Keep the 45% cap for display, but sort on eligibility first, then the number of failed requirements, then the raw score (`js/10-eligibility-v2.js:193` and the sort just below it). A candidate who fails one requirement then always ranks above a candidate who fails two, whatever their raw scores.

Test: after Changes 1 and 2, the chef (failing the degree and years requirements) ranks last.

### Change 8: earn delivery points from relevant roles only

In `sDeliv` (`js/12-screening-v3.js:46`), count numbers and achievement verbs only from roles that `classifyRole` marks "yes" or "maybe" for the job's domain. Lower the 25-point floor. Add technology units to `QUANT_RE`, such as services, applications, clients, users, servers and pipelines.

Test: the chef's delivery score falls well below the real candidates'. "40+ production services" counts as a quantified statement.

### Change 9: keep titles the parser doesn't recognise

In `extractWorkHistory` (`js/01-core.js:153`), when a dated line has the shape "X, Y | dates" and no title was found, take X as the title and Y as the employer.

Test: "Sous Chef, Avari Hotel, Lahore | Jun 2010 - Dec 2014" gives the title "Sous Chef" and the employer "Avari Hotel".

### Change 10: use the AI's view instead of discarding it

On `js/10-eligibility-v2.js:179`, keep Gemini's mandatory checks next to the local ones. When the two disagree, mark the requirement "unclear", so the candidate goes to Pending Review for a recruiter to decide. On `js/12-screening-v3.js:24`, when Gemini's work history gives no dated roles, build the tags from the local parser instead of skipping the candidate.

Test: with the mocked Gemini response, every candidate gets the 65/35 blend, and none is capped because the AI's history lacked dates.

### Change 11: make scores independent of the batch

Compute the word weights in `buildIdf` from the job description and a fixed reference list, not from the other CVs in the run. A candidate's score then depends only on their own CV and the job.

Test: each sample candidate scores the same alone as in the pool.

### Related: ignore future-dated roles

The pressure test also found that a role dated "2030 – 2035" counts as 60 months of experience. In `entryInterval` (`js/07-extras.js`), exclude any interval that starts after the current month, and flag it for the recruiter.

Test: the future role is excluded and flagged.

## Open questions

- Which job descriptions is TalentLens actually used for? If it is mainly public-sector education and assessment roles, findings 2 and 6 are tuning gaps rather than bugs.
- Should Gemini's mandatory checks count toward eligibility, or is the local engine meant to be the only judge?
