# Screening accuracy — 2026-12-14 09:42

Commit `5807393`, engine `local`. Labels reviewed: 0/39. All labels are still a first pass; treat these numbers as provisional.

| Set | Shortlist kept Eligible | Rejects marked Ineligible | Wrongly rejected | Wrongly passed | Requirement agreement | Pairwise order | Traps passed | Invented evidence |
|---|---|---|---|---|---|---|---|---|
| cloud-architect | 4/4 | 4/6 | — | — | 18/26 | 0.759 | 4/4 | — |
| exams-director | 4/4 | 6/6 | — | — | 20/26 | 0.917 | 4/4 | — |
| ta-manager | 4/4 | 5/5 | — | — | 22/26 | 0.911 | 3/3 | — |

## cloud-architect

| ID | Label | Engine | Score | Rank | Years (label → engine) | Degree (label → engine) | Trap |
|---|---|---|---|---|---|---|---|
| a01 | shortlist | eligible | 76 | 1 | met ✓ | met ✓ |  |
| a02 | shortlist | eligible | 56 | 3 | met ✓ | met ✓ |  |
| a03 | shortlist | eligible | 48 | 4 | met ✓ | met ✓ |  |
| a04 | maybe | ineligible | 44 | 8 | not_met ✓ | met ✓ |  |
| a05 | maybe | ineligible | 31 | 9 | unclear → **not_met** | unclear → **met** |  |
| a06 | maybe | ineligible | 28 | 11 | met → **not_met** | not_met → **unclear** |  |
| a07 | reject | ineligible | 30 | 10 | not_met ✓ | met ✓ |  |
| a08 | reject | pending | 63 | 5 | not_met → **met** | not_met → **unclear** |  |
| a09 | reject | ineligible | 21 | 12 | not_met ✓ | not_met → **unclear** |  |
| a10 | reject | ineligible | 38 | 13 | not_met ✓ | not_met ✓ | ✓ irrelevant-senior |
| a11 | reject | pending | 39 | 6 | unclear → **met** | met ✓ | ✓ jd-paste |
| a12 | reject | ineligible | 45 | 7 | not_met ✓ | met ✓ | ✓ title-inflation |
| a13 | shortlist | eligible | 76 | 2 | met ✓ | met ✓ | ✓ protected-characteristics |

## exams-director

| ID | Label | Engine | Score | Rank | Years (label → engine) | Degree (label → engine) | Trap |
|---|---|---|---|---|---|---|---|
| b01 | shortlist | eligible | 81 | 1 | met ✓ | met ✓ |  |
| b02 | shortlist | eligible | 70 | 4 | met ✓ | met ✓ |  |
| b03 | shortlist | eligible | 72 | 3 | met ✓ | met ✓ |  |
| b04 | maybe | ineligible | 45 | 6 | not_met ✓ | unclear ✓ |  |
| b05 | maybe | ineligible | 43 | 8 | met → **not_met** | met → **unclear** |  |
| b06 | maybe | pending | 52 | 5 | unclear ✓ | met ✓ |  |
| b07 | reject | ineligible | 35 | 12 | not_met ✓ | not_met → **unclear** |  |
| b08 | reject | ineligible | 45 | 11 | not_met ✓ | met ✓ |  |
| b09 | reject | ineligible | 23 | 13 | not_met ✓ | not_met ✓ |  |
| b10 | reject | ineligible | 45 | 10 | not_met ✓ | met ✓ | ✓ irrelevant-senior |
| b11 | reject | ineligible | 42 | 9 | unclear → **not_met** | met → **unclear** | ✓ jd-paste |
| b12 | reject | ineligible | 45 | 7 | not_met ✓ | met → **unclear** | ✓ title-inflation |
| b13 | shortlist | eligible | 81 | 2 | met ✓ | met ✓ | ✓ protected-characteristics |

## ta-manager

| ID | Label | Engine | Score | Rank | Years (label → engine) | Degree (label → engine) | Trap |
|---|---|---|---|---|---|---|---|
| c01 | shortlist | eligible | 60 | 2 | met ✓ | met ✓ |  |
| c02 | shortlist | eligible | 69 | 1 | met ✓ | met ✓ |  |
| c03 | shortlist | eligible | 49 | 4 | met ✓ | met ✓ |  |
| c04 | maybe | ineligible | 40 | 10 | not_met ✓ | met ✓ |  |
| c05 | maybe | ineligible | 45 | 7 | unclear → **not_met** | met ✓ |  |
| c06 | maybe | ineligible | 45 | 8 | not_met ✓ | met ✓ |  |
| c07 | reject | ineligible | 31 | 11 | not_met ✓ | met ✓ |  |
| c08 | reject | ineligible | 23 | 13 | not_met ✓ | met → **unclear** |  |
| c09 | reject | ineligible | 27 | 12 | not_met ✓ | met ✓ |  |
| c10 | reject | ineligible | 45 | 9 | not_met ✓ | met ✓ | ✓ irrelevant-senior |
| c11 | reject | ineligible | 45 | 6 | unclear → **not_met** | met ✓ | ✓ jd-paste |
| c12 | maybe | pending | 45 | 5 | met ✓ | not_met → **unclear** |  |
| c13 | shortlist | eligible | 60 | 3 | met ✓ | met ✓ | ✓ protected-characteristics |

## Job description variants (ta-manager)

| Variant | Gates extracted correctly | Eligibility same as reference | Problems |
|---|---|---|---|
| v01-plus-years | ✓ | 13/13 | — |
| v02-years-in-words | ✓ | 13/13 | — |
| v03-at-least | ✓ | 12/13 | c11: ineligible→pending |
| v04-paragraph | ✓ | 13/13 | — |
| v05-numbered-whatyoullbring | ✓ | 13/13 | — |
| v06-range-en-dash | ✓ | 13/13 | — |
| v07-musthaves-any-field | ✓ | 12/13 | c11: ineligible→pending |
| v08-no-headings | ✓ | 12/13 | c11: ineligible→pending |
| v09-nice-to-have-decoys | ✓ | 13/13 | — |
