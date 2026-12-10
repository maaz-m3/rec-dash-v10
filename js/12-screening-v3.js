// =========================================================================
// TALENTLENS: SCREENING ENGINE v3 (recruiter-style evidence scoring + comparative ranking)
// Maps onto the existing five dimensions so charts/weights keep working.
// =========================================================================
const APEX_RE = /\b(chairman|chairperson|chief executive|ceo|president|director general|\bdg\b|secretary|registrar|vice[- ]chancellor|commissioner|managing director|controller of examinations|executive director|rector)\b/i;
const DIRECTOR_RE = /\b(director|head\b|vice president|\bvp\b|general manager|\bgm\b|dean|controller|principal|chief|partner|additional secretary|joint secretary)\b/i;
const MIDSENIOR_RE = /\b(deputy|assistant director|joint director|senior manager|associate director|deputy director|senior)\b/i;
const roleLevel = t => APEX_RE.test(t) ? 100 : (/\b(deputy|assistant|joint|associate)\b/i.test(t) && /director|secretary|commissioner|manager/i.test(t)) ? 60 : DIRECTOR_RE.test(t) ? 80 : MIDSENIOR_RE.test(t) && /manag|director|officer|secretary/i.test(t) ? 60 : /manager|lead\b|coordinator|superintendent|in-?charge/i.test(t) ? 40 : 20;
const QUANT_RE = /\b\d[\d,.]*\s*(?:%|percent|k\b|m\b|million|billion|bn|crore|lakh|pkr|usd|rs\.?|staff|employees|candidates|students|institut\w+|centres?|centers?|districts?|programmes?|projects?|trainees|graduates|members|offices|schools|colleges|examinations?|certificates?)/gi;
const ACH_RE = /\b(established|reformed|introduced|digiti[sz]ed|launched|reduced|increased|automated|implemented|accredited|restructured|institutionali[sz]ed|transformed|designed|developed|secured|negotiated|expanded|streamlined|strengthened|standardi[sz]ed)\b/gi;
const RESP_STOP = new Set('ensure develop maintain lead oversee drive build strengthen across with their within and the for provincial'.split(' '));
function jdResponsibilities(jd, ctx) {
  const raw = String(jd || '').split('\n').map(s => s.replace(/^[\s•\-–*·\d.)]+/, '').trim()).filter(Boolean);
  const a = raw.findIndex(l => l.length < 50 && /responsibilit|duties|key (role|tasks)/i.test(l));
  let out = [];
  if (a >= 0) for (let i = a + 1; i < raw.length && !(raw[i].length < 50 && /qualif|requirement|experience|eligib/i.test(raw[i])); i++) if (raw[i].length > 20) out.push(raw[i]);
  return out.length ? out.slice(0, 10) : ((ctx && ctx.responsibilities) || []).slice(0, 8);
}
const secWeight = (sec, core) => core.has(sec) ? 1 : ['assessment', 'skills', 'education'].includes(sec) ? 0.75 : PUBLICISH.has(sec) ? 0.5 : 0;
function coreSectors(crit) {
  const s = new Set(); (crit || []).forEach(k => (k.terms || []).forEach(t => { if (/educat|school|universit|teach/i.test(t)) s.add('education'); if (/skill|tvet|vocation|train/i.test(t)) s.add('skills'); if (/assess|examin|certif|qualif|accredit/i.test(t)) s.add('assessment'); if (/govern|public|polic/i.test(t)) s.add('government'); })); return s.size ? s : new Set(['education', 'skills', 'assessment']);
}
function screenCandidate(c, crit, tags, jd, ctx, checks, text) {
  if (!tags.length) return null;
  const now = new Date(), nowIdx = now.getFullYear() * 12 + now.getMonth(), core = coreSectors(crit);
  const dcrit = crit.find(k => k.kind === 'years' && k.terms.length) || { terms: [], senior: false, orgCond: false }, scrit = crit.find(k => k.kind === 'years' && k.senior);
  const needDom = (dcrit.min || (ctx && ctx.tMin) || 8), needSen = (scrit && scrit.min) || 5;
  let wMonths = 0, rawDom = 0; const domIv = [];
  tags.forEach(t => {
    const r = classifyRole(t, dcrit), w = r.v === 'yes' ? Math.max(0.5, secWeight(t.org.sector, core)) : r.v === 'maybe' ? 0.3 : 0;
    if (!w || !t.e.iv) return;
    const age = (nowIdx - t.e.iv.end) / 12, rec = age <= 3 ? 1 : age <= 8 ? 0.85 : age <= 15 ? 0.65 : 0.45;
    wMonths += t.e.months * w * rec; if (r.v === 'yes') { rawDom += t.e.months; domIv.push(t.e.iv); }
  });
  const domYears = wMonths / 12, domMerged = mergeIntervals(domIv).months / 12;
  const sDomain = clamp(Math.round(100 * domYears / (needDom * 1.2)), 0, 100);
  // seniority: peak level reached + years actually spent at senior level
  const lv = tags.map(t => ({ t, l: roleLevel(t.e.roleTitle) })).sort((a, b) => b.l - a.l || (b.t.e.months || 0) - (a.t.e.months || 0));
  const peak = lv[0], seniorIv = tags.filter(t => roleLevel(t.e.roleTitle) >= 80 && t.e.iv).map(t => t.e.iv), seniorYears = mergeIntervals(seniorIv).months / 12;
  const target = APEX_RE.test((ctx && ctx.jobTitle) || jd.slice(0, 160)) ? 100 : 80, sLead = clamp(Math.round(0.55 * Math.min(100, peak.l / target * 100) + 0.45 * 100 * Math.min(1, seniorYears / needSen)), 0, 100);
  // delivery: quantified scope/outcomes in domain-relevant roles + trajectory & stability
  let quant = 0, ach = 0; const quantEx = [];
  tags.forEach(t => { const b = `${t.e.keySummary || ''} ${(t.e.responsibilities || []).join(' ')}`, q = b.match(QUANT_RE) || [], a = b.match(ACH_RE) || []; quant += q.length; ach += a.length; if (q[0] && quantEx.length < 2) quantEx.push(q[0].trim()); });
  const dated = tags.filter(t => t.e.iv).sort((a, b) => a.e.iv.start - b.e.iv.start), avgTen = dated.length ? dated.reduce((s, t) => s + t.e.months, 0) / dated.length / 12 : 0;
  const short = dated.filter(t => t.e.months < 12).length, promoted = dated.length > 1 && roleLevel(dated[dated.length - 1].e.roleTitle) > roleLevel(dated[0].e.roleTitle);
  const sDeliv = clamp(Math.round(25 + Math.min(6, quant) * 7 + Math.min(6, ach) * 4 + (promoted ? 10 : 0) + (avgTen >= 3 ? 8 : 0) - (dated.length >= 3 && short / dated.length >= 0.4 ? 15 : 0)), 0, 100);
  // responsibility coverage matrix (semantic, local)
  const resp = jdResponsibilities(jd, ctx), mx = semanticCoverage(tags, resp, dcrit, ctx.idf || (() => 1), text), covered = mx.covered, missed = mx.missed, nR = mx.n, sResp = mx.score;
  // qualification
  const dg = checks.find(m => /degree|master|bachelor|ph\.?d|mba/i.test(m.requirement)), recs = (c.extra && c.extra.educationDetail) || [], topLvl = Math.max(0, ...recs.filter(r => r.type === 'degree' && r.status !== 'In progress').map(r => r.level)), certs = recs.filter(r => r.type === 'professional' || r.type === 'certification').length;
  const sQual = clamp((dg ? (dg.status === 'met' ? 85 : dg.status === 'unclear' ? 55 : 20) : (topLvl >= 4 ? 90 : topLvl === 3 ? 80 : topLvl === 2 ? 60 : 40)) + (topLvl >= 4 ? 8 : 0) + Math.min(5, certs * 2), 0, 100);
  const peakTxt = `${peak.t.e.roleTitle || 'role'} at ${peak.t.e.companyName || 'employer'}`;
  const dims = [
    { key: 'domain', score: sDomain, evidence: [`${domYears.toFixed(1)} sector-and-recency weighted yrs in the JD's domain (${domMerged.toFixed(1)} raw, JD needs ${needDom})`, ...dated.slice(-2).map(t => `${t.e.roleTitle} at ${t.e.companyName}: ${SECTOR_LABEL[t.org.sector]}`)] },
    { key: 'responsibility', score: sResp, evidence: nR ? [`Covers ${covered.length} of ${nR} JD responsibilities`, missed[0] ? `No evidence for: ${missed.slice(0, 2).join('; ')}` : 'All key responsibilities evidenced'] : [] },
    { key: 'leadership', score: sLead, evidence: [`Peak level: ${peakTxt}`, `${seniorYears.toFixed(1)} yrs at director-level or above (JD needs ${needSen})`] },
    { key: 'delivery', score: sDeliv, evidence: [`${quant} quantified scale/outcome statements, ${ach} achievement verbs`, promoted ? 'Clear upward progression' : 'No visible promotion path', avgTen ? `Average tenure ${avgTen.toFixed(1)} yrs` : ''].filter(Boolean) },
    { key: 'qualification', score: sQual, evidence: [dg ? dg.evidence.slice(0, 130) : `Highest degree level ${topLvl}`, certs ? `${certs} professional certification(s)` : ''].filter(Boolean) }
  ].map(d => ({ ...d, coverage: 100, source: 'screen-v3' }));
  const w = getWeights(); let num = 0, den = 0; dims.forEach((d, i) => { if (d.score != null) { num += d.score * w[i]; den += w[i]; } });
  return { dims, fit: den ? Math.round(num / den) : 0, domYears, domMerged, seniorYears, peak: peakTxt, peakLevel: peak.l, covered, missed, matrix: mx.matrix, quant, short, nRoles: dated.length };
}
// compare a candidate against the next one with concrete numbers
function pairText(a, b) {
  const A = a.screen, B = b.screen; if (!A || !B) return null; const out = [];
  const L = [['domain-depth', A.domYears - B.domYears, 'weighted yrs'], ['senior-leadership', A.seniorYears - B.seniorYears, 'yrs']];
  L.forEach(([n, d, u]) => { if (Math.abs(d) >= 1) out.push(`${d > 0 ? 'leads' : 'trails'} on ${n} (${Math.abs(d).toFixed(1)} ${u} ${d > 0 ? 'more' : 'less'})`); });
  if (A.peakLevel !== B.peakLevel) out.push(A.peakLevel > B.peakLevel ? `held a higher peak role (${A.peak})` : `peak role is lower (${A.peak} vs ${B.peak})`);
  const cd = A.covered.length - B.covered.length; if (cd) out.push(`${cd > 0 ? 'covers' : 'misses'} ${Math.abs(cd)} more JD responsibilit${Math.abs(cd) > 1 ? 'ies' : 'y'}`);
  return out.length ? out.join('; ') : null;
}
