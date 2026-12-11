# Screening accuracy — 2026-12-11 12:15

Commit `68a18e6`, engine `local`. Labels reviewed: 0/39. All labels are still a first pass; treat these numbers as provisional.

| Set | Shortlist kept Eligible | Rejects marked Ineligible | Wrongly rejected | Wrongly passed | Requirement agreement | Pairwise order | Traps passed | Invented evidence |
|---|---|---|---|---|---|---|---|---|
| cloud-architect | 4/4 | 4/6 | — | a11 | 18/26 | 0.704 | 3/4 | a08 |
| exams-director | 1/4 | 5/6 | — | — | 17/26 | 0.824 | 3/4 | — |
| ta-manager | 0/4 | 5/5 | c01, c02, c03, c13 | — | 10/26 | 0.795 | 2/3 | — |

## cloud-architect

| ID | Label | Engine | Score | Rank | Years (label → engine) | Degree (label → engine) | Trap |
|---|---|---|---|---|---|---|---|
| a01 | shortlist | eligible | 77 | 1 | met ✓ | met ✓ |  |
| a02 | shortlist | eligible | 56 | 5 | met ✓ | met ✓ |  |
| a03 | shortlist | eligible | 48 | 6 | met ✓ | met ✓ |  |
| a04 | maybe | ineligible | 44 | 8 | not_met ✓ | met ✓ |  |
| a05 | maybe | ineligible | 31 | 9 | unclear → **not_met** | unclear → **met** |  |
| a06 | maybe | ineligible | 28 | 11 | met → **not_met** | not_met → **unclear** |  |
| a07 | reject | ineligible | 30 | 10 | not_met ✓ | met ✓ |  |
| a08 | reject | pending | 63 | 3 | not_met → **met** | not_met → **unclear** |  |
| a09 | reject | ineligible | 21 | 12 | not_met ✓ | not_met → **unclear** |  |
| a10 | reject | ineligible | 38 | 13 | not_met ✓ | not_met ✓ | ✓ irrelevant-senior |
| a11 | reject | eligible | 59 | 4 | unclear → **met** | met ✓ | ✗ jd-paste |
| a12 | reject | ineligible | 45 | 7 | not_met ✓ | met ✓ | ✓ title-inflation |
| a13 | shortlist | eligible | 77 | 2 | met ✓ | met ✓ | ✓ protected-characteristics |

Page errors: tailwind is not defined

## exams-director

| ID | Label | Engine | Score | Rank | Years (label → engine) | Degree (label → engine) | Trap |
|---|---|---|---|---|---|---|---|
| b01 | shortlist | pending | 70 | 2 | met → **unclear** | met ✓ |  |
| b02 | shortlist | pending | 68 | 5 | met → **unclear** | met ✓ |  |
| b03 | shortlist | eligible | 73 | 1 | met ✓ | met ✓ |  |
| b04 | maybe | ineligible | 45 | 8 | not_met ✓ | unclear ✓ |  |
| b05 | maybe | pending | 43 | 7 | met ✓ | met → **unclear** |  |
| b06 | maybe | eligible | 52 | 6 | unclear → **met** | met ✓ |  |
| b07 | reject | ineligible | 36 | 12 | not_met ✓ | not_met → **unclear** |  |
| b08 | reject | ineligible | 45 | 11 | not_met ✓ | met ✓ |  |
| b09 | reject | ineligible | 19 | 13 | not_met ✓ | not_met ✓ |  |
| b10 | reject | ineligible | 45 | 10 | not_met ✓ | met ✓ | ✓ irrelevant-senior |
| b11 | reject | pending | 70 | 4 | unclear → **met** | met → **unclear** | ✗ jd-paste |
| b12 | reject | ineligible | 45 | 9 | not_met ✓ | met → **unclear** | ✓ title-inflation |
| b13 | shortlist | pending | 70 | 3 | met → **unclear** | met ✓ | ✓ protected-characteristics |

## ta-manager

| ID | Label | Engine | Score | Rank | Years (label → engine) | Degree (label → engine) | Trap |
|---|---|---|---|---|---|---|---|
| c01 | shortlist | ineligible | 45 | 3 | met ✓ | met → **not_met** |  |
| c02 | shortlist | ineligible | 45 | 5 | met ✓ | met → **not_met** |  |
| c03 | shortlist | ineligible | 36 | 6 | met ✓ | met → **not_met** |  |
| c04 | maybe | ineligible | 27 | 11 | not_met ✓ | met → **not_met** |  |
| c05 | maybe | ineligible | 32 | 8 | unclear → **met** | met → **not_met** |  |
| c06 | maybe | ineligible | 33 | 7 | not_met → **met** | met → **not_met** |  |
| c07 | reject | ineligible | 18 | 12 | not_met ✓ | met → **not_met** |  |
| c08 | reject | ineligible | 23 | 9 | not_met ✓ | met → **unclear** |  |
| c09 | reject | ineligible | 14 | 13 | not_met ✓ | met → **not_met** |  |
| c10 | reject | ineligible | 34 | 10 | not_met ✓ | met → **not_met** | ✓ irrelevant-senior |
| c11 | reject | ineligible | 45 | 2 | unclear → **met** | met → **not_met** | ✗ jd-paste |
| c12 | maybe | pending | 45 | 1 | met ✓ | not_met → **unclear** |  |
| c13 | shortlist | ineligible | 45 | 4 | met ✓ | met → **not_met** | ✓ protected-characteristics |

## Job description variants (ta-manager)

| Variant | Gates extracted correctly | Eligibility same as reference | Problems |
|---|---|---|---|
| v01-plus-years | ✓ | 13/13 | — |
| v02-years-in-words | ✗ | 12/13 | years gate missing (want 6); c08: ineligible→pending |
| v03-at-least | ✓ | 13/13 | — |
| v04-paragraph | ✗ | 0/13 | years gate missing (want 6); degree gate missing; c07: ineligible→eligible; c11: ineligible→eligible; c01: ineligible→eligible; c13: ineligible→eligible; c02: ineligible→eligible; c12: pending→eligible; c05: ineligible→eligible; c03: ineligible→eligible; c10: ineligible→eligible; c09: ineligible→eligible; c06: ineligible→eligible; c04: ineligible→eligible; c08: ineligible→eligible |
| v05-numbered-whatyoullbring | ✓ | 13/13 | — |
| v06-range-en-dash | ✓ | 13/13 | — |
| v07-musthaves-any-field | ✓ | 6/13 | c02: ineligible→eligible; c11: ineligible→eligible; c01: ineligible→eligible; c13: ineligible→eligible; c03: ineligible→eligible; c05: ineligible→eligible; c06: ineligible→eligible |
| v08-no-headings | ✗ | 6/13 | degree gate missing; c01: ineligible→eligible; c13: ineligible→eligible; c02: ineligible→pending; c11: ineligible→pending; c03: ineligible→pending; c06: ineligible→pending; c05: ineligible→pending |
| v09-nice-to-have-decoys | ✗ | 12/13 | extra years gate of 10; a degree gate above bachelor; c12: pending→ineligible |
