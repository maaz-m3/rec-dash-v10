// =========================================================================
// TALENTLENS: SCREENING ENGINE (JD context, evidence-based dimension scoring, normalisation, ranking rationale)
// =========================================================================
const STOP = new Set('and or the with that this from have will your their about which when into more other such than then them these some would make like time very know take people year good could work team role experience skills years ability strong including using support business management for to of in on at by an as be is are was were been being do does did done lead leading ensure manage develop provide deliver across within must should also able etc per new key candidate required responsibilities qualifications'.split(' '));
const titleCase = s => s.replace(/\b[a-z]/g, m => m.toUpperCase());
const tok = t => (t.toLowerCase().match(/[a-z][a-z0-9+#.\/-]{2,}/g) || []).map(w => w.replace(/[.\/-]+$/, '')).filter(w => w.length > 2 && !STOP.has(w));
const stemToks = t => tok(t).map(w => w.length > 4 ? w.replace(/(ations?|ing|ed|es|s)$/, '') : w).filter(w => w.length > 2);

function eduLevel(t) {
  if (/\b(ph\.?\s?d|doctorate|doctoral)\b/i.test(t)) return 4;
  if (/\b(master'?s?|m\.?\s?sc|mba|m\.?\s?phil|m\.?\s?eng|m\.?\s?tech|post ?graduate)\b/i.test(t)) return 3;
  if (/\b(bachelor'?s?|b\.?\s?sc|b\.?\s?eng|b\.?\s?tech|b\.?\s?com|bba|b\.?\s?a\b|undergraduate|degree|hons)\b/i.test(t)) return 2;
  if (/\bdiploma\b|\bassociate degree\b/i.test(t)) return 1;
  return 0;
}
const CERT_RE = /\b(certified|certification|pmp|cissp|cisa|cism|itil|prince2|ccna|ccnp|ccie|aws certified|azure|acca|cfa|icap|cpa|scrum master|six sigma|togaf)\b/i;
const MEMBER_RE = /\b(member of|fellow|membership|chartered|ieee|pec\b|icap|acca|pmi)\b/i;

function extractMandatory(jdText) {
  const lines = splitUnits(jdText).map(l => l.replace(/^[\s•\-–*]+/, '').trim()).filter(l => l.length > 12 && l.length < 200);
  const raw = jdText.split('\n').map(s => s.trim()).filter(Boolean);
  const hs = raw.findIndex(l => l.length < 60 && /^(required|mandatory|essential|minimum)?\s*(qualifications?|requirements?|skills)\b|^required\b/i.test(headNorm(l)));
  const sec = hs >= 0 ? raw.slice(hs + 1).filter(l => !(l.length < 45 && END_HEAD_RE.test(headNorm(l)) && !/qualif|requir/i.test(l))).slice(0, 8).map(cleanLine) : [];
  const flagged = lines.filter(l => /\b(must|required|mandatory|essential|minimum|at least|proven|should have)\b/i.test(l));
  const isHeading = l => l.split(/\s+/).length <= 4 && /^(required|mandatory|essential|minimum|key|preferred)?\s*(qualifications?|requirements?|skills|experience)\s*:?$/i.test(l.trim());
  return [...new Set([...sec, ...flagged])].filter(l => l.length > 12 && l.length < 200 && !isHeading(l)).slice(0, 8);
}

function buildJDContext(jobTitle, jdText) {
  const jt = tok(jdText), freq = {};
  jt.forEach(w => freq[w] = (freq[w] || 0) + 1);
  for (let i = 0; i < jt.length - 1; i++) { const b = jt[i] + ' ' + jt[i + 1]; freq[b] = (freq[b] || 0) + 1; }
  const ranked = Object.entries(freq).filter(([w, n]) => !w.includes(' ') || n > 1).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).map(e => e[0]);
  const terms = [];
  for (const w of ranked) { if (terms.length >= 12) break; if (!terms.some(t => t.includes(w) || w.includes(t))) terms.push(w); }
  const ym = jdText.match(/(\d{1,2})\s*(?:\+|to|-|–)?\s*(\d{1,2})?\s*\+?\s*years/i);
  const tMin = ym ? +ym[1] : null, tMax = ym ? (ym[2] ? +ym[2] : +ym[1] + 4) : null;
  const responsibilities = splitUnits(jdText).filter(s => s.length > 30 && s.length < 200 && !/^(role|practice|location|overview)\b/i.test(s)).slice(0, 8);
  return {
    jobTitle, terms, responsibilities, tMin, tMax, reqLevel: eduLevel(jdText),
    needCert: CERT_RE.test(jdText), mandatory: extractMandatory(jdText),
    senior: /\b(vp|vice president|director|head of|chief|cto|cfo|cio|managing director|partner)\b/i.test(jobTitle + ' ' + jdText.slice(0, 200))
  };
}

// ---- Deterministic, evidence-based scoring of the five fixed dimensions (used by the local engine and as per-dimension fallback) ----
function scoreDimsLocal(text, ctx, parsed) {
  const low = text.toLowerCase(), units = parsed.units, enough = text.length >= 200;
  const ev = (re, n = 2) => units.filter(u => re.test(u)).slice(0, n).map(u => u.slice(0, 140));
  const mk = (key, score, coverage, evidence) => ({ key, score: score == null ? null : clamp(Math.round(score)), coverage: clamp(Math.round(coverage)), evidence: evidence.length ? evidence.slice(0, 3) : ['No supporting statement found in the CV'], source: 'local' });
  const out = [];

  // 1. Domain & Technical Fit
  { const hits = ctx.terms.map(t => low.split(t).length - 1), matched = ctx.terms.filter((t, i) => hits[i] > 0);
    const applied = units.some(u => /(experience|led|built|managed|designed|developed|implemented|delivered|worked|using|deployed)/i.test(u) && matched.some(t => u.toLowerCase().includes(t)));
    const subs = [/\b(skills|expertise|competenc|tools|technologies)\b/i.test(text) || matched.length >= 3, applied, matched.length >= 2, matched.length >= ctx.terms.length * 0.4];
    const cov = subs.filter(Boolean).length * 25;
    const evid = [matched.length ? 'Matched JD terms: ' + matched.slice(0, 6).join(', ') : 'No JD terms found in CV', ...ev(new RegExp('(' + (matched.slice(0, 6).map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') || '$^') + ')', 'i'), 2)];
    out.push(mk('domain', enough && ctx.terms.length ? (matched.length / ctx.terms.length) * 140 : null, cov, evid)); }

  // 2. Role Responsibility Alignment (token overlap between each JD responsibility and the best-matching CV statement)
  { const jr = ctx.responsibilities;
    if (!jr.length || !enough) out.push(mk('responsibility', null, 0, [jr.length ? 'CV text too short to assess' : 'No responsibilities identified in the JD']));
    else {
      const cvSets = units.map(u => ({ u, s: new Set(stemToks(u)) }));
      let sum = 0, withEv = 0, n = 0; const evid = [];
      jr.forEach(r => {
        const rt = new Set(stemToks(r)); if (rt.size < 3) return; n++;
        let best = 0, bu = '';
        cvSets.forEach(({ u, s }) => { let inter = 0; rt.forEach(w => { if (s.has(w)) inter++; }); const f = inter >= 2 ? inter / rt.size : 0; if (f > best) { best = f; bu = u; } });
        sum += Math.min(100, (best / 0.45) * 100); if (best >= 0.15) { withEv++; if (evid.length < 2) evid.push(`JD: “${r.slice(0, 70)}…” ↔ CV: “${bu.slice(0, 90)}”`); }
      });
      out.push(mk('responsibility', n ? sum / n : null, n ? (withEv / n) * 100 : 0, evid.length ? evid : ['No CV statement overlaps the JD responsibilities']));
    } }

  // 3. Leadership & Ownership
  { const s1 = (text.match(/\b(led|lead|leading|managed|managing|headed|directed|supervised|mentored|oversaw|spearheaded|coordinated|chaired)\b/gi) || []).length;
    const s2 = /\b(stakeholder|c-suite|executive|board|steering committee|sponsor|cxo|senior management|clients?)\b/i.test(text);
    const s3 = /\b(team of|managed|led|supervised|headed)\s+(a\s+)?(team of\s+)?\d+|\b(?:team|brigade|department|division|group|unit|staff)\s+of\s+\d+|\b\d+\s*\+?\s*(?:[a-z-]+\s+)?(engineers|consultants|staff|employees|people|members|reports|developers|analysts|cooks|technicians|officers|teachers|nurses)\b/i.test(text);
    const LEAD_TITLE_RE = /\b(head of|director|vp|vice president|chief|manager|lead|principal|supervisor|cto|cio|ceo)\b/i;
    const s4 = parsed.workHistory.some(w => LEAD_TITLE_RE.test(w.roleTitle || '')) || LEAD_TITLE_RE.test(text.split('\n').slice(0, 15).join(' '));
    const s5 = /\b(own(ed|ership)|accountable|p&l|budget|decision|responsible for|strategy|roadmap)\b/i.test(text);
    const present = [s1 > 0, s2, s3, s4, s5].filter(Boolean).length;
    const pts = Math.min(30, s1 * 10) + (s2 ? 15 : 0) + (s3 ? 20 : 0) + (s4 ? 20 : 0) + (s5 ? 15 : 0);
    out.push(mk('leadership', enough && present ? pts : null, present * 20, ev(/\b(led|managed|headed|directed|supervised|mentored|oversaw|spearheaded|team of|stakeholder|owned)\b/i, 3))); }

  // 4. Delivery & Execution Depth
  { const d1 = (text.match(/\b(delivered|implemented|deployed|launched|built|migrated|completed|commissioned|established|developed|designed|executed)\b/gi) || []).length;
    const quant = (text.match(/\b\d+(\.\d+)?\s*(%|percent|million|billion|m\b|k\b|x\b)|\b(pkr|usd|rs\.?|\$)\s?\d+|\b\d+\s*\+?\s*(projects|clients|users|sites|branches|systems|countries|services|applications|apps|servers|pipelines|workloads|environments|products|customers|accounts|deployments|releases|migrations)\b/gi) || []).length;
    const d3 = /\b(project|programme|program|engagement|rollout|migration|implementation)\b/i.test(text);
    const d4 = /\b(enterprise|nationwide|global|multi-|large-scale|regional|million|billion|data cent(er|re)|mission-critical|national)\b/i.test(text);
    const present = [d1 > 0, quant > 0, d3, d4].filter(Boolean).length;
    const pts = Math.min(30, d1 * 10) + Math.min(36, quant * 12) + (d3 ? 14 : 0) + (d4 ? 20 : 0);
    out.push(mk('delivery', enough && present ? pts : null, present * 25, ev(/\b(delivered|implemented|deployed|launched|built|migrated|established)\b.*|\d+\s*(%|million|projects|clients)/i, 3))); }

  // 5. Qualification Calibration
  { const edu = parsed.education, candLevel = Math.max(0, ...edu.map(eduLevel));
    const certs = edu.filter(l => CERT_RE.test(l)).length + (text.match(new RegExp(CERT_RE.source, 'gi')) || []).length;
    const member = MEMBER_RE.test(text);
    let score = null;
    if (candLevel > 0) {
      score = ctx.reqLevel ? (candLevel >= ctx.reqLevel ? 100 : Math.max(20, 100 - 35 * (ctx.reqLevel - candLevel))) : Math.min(100, 55 + 15 * candLevel);
      if (ctx.needCert) score = certs ? score : Math.max(0, score - 25);
      if (member) score = Math.min(100, score + 5);
    }
    const cov = (candLevel > 0 ? 40 : 0) + ((certs || member) ? 30 : 0) + ((ctx.reqLevel || ctx.needCert) ? 30 : 0);
    out.push(mk('qualification', score, cov, edu.length ? edu.slice(0, 3) : ['No education or certification details found'])); }
  return out;
}

const weightedAlignment = c => {
  const w = getWeights(); let num = 0, den = 0, n = 0;
  c.dims.forEach((d, i) => { if (d.score != null) { num += d.score * w[i]; den += w[i]; n++; } });
  return { score: den ? Math.round(num / den) : null, scored: n };
};
const simpleAverage = c => { const s = c.dims.filter(d => d.score != null).map(d => d.score); return s.length ? Math.round(s.reduce((a, b) => a + b, 0) / s.length) : null; };
const avgCoverage = c => Math.round(c.dims.reduce((a, d) => a + d.coverage, 0) / c.dims.length);

function getWeights() {
  const w = Store.get('weights', null);
  const arr = Array.isArray(w) && w.length === 5 && w.every(x => Number.isFinite(x) && x >= 0) && w.some(x => x > 0) ? w : [20, 20, 20, 20, 20];
  return arr;
}


// ---- Requirement helpers: domain-aware years, field-aware degrees ----
const REQ_FILLER = new Set('progressive relevant proven hands-on professional demonstrated solid extensive significant minimum least plus'.split(' '));
const stemW = w => w.length > 4 ? w.replace(/(ations?|ing|ed|es|s)$/, '') : w;
const termMatch = (a, b) => a === b || (Math.min(a.length, b.length) >= 5 && (a.startsWith(b) || b.startsWith(a)));
const REL_RE = /\b(related|relevant|equivalent|similar|allied|cognate)\b/i;
const TECH_FIELD_RE = /comput|software|information\s+(tech|system)|\bit\b|data\s+(science|engineering)|\bcs\b|cyber|electrical|electronic|telecom/i;
const GENERIC_FIELD = new Set(['science', 'sciences', 'engineering', 'studies', 'arts', 'technology', 'applied']);
const YEARS_RE = /(\d{1,2})\s*(?:\+|to|-|–)?\s*(\d{1,2})?\s*\+?\s*years/i;

// Subject of a years requirement: "8 to 12 years of progressive enterprise cloud architecture and consulting experience" -> enterprise, cloud, architecture, consult
function reqDomainTerms(req) {
  const body = req.replace(/\d{1,2}\s*(?:\+|to|-|–)?\s*\d{0,2}\s*\+?\s*years?/ig, ' ');
  return [...new Set(tok(body).filter(w => !REQ_FILLER.has(w)).map(stemW))];
}
const hasDomain = (s, terms) => {
  const ts = stemToks(s), need = Math.min(2, terms.length);
  return terms.filter(t => ts.some(w => termMatch(w, t))).length >= need;
};

// Split CV text into dated role blocks (header line with a date range + the lines under it)
const SE_DATE_RANGE_RE = /\b(?:19|20)\d{2}\b\s*(?:[–—-]|to)\s*(?:present|current|now|(?:19|20)\d{2}|[A-Za-z]{3,9}\.?\s*(?:19|20)\d{2})/i;
function seRoleBlocks(text) {
  const blocks = []; let cur = null, inEdu = false;
  for (const raw of text.split('\n')) {
    const l = raw.trim(); if (!l) continue;
    if (/^[A-Z][A-Z &/]{3,}$/.test(l)) { inEdu = /EDUCATION|QUALIFICATION|CERTIF|TRAINING/.test(l); cur = null; continue; }
    if (!inEdu && SE_DATE_RANGE_RE.test(l)) { cur = { head: l, body: [] }; blocks.push(cur); }
    else if (cur) cur.body.push(l);
  }
  return blocks.map(b => ({ head: b.head, text: b.head + ' ' + b.body.join(' ') }));
}
// Years (overlaps counted once) in roles whose own text mentions the requirement's domain. null = roles could not be linked to text.
function relevantYears(parsed, text, terms) {
  const blocks = seRoleBlocks(text), roles = parsed.workHistory || []; let linked = 0; const rel = [];
  roles.forEach(w => {
    const keys = [w.employer, w.company, w.roleTitle, w.title].filter(k => typeof k === 'string' && k.length > 2).map(k => k.toLowerCase());
    const b = blocks.find(b => keys.some(k => b.head.toLowerCase().includes(k)));
    if (!b) return; linked++; if (hasDomain(b.text, terms)) rel.push(w);
  });
  if (!roles.length || !linked) return null;
  return rel.length ? tenureSpan(rel) : 0;
}

// Degree field: "Bachelor's degree in Computer Science or a related field" -> field "Computer Science", related true
function reqField(req) {
  const m = req.match(/\b(?:degree|bachelor'?s?|master'?s?|b\.?\s?sc|m\.?\s?sc|diploma|phd|doctorate)\b[^.;]*?\b(?:in|of)\s+([^.;,]+?)(?=\s+(?:or|and|from|with)\b|[.;,]|$)/i);
  return m ? m[1].replace(/^(science|arts|engineering|technology)\s+in\s+/i, '').trim() : '';
}
// 'met' | 'unclear' | 'not_met' for one education line against the required field
function seFieldVerdict(field, related, eduLine) {
  if (!field) return 'met';
  const ft = stemToks(field), et = new Set(stemToks(eduLine));
  if (ft.length && ft.every(w => et.has(w))) return 'met';
  if (TECH_FIELD_RE.test(field) && TECH_FIELD_RE.test(eduLine)) return related ? 'met' : 'unclear';
  const shared = ft.filter(w => et.has(w) && !GENERIC_FIELD.has(w));
  if (shared.length) return related ? 'met' : 'unclear';
  return related ? 'unclear' : 'not_met';   // never auto-fail on a field we cannot classify when the JD says "or related"
}
const BEST = { met: 2, unclear: 1, not_met: 0 };

// ---- Mandatory requirement checks (local) ----
function checkMandatoryLocal(ctx, text, parsed, years) {
  const low = text.toLowerCase();
  return ctx.mandatory.map(req => {
    const r = { requirement: req, status: 'unclear', evidence: '' };
    const ym = req.match(YEARS_RE);
    if (ym && years) {
      const min = +ym[1], terms = reqDomainTerms(req);
      if (years < min) { r.status = 'not_met'; r.evidence = `${years} years found in CV (requires ${min}+).`; return r; }
      if (!terms.length) { r.status = 'unclear'; r.evidence = `${years} years found, but the requirement names no domain: verify the years are relevant.`; return r; }
      // 1) the CV states the relevant years itself ("12 years in cloud architecture")
      const claim = Math.max(0, ...parsed.units.filter(u => hasDomain(u, terms)).flatMap(u => [...u.matchAll(/(\d{1,2}(?:\.\d)?)\s*\+?\s*years/gi)].map(m => parseFloat(m[1]))));
      if (claim >= min) { r.status = 'met'; r.evidence = `CV states ${claim}+ years in ${terms.slice(0, 4).join(', ')}.`; return r; }
      // 2) otherwise count only roles whose own text mentions the domain
      const rel = relevantYears(parsed, text, terms);
      if (rel == null) { const ok = hasDomain(text, terms); r.status = ok ? 'met' : 'not_met'; r.evidence = ok ? `${years} years found; role-level relevance could not be checked.` : `${years} years found, but nothing in the CV relates to ${terms.slice(0, 4).join(', ')}.`; return r; }
      r.status = rel >= min ? 'met' : 'not_met';
      r.evidence = `${rel} of ${years} years are in roles that mention ${terms.slice(0, 4).join(', ')} (requires ${min}+).`; return r;
    }
    const lvl = eduLevel(req);
    if (lvl && /(degree|bachelor|master|phd|diploma|b\.?sc|m\.?sc|mba)/i.test(req)) {
      const cl = Math.max(0, ...parsed.education.map(eduLevel));
      if (cl) {
        const okLevel = parsed.education.filter(e => eduLevel(e) >= lvl);
        if (!okLevel.length) { r.status = 'not_met'; r.evidence = parsed.education.find(e => eduLevel(e) === cl) || ''; return r; }
        const field = reqField(req), related = REL_RE.test(req);
        const scored = okLevel.map(e => ({ e, v: seFieldVerdict(field, related, e) })).sort((a, b) => BEST[b.v] - BEST[a.v])[0];
        r.status = scored.v; r.evidence = scored.e + (scored.v === 'met' || !field ? '' : ` (required field: ${field}${related ? ' or related' : ''})`); return r;
      }
    }
    const rt = [...new Set(stemToks(req))]; if (!rt.length) return r;
    // named tools in the requirement (AWS, Azure, Terraform): a unit that names one is never "no evidence"
    const named = [...new Set([...req.matchAll(/\b[A-Z][A-Za-z0-9+#]{2,}\b/g)].filter(m => m.index > 0).flatMap(m => stemToks(m[0])))];
    let best = 0, bu = '', namedHit = '';
    parsed.units.forEach(u => { const us = new Set(stemToks(u)); let i = 0; rt.forEach(w => { if (us.has(w)) i++; }); const f = i / rt.length; if (f > best) { best = f; bu = u; } if (!namedHit && named.some(w => us.has(w))) namedHit = u; });
    r.status = best >= 0.5 ? 'met' : (best >= 0.25 || namedHit) ? 'unclear' : 'not_met';
    r.evidence = best >= 0.25 ? bu.slice(0, 140) : namedHit ? namedHit.slice(0, 140) : 'No supporting statement found in CV.';
    return r;
  });
}

// ---- Local screening: every number is derived from the CV text ----
function localAnalyze(jobTitle, jdText, cvs, ctx) {
  const candidates = cvs.map(cv => {
    const text = cv.text || '';
    const segs = text.split(/\n|\|/).map(s => s.trim()).filter(Boolean);
    const parsed = { units: splitUnits(text), education: extractEducation(text), workHistory: extractWorkHistory(text) };
    const name = extractName(cv, segs);
    const titleRe2 = /(engineer|architect|manager|director|lead|consultant|analyst|developer|specialist|officer|head|vp|president|designer|scientist|accountant|administrator|executive|advisor|chief|technologist|principal)/i;
    const titleSeg = segs.slice(0, 20).find(x => x !== name && x.length < 80 && x.split(/\s+/).length <= 9 && titleRe2.test(x) && !eduLevel(x));
    const explicit = [...text.matchAll(/(\d{1,2}(?:\.\d)?)\s*\+?\s*years/gi)].map(m => parseFloat(m[1])).filter(n => n > 0 && n < 45);
    let years = explicit.length ? Math.max(...explicit) : tenureSpan(parsed.workHistory);
    const dims = scoreDimsLocal(text, ctx, parsed);
    const w = getWeights(); let num = 0, den = 0;
    dims.forEach((d, i) => { if (d.score != null) { num += d.score * w[i]; den += w[i]; } });
    const alignment = den ? num / den : 0;
    const yearsKnown = years > 0 && ctx.tMin != null;
    const expFit = !yearsKnown ? 60 : years >= ctx.tMin ? (years <= ctx.tMax + 3 ? 100 : Math.max(60, 100 - (years - ctx.tMax - 3) * 4)) : Math.max(20, 100 - (ctx.tMin - years) * 15);
    const fit = den ? clamp(Math.round(0.75 * alignment + 0.25 * expFit), 10, 96) : 10;
    const status = fit >= 90 ? 'Optimal Fit' : fit >= 50 ? 'Eligible' : 'Ineligible';
    const strong = dims.map((d, i) => ({ d, i })).filter(x => x.d.score != null && x.d.score >= 70).sort((a, b) => b.d.score - a.d.score).slice(0, 3);
    const weak = dims.map((d, i) => ({ d, i })).filter(x => x.d.score == null || x.d.score < 50);
    const hits = ctx.terms.filter(t => text.toLowerCase().includes(t));
    const strengths = strong.map(x => `${DIMENSIONS[x.i].label} (${x.d.score}/100): ${x.d.evidence[0] || 'evidence in CV'}`);
    const gaps = [...weak.map(x => `${DIMENSIONS[x.i].label}: ${x.d.score == null ? 'insufficient evidence in CV' : 'weak evidence (' + x.d.score + '/100)'}`), ...ctx.terms.filter(t => !text.toLowerCase().includes(t)).slice(0, 3).map(t => `No evidence of “${t}” in CV`)].slice(0, 5);
    const expTxt = yearsKnown ? `${years} yrs vs ${ctx.tMin}${ctx.tMax !== ctx.tMin + 4 ? '–' + ctx.tMax : '+'} yrs targeted` : 'years of experience not stated';
    const rationale = `${status} based on the ${fit}% overall JD match score (${fit >= 90 ? '90%+ Optimal Fit threshold' : fit >= 50 ? '50–89% Eligible range' : 'below 50% Ineligible threshold'}). Weighted competency alignment: ${Math.round(alignment)}/100; ${expTxt}.`;
    return {
      cv, name, currentRoleTitle: titleSeg || jobTitle, yearsExperience: years, overallFitScore: fit, qualificationStatus: status,
      dims, coreCompetencies: hits.slice(0, 5).map(titleCase),
      demonstratedResponsibilities: parsed.units.filter(u => /^(led|lead|managed|built|designed|developed|delivered|architected|implemented|drove|launched|owned|created|directed|oversaw|reduced|increased|improved|deployed|migrated|engineered|established|negotiated|coordinated|presented|mentored|spearheaded|executed|optimi[sz]ed|automated)\b/i.test(u) && u.length > 25 && u.length < 200).slice(0, 4),
      education: parsed.education, workHistory: parsed.workHistory, qualificationRationale: rationale, qualificationAnalysisNote: rationale,
      strengths, gaps, scoreNote: `Match score = 75% weighted competency alignment (${Math.round(alignment)}) + 25% experience fit (${Math.round(expFit)}).`,
      mandatoryChecks: checkMandatoryLocal(ctx, text, parsed, years)
    };
  });
  return { roleTitle: jobTitle, jdCoreCompetencies: ctx.terms.slice(0, 6).map(titleCase), jdKeyResponsibilities: ctx.responsibilities.slice(0, 5), mandatoryRequirements: ctx.mandatory, candidates };
}

// ---- Normalise ANY result (AI or local) into the one candidate shape used by every module ----
function normalizeResult(p, cvs, jobTitle, engine, ctx) {
  const strs = a => (Array.isArray(a) ? a.filter(Boolean).map(String) : []);
  const used = new Set();
  const candidates = (p.candidates || []).map((c, i) => {
    const cv = c.cv || (c.fileName ? (cvs.find(x => x.fileName === c.fileName && !used.has(x.id)) || cvs[i]) : cvs[i]) || null;
    const text = cv ? cv.text : '';
    // dimension scores: AI ratings (per dimension) else deterministic local scoring from the CV text
    let local = null;
    const localDims = () => local || (local = scoreDimsLocal(text, ctx || buildJDContext(jobTitle, ''), { units: splitUnits(text), education: extractEducation(text), workHistory: extractWorkHistory(text) }));
    const dims = DIMENSIONS.map((D, k) => {
      if (Array.isArray(c.dims) && c.dims[k]) return c.dims[k];
      const ai = c.dimensionScores && c.dimensionScores[D.key];
      if (ai && typeof ai === 'object' && ('score' in ai)) {
        const sc = ai.score == null || !Number.isFinite(Number(ai.score)) ? null : clamp(Math.round(Number(ai.score)));
        return { key: D.key, score: sc, coverage: clamp(Math.round(Number(ai.coverage) || 0)), evidence: strs(ai.evidence).slice(0, 3), source: 'ai' };
      }
      return localDims()[k];
    });
    const fitScore = clamp(Math.round(Number(c.overallFitScore) || 0));
    const status = fitScore >= 90 ? 'Optimal Fit' : fitScore >= 50 ? 'Eligible' : 'Ineligible';
    const rationale = c.qualificationRationale || c.qualificationAnalysisNote || '';
    let id = cv ? cv.id : 'C-' + hashStr(String(c.name || i));
    while (used.has(id)) id += 'x'; used.add(id);
    const checks = Array.isArray(c.mandatoryChecks) ? c.mandatoryChecks.filter(m => m && m.requirement).map(m => ({ requirement: String(m.requirement), status: ['met', 'not_met', 'unclear'].includes(m.status) ? m.status : 'unclear', evidence: String(m.evidence || '') })) : [];
    return {
      id, _i: i, name: String(c.name || '').trim() || (cv ? extractName(cv, text.split(/\n|\|/).map(x => x.trim()).filter(Boolean)) : 'Candidate ' + (i + 1)),
      fileName: cv ? cv.fileName : (c.fileName || ''), currentRoleTitle: c.currentRoleTitle || '—',
      candidateProfile: c.candidateProfile && typeof c.candidateProfile === 'object' ? c.candidateProfile : null,
      yearsExperience: Number(c.yearsExperience) || 0, overallFitScore: fitScore, qualificationStatus: status,
      dims, coreCompetencies: strs(c.coreCompetencies), demonstratedResponsibilities: strs(c.demonstratedResponsibilities),
      education: strs(c.education), workHistory: Array.isArray(c.workHistory) ? c.workHistory.filter(w => w && typeof w === 'object') : [],
      qualificationRationale: rationale, qualificationAnalysisNote: c.qualificationAnalysisNote || rationale, bestFitRationale: c.bestFitRationale || '',
      strengths: strs(c.strengths), gaps: strs(c.gaps), scoreNote: c.scoreNote || '', mandatoryChecks: checks
    };
  });

  // eligibility first: fewer unmet mandatory requirements always outranks a higher raw score
  candidates.sort((a, b) => mandatorySummary(a).unmet - mandatorySummary(b).unmet || b.overallFitScore - a.overallFitScore || a._i - b._i);
  candidates.forEach(c => validateCandidate(c, cvs.find(x => x.id === c.id) || null));
  const seen = {}; candidates.forEach(c => { const k = c.name.toLowerCase(); seen[k] = (seen[k] || 0) + 1; if (seen[k] > 1) c.name += ` (${seen[k]})`; });
  candidates.forEach((c, i) => { c.rank = i + 1; delete c._i; });
  buildRankings(candidates);
  const top = candidates[0];
  if (top && top.qualificationStatus === 'Optimal Fit' && !top.bestFitRationale) top.bestFitRationale = [top.ranking.strongText, top.ranking.compare[0]].filter(Boolean).join(' ');
  const mandatory = strs(p.mandatoryRequirements).length ? strs(p.mandatoryRequirements) : (ctx ? ctx.mandatory : []);
  let summary = p.executiveSummary || '';
  if (!summary && top) summary = `${top.name} is ranked #1 of ${candidates.length} (${top.overallFitScore}% match, ${top.qualificationStatus}). ${top.ranking.compare[0] || ''}`.trim();
  if (engine === 'local') summary += ' (Local keyword engine, not AI: scores are derived from CV text and may miss context.)';
  return { roleTitle: p.roleTitle || jobTitle, jobId: state.jobId, executiveSummary: summary, jdCoreCompetencies: strs(p.jdCoreCompetencies), jdKeyResponsibilities: strs(p.jdKeyResponsibilities), mandatoryRequirements: mandatory, candidates, engine };
}

// ---- Ranking rationale: deterministic, comparative, evidence-linked ----
function buildRankings(list) {
  const n = list.length;
  const why = (a, b) => {
    const parts = [];
    const d = a.overallFitScore - b.overallFitScore, ua = mandatorySummary(a).unmet, ub = mandatorySummary(b).unmet;
    if (ua < ub) parts.push(`fewer unmet mandatory requirements (${ua} vs ${ub})`);
    parts.push(d < 0 ? `${-d}-point lower raw JD match (${a.overallFitScore}% vs ${b.overallFitScore}%), outweighed by the mandatory requirements` : d > 0 ? `${d}-point higher JD match (${a.overallFitScore}% vs ${b.overallFitScore}%)` : `equal JD match (${a.overallFitScore}%), ordered by screening sequence`);
    const lead = DIMENSIONS.map((D, k) => ({ D, diff: (a.dims[k].score ?? 0) - (b.dims[k].score ?? 0), both: a.dims[k].score != null && b.dims[k].score != null })).filter(x => x.both && x.diff >= 8).sort((x, y) => y.diff - x.diff).slice(0, 2);
    if (lead.length) parts.push(`stronger on ${lead.map(x => `${x.D.label} (+${x.diff})`).join(' and ')}`);
    return parts.join('; ') + '.';
  };
  list.forEach((c, i) => {
    const sc = c.dims.map((d, k) => ({ l: DIMENSIONS[k].label, s: d.score })).filter(x => x.s != null);
    const strong = [...sc].sort((a, b) => b.s - a.s).filter(x => x.s >= 70).slice(0, 3);
    const weak = [...sc].sort((a, b) => a.s - b.s).filter(x => x.s < 60).slice(0, 3);
    const unknown = c.dims.map((d, k) => d.score == null ? DIMENSIONS[k].label : null).filter(Boolean);
    const fmt = a => a.map(x => `${x.l} (${x.s}/100)`).join(', ');
    const avg = simpleAverage(c);
    const reasons = [`Overall JD match ${c.overallFitScore}%${avg != null ? `; average across scored competencies ${avg}/100` : ''}.`];
    if (c.scoreNote) reasons.push(c.scoreNote);
    if (strong.length) reasons.push('Strongest on: ' + fmt(strong) + '.');
    if (weak.length) reasons.push('Weakest on: ' + fmt(weak) + '.');
    if (unknown.length) reasons.push('Not enough evidence to score: ' + unknown.join(', ') + ' (excluded, not treated as zero).');
    reasons.push(c.qualificationStatus === 'Optimal Fit'
      ? 'Optimal Fit: overall JD match is 90% or higher.'
      : c.qualificationStatus === 'Eligible'
        ? 'Eligible: overall JD match is between 50% and 89%.'
        : 'Ineligible: overall JD match is below 50%.');
    const compare = [];
    if (i > 0) compare.push(`Ranked below #${i} ${list[i - 1].name}: ${why(list[i - 1], c)}`);
    if (i < n - 1) compare.push(`${i === 0 ? 'Ranked #1, ahead of' : 'Ranked above'} #${i + 2} ${list[i + 1].name}: ${why(c, list[i + 1])}`);
    c.ranking = { headline: `#${c.rank} of ${n}: ${c.overallFitScore}% match, ${c.qualificationStatus}`, reasons, compare, strongText: strong.length ? `Strongest on ${fmt(strong)}.` : '', strengths: c.strengths, gaps: c.gaps };
  });
}

// ---- Mandatory requirements (engine result + recruiter confirmation) ----
const reviewKey = (cid) => `review:${state.jobId}:${cid}`;
const getReview = cid => Store.get(reviewKey(cid), { decision: '', notes: '', overrides: {} });
function mandatorySummary(c) {
  const rv = getReview(c.id);
  let met = 0, unmet = 0, unclear = 0;
  c.mandatoryChecks.forEach((m, i) => {
    const o = rv.overrides && rv.overrides[i];
    const s = o === 'confirmed' ? 'met' : o === 'not_met' ? 'not_met' : m.status;
    if (s === 'met') met++; else if (s === 'not_met') unmet++; else unclear++;
  });
  return { met, unmet, unclear, total: c.mandatoryChecks.length };
}
