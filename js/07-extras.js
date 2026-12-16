// =========================================================================
// TALENTLENS: EXTRAS (isolated additions; they only READ existing candidate data and never touch scoring)
//   age extraction/estimation, employment analytics, education/contact parsing, eligibility (manual vs automated)
// =========================================================================
const MONTH_IDX = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
state.ageCrit = Store.get('ageCrit', { enabled: false, min: null, max: null });

// ---------- Dates & employment ----------
function parseTenure(tenure) {
  const t = String(tenure || ''), toks = [];
  const re = /(?:(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s+)?((?:19|20)\d{2})/gi; let m;
  while ((m = re.exec(t)) && toks.length < 2) toks.push({ y: +m[2], m: m[1] ? MONTH_IDX[m[1].toLowerCase().slice(0, 3)] : null });
  return { start: toks[0] || null, end: toks[1] || null, present: /\b(present|current|now|ongoing|till date|to date)\b/i.test(t) };
}
// Half-open month interval [start, end). Unknown months are set to July so a year-only range equals its year difference.
function entryInterval(w, now) {
  const p = parseTenure(w.tenure), nowIdx = now.getFullYear() * 12 + now.getMonth();
  if (!p.start) return { ok: false, flags: ['No dates found: excluded from experience'] };
  const e = p.end || (p.present ? { y: now.getFullYear(), m: now.getMonth(), cur: true } : null);
  if (!e) return { ok: false, flags: ['No end date: excluded from experience'] };
  const s = p.start, sIdx = s.y * 12 + (s.m ?? 6), eIdx = e.cur ? nowIdx : e.y * 12 + (e.m ?? 6);
  if (s.m == null && e.m == null && !e.cur && s.y === e.y) return { ok: false, flags: ['Same-year range: duration ambiguous, excluded from experience'] };
  if (eIdx < sIdx) return { ok: false, flags: ['End date is before start date: excluded'] };
  const precise = s.m != null && (e.m != null || e.cur);
  const start = sIdx, end = eIdx + (precise ? 1 : 0);
  return { ok: true, start, end, months: end - start, estimated: !precise, flags: precise ? [] : ['Estimated from year-only dates'], present: !!e.cur };
}
function mergeIntervals(list) {
  const s = list.filter(Boolean).map(i => [i.start, i.end]).sort((a, b) => a[0] - b[0]), out = []; let overlaps = 0;
  s.forEach(([a, b]) => { const last = out[out.length - 1]; if (last && a < last[1]) { overlaps++; last[1] = Math.max(last[1], b); } else if (last && a === last[1]) last[1] = b; else out.push([a, b]); });
  return { merged: out, overlaps, months: out.reduce((t, [a, b]) => t + (b - a), 0) };
}
const monthLabel = idx => { const y = Math.floor(idx / 12), m = idx % 12; return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m] + ' ' + y; };
function fmtDur(months, est) { if (months == null) return 'Not Available'; let y = Math.floor(months / 12), m = Math.round(months % 12); if (m === 12) { y++; m = 0; } const s = [y ? `${y} year${y > 1 ? 's' : ''}` : '', m ? `${m} month${m > 1 ? 's' : ''}` : ''].filter(Boolean).join(' ') || '< 1 month'; return (est ? '~' : '') + s; }
function seniorityRank(t) {
  t = String(t || '').toLowerCase();
  if (/vice president|\bvp\b|head of|\bhead\b|director/.test(t)) return 6;
  if (/chief|\bc[etfio]o\b|managing director|founder|\bpresident\b|partner/.test(t)) return 7;
  if (/principal|manager|\blead\b|architect/.test(t)) return 5;
  if (/senior|\bsr\b/.test(t)) return 4;
  if (/associate|analyst|engineer|developer|consultant|officer|specialist|executive|accountant|administrator/.test(t)) return 3;
  if (/junior|\bjr\b|assistant|trainee|intern/.test(t)) return 1;
  return 2;
}
const ACTION_RE = /\b(\d+(\.\d+)?\s*(%|percent|million|billion|m\b|k\b|x\b)|(pkr|usd|rs\.?|\$)\s?\d|\d+\s*\+?\s*(clients|projects|users|engineers|people|staff|workloads|services|sites|branches)|saved|reduced|increased|improved|achieved|awarded|launched|won)\b/i;

// Responsibilities / achievements per role, read from the existing extracted CV text (the parser itself is untouched).
function roleBlocks(text, entries) {
  const lines = text.split('\n').map(s => s.trim()), norm = s => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const nl = lines.map(norm), pos = entries.map(e => {
    const ys = String(e.tenure || '').match(/(?:19|20)\d{2}/g) || []; if (!ys.length) return -1;
    const cn = norm(e.companyName), rn = norm(e.roleTitle); let first = -1;
    for (let i = 0; i < lines.length; i++) {
      if (!ys.every(y => lines[i].includes(y))) continue; if (first < 0) first = i;
      const near = nl.slice(Math.max(0, i - 2), i + 3).join(' '); if ((cn && near.includes(cn)) || (rn && near.includes(rn))) return i;
    } return first;
  });
  return entries.map((e, k) => {
    const hit = pos[k]; if (hit < 0) return { responsibilities: [], achievements: [] };
    const nexts = pos.filter(p => p > hit).sort((a, b) => a - b), end = nexts.length ? nexts[0] : lines.length;
    let stop = end; for (let i = hit + 1; i < end; i++) if (lines[i].length < 45 && END_HEAD_RE.test(headNorm(lines[i]))) { stop = i; break; }
    const own = [norm(e.roleTitle), norm(e.companyName)].filter(Boolean);
    const other = entries.filter((_, j) => j !== k).flatMap(o => [norm(o.roleTitle), norm(o.companyName)]).filter(Boolean);
    const body = lines.slice(hit + 1, stop).map(cleanLine).filter(l => l.length > 14).filter(l => { const n = norm(l); return !own.some(o => n === o || (n.includes(o) && n.length < o.length + 24)) && !other.some(o => n === o || (n.includes(o) && n.length < o.length + 24 && !NARR_RE.test(l))); });
    return { responsibilities: body.slice(0, 8), achievements: body.filter(l => ACTION_RE.test(l)).slice(0, 4) };
  });
}
const GENERIC_TITLE = new Set(['senior', 'junior', 'lead', 'principal', 'manager', 'associate', 'assistant', 'head', 'chief', 'officer', 'executive', 'specialist', 'consultant', 'engineer', 'analyst', 'solutions', 'enterprise']);
function analyzeEmployment(c, text, ctx, now = new Date()) {
  const entries = (c.workHistory || []).map((w, i) => ({ i, roleTitle: String(w.roleTitle || ''), companyName: String(w.companyName || ''), tenure: String(w.tenure || ''), keySummary: String(w.keySummary || '') }));
  const blocks = roleBlocks(text || '', entries), flags = [];
  const jobToks = new Set(stemToks((ctx && ctx.jobTitle) || '').filter(w => !GENERIC_TITLE.has(w)));
  entries.forEach((e, k) => {
    Object.assign(e, blocks[k]); if (!e.responsibilities.length && e.keySummary) e.responsibilities = [e.keySummary];
    const iv = entryInterval(e, now); e.iv = iv.ok ? iv : null; e.months = iv.ok ? iv.months : null; e.estimated = !!iv.estimated; e.dateFlags = [...(iv.flags || [])];
    if (!e.roleTitle) e.dateFlags.push('Job title not extracted'); if (!e.companyName) e.dateFlags.push('Employer not extracted');
    const blob = `${e.roleTitle} ${e.companyName} ${e.responsibilities.join(' ')}`.toLowerCase();
    const hits = ctx && ctx.terms ? ctx.terms.filter(t => blob.includes(t)).length : 0;
    const titleHit = stemToks(e.roleTitle).some(w => jobToks.has(w));
    e.relevant = hits >= 2 || titleHit; e.relevanceHits = hits;
  });
  const valid = entries.filter(e => e.iv), total = mergeIntervals(valid.map(e => e.iv)), rel = mergeIntervals(valid.filter(e => e.relevant).map(e => e.iv));
  const gaps = []; total.merged.forEach(([a, b], k) => { const nx = total.merged[k + 1]; if (nx && nx[0] - b >= 3) gaps.push({ from: monthLabel(b), to: monthLabel(nx[0]), months: nx[0] - b }); });
  const undated = entries.filter(e => !e.iv);
  if (undated.length) flags.push(`${undated.length} role(s) have missing or ambiguous dates and are excluded from the experience total.`);
  if (valid.some(e => e.estimated)) flags.push('Some durations are estimated from year-only dates (months assumed mid-year).');
  if (total.overlaps) flags.push(`${total.overlaps} overlapping period(s) were counted once, not added together.`);
  if (gaps.length) flags.push(`${gaps.length} employment gap(s) of 3+ months detected.`);
  const stated = Number(c.yearsExperience) || 0, calc = total.months / 12;
  if (stated && valid.length && Math.abs(stated - calc) > 2) flags.push(`CV states ${stated} yrs of experience, but dated roles add up to ${calc.toFixed(1)} yrs.`);
  if (!entries.length) flags.push('No employment history could be extracted.');
  const chron = [...valid].sort((a, b) => a.iv.start - b.iv.start), promotions = [];
  chron.forEach((e, k) => { const nx = chron[k + 1]; if (nx && e.companyName && nx.companyName && e.companyName.toLowerCase() === nx.companyName.toLowerCase() && seniorityRank(nx.roleTitle) > seniorityRank(e.roleTitle)) promotions.push(`${e.roleTitle} → ${nx.roleTitle} at ${e.companyName}`); });
  let summary = 'Not enough dated roles to assess career progression.';
  if (chron.length >= 2) { const a = chron[0], z = chron[chron.length - 1], ra = seniorityRank(a.roleTitle), rz = seniorityRank(z.roleTitle); summary = rz > ra ? `Progressed from ${a.roleTitle || 'earlier role'} to ${z.roleTitle || 'latest role'}.` : rz === ra ? 'No clear change in seniority across roles.' : 'Most recent role appears less senior than the earliest role.'; }
  const display = [...entries].sort((a, b) => (b.iv ? b.iv.start : -1) - (a.iv ? a.iv.start : -1));
  const cur = display.find(e => e.iv && e.iv.present) || display[0] || null;
  const norm0 = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), employerNames = [...new Set(entries.map(e => norm0(e.companyName)).filter(Boolean))], curName = cur && cur.companyName ? norm0(cur.companyName) : '';
  return { employerCount: employerNames.length, previousEmployerCount: employerNames.filter(n => n !== curName).length, entries: display, totalMonths: total.merged.length ? total.months : null, relevantMonths: valid.length ? rel.months : null, totalEstimated: valid.some(e => e.estimated), overlaps: total.overlaps, gaps, flags, promotions, progression: summary, stated, current: cur ? { title: cur.roleTitle, employer: cur.companyName } : null, firstStart: chron.length ? chron[0].iv.start : null, span: valid.length ? { start: Math.min(...valid.map(e => e.iv.start)), end: Math.max(...valid.map(e => e.iv.end)) } : null };
}

// ---------- Education & contact ----------

const LEVEL_NAME = { 0: 'Not detected', 1: 'Diploma', 2: "Bachelor's", 3: "Master's / MBA", 4: 'Doctorate' };
const highestLevel = ed => Math.max(0, ...ed.filter(e => !e.isCert).map(e => e.level));
function extractContact(text) {
  const segs = text.split(/\n|\|/).map(s => s.trim()).filter(Boolean);
  const email = (text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/) || [])[0] || null;
  const phone = (text.match(/\+?\d[\d\s\-()]{8,18}\d/g) || []).find(p => { const d = p.replace(/\D/g, ''); return d.length >= 9 && d.length <= 14 && !/(19|20)\d{2}\s*[-–]\s*(19|20)\d{2}/.test(p); }) || null;
  const linkedin = (text.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/[^\s|,]+/i) || [])[0] || null;
  const location = (segs.slice(0, 15).find(s => /\b(Karachi|Lahore|Islamabad|Rawalpindi|Faisalabad|Peshawar|Quetta|Multan|Dubai|Abu Dhabi|Riyadh|Doha|London|New York)\b/.test(s) && s.length < 60 && !/@/.test(s)) || '').trim() || null;
  return { email, phone: phone && phone.trim(), linkedin, location };
}

// ---------- Age: stated vs estimated vs unavailable (never presented as exact fact when inferred) ----------



function ageCheck(a, crit) {
  if (!crit || !crit.enabled || (crit.min == null && crit.max == null)) return { state: 'not_applied', label: 'Age criterion not applied', needsVerification: false };
  if (!a || a.status === 'unavailable') return { state: 'unverified', label: 'Age Not Verified', needsVerification: true };
  // Age is sensitive personal data in recruitment. Never use stated or inferred age to rank, score, or automatically mark a candidate ineligible.
  if (a.status === 'stated') return { state: 'informational', label: 'Age is stated in the CV; not used in screening or eligibility', needsVerification: true };
  return { state: 'verify', label: 'Age is unavailable or estimated; do not infer eligibility from it', needsVerification: true };
}

// ---------- Enrichment (called inside try/catch so any failure leaves the screening result untouched) ----------


// ---------- Eligibility: AI outcome, mandatory criteria, age, and recruiter decision are four separate things ----------
const eligKey = cid => `elig:${state.jobId}:${cid}`;
const getManual = cid => Store.get(eligKey(cid), null);
function mandatoryAssessment(c) {
  const m = mandatorySummary(c);
  if (!m.total) return { ...m, state: 'none', label: 'No mandatory criteria in the JD' };
  if (m.unmet) return { ...m, state: 'fail', label: `${m.unmet} of ${m.total} not met` };
  if (m.unclear) return { ...m, state: 'review', label: `${m.unclear} of ${m.total} need verification` };
  return { ...m, state: 'pass', label: `All ${m.total} met` };
}
function autoEligibility(c) {
  const ma = mandatoryAssessment(c), why = [];
  let status = 'eligible';
  // Age and inferred age are deliberately excluded from eligibility and ranking. Any lawful age-related rule must be reviewed and verified separately by an authorised human.
  const aiBacked = !!(state.analysisResult && state.analysisResult.engine === 'ai');
  if (ma.state === 'fail') { if (aiBacked) { status = 'pending'; why.push('AI flagged a mandatory requirement as not met; recruiter verification is required before any decision'); } else { status = 'pending'; why.push('Local keyword check flagged a possible mandatory gap; verify against the CV'); } }
  if (ma.state === 'review') { status = 'pending'; why.push('Mandatory criteria need verification'); }
  if (status === 'eligible') why.push(ma.state === 'none' ? 'No mandatory criteria to fail' : 'No unresolved mandatory criteria flagged; recruiter confirmation required');
  return { status, why };
}
function effectiveElig(c) {
  return shortlistEligibility(c, baseEligibility(c));
}
function baseEligibility(c) {
  const man = getManual(c.id), auto = autoEligibility(c);
  if (man && man.status) return { status: man.status, source: 'recruiter', reason: man.reason || '', at: man.at, auto };
  return { status: auto.status, source: 'automated', reason: auto.why.join('; '), auto };
}
const ELIG_LABEL = { eligible: 'Eligible', ineligible: 'Ineligible', pending: 'Pending Review' };
const ELIG_TONE = { eligible: ['bg-emerald-50 text-emerald-800 border-emerald-300', 'bg-emerald-600 text-white border-emerald-700'], ineligible: ['bg-rose-50 text-rose-800 border-rose-300', 'bg-rose-600 text-white border-rose-700'], pending: ['bg-amber-50 text-amber-800 border-amber-300', 'bg-amber-500 text-black border-amber-600'] };
function eligBadge(c) { const e = effectiveElig(c), rec = e.source === 'recruiter'; return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-bold ${ELIG_TONE[e.status][rec ? 1 : 0]}" title="${esc(rec ? 'Recruiter-confirmed' + (e.reason ? ': ' + e.reason : '') : 'Automated: ' + e.reason)}">${rec ? '✓ ' : ''}${ELIG_LABEL[e.status]} · ${rec ? 'Recruiter-confirmed' : 'Automated'}</span>`; }
function eligControl(c) {
  const man = getManual(c.id), cur = man && man.status, id = esc(c.id);
  const btn = (v, l) => `<button type="button" role="radio" aria-checked="${cur === v}" onclick="setManualElig('${id}','${v}')" class="px-3 py-1.5 text-[11px] font-bold rounded-full border transition ${cur === v ? ELIG_TONE[v][1] : 'bg-white text-pwc-slate border-pwc-line hover:border-pwc-orange'}">${l}</button>`;
  return `<div role="radiogroup" aria-label="Manual eligibility for ${esc(c.name)}" class="flex flex-wrap items-center gap-1.5">${btn('eligible', 'Eligible')}${btn('ineligible', 'Ineligible')}${btn('pending', 'Pending Review')}${cur ? `<button type="button" onclick="setManualElig('${id}','')" class="px-2.5 py-1.5 text-[11px] font-semibold text-pwc-grey underline">Clear</button>` : ''}</div>`;
}
function setManualElig(cid, status) {
  if (!candById(cid)) return;
  if (!status) { Store.del(eligKey(cid)); showToast('Manual decision cleared. The automated result is shown again.', 'info'); }
  else if (!ELIG_LABEL[status]) return;
  else { const prev = getManual(cid) || {}; Store.set(eligKey(cid), { status, reason: prev.reason || '', at: new Date().toISOString() }); }
  refreshAll();
}
function setManualReason(cid, reason) { const m = getManual(cid); if (!m) { showToast('Choose Eligible, Ineligible or Pending Review first, then add a reason.', 'warning'); return; } m.reason = String(reason || '').slice(0, 500); Store.set(eligKey(cid), m); showToast('Reason saved.', 'success'); refreshAll(); }

// ---------- Age criterion (Engagement Intake) ----------
function onAgeCritChange() {
  const en = $('ageCritEnabled').checked, mn = $('ageMin').value.trim(), mx = $('ageMax').value.trim();
  const toN = v => v === '' ? null : Number(v), min = toN(mn), max = toN(mx), msg = $('ageCritMsg');
  let err = '';
  if ((min != null && (!Number.isFinite(min) || min < 16 || min > 75)) || (max != null && (!Number.isFinite(max) || max < 16 || max > 75))) err = 'Enter ages between 16 and 75.';
  else if (min != null && max != null && min > max) err = 'Min age (not applied) cannot be above maximum age.';
  else if (en && min == null && max == null) err = 'Enter a minimum and/or maximum age to apply the criterion.';
  msg.innerText = err; msg.className = 'text-xs mt-2 ' + (err ? 'text-rose-700 font-semibold' : 'text-pwc-grey');
  if (err) { state.ageCrit = { enabled: false, min: null, max: null }; } else state.ageCrit = { enabled: en, min, max };
  Store.set('ageCrit', { enabled: en && !err, min: err ? min : min, max });
  if (!err) msg.innerText = en ? `Applied: ${min ?? 'no minimum'} to ${max ?? 'no maximum'}. Estimated ages outside the range are flagged for manual verification, not rejected.` : 'Not applied. Ages are still extracted for information.';
  refreshAll();
}
function loadAgeCritUI() { const c = state.ageCrit || {}; if (!$('ageCritEnabled')) return; if ($('gradAge')) $('gradAge').value = state.gradAge; $('ageCritEnabled').checked = !!c.enabled; $('ageMin').value = c.min ?? ''; $('ageMax').value = c.max ?? ''; }

// ---------- Cross-view refresh, search, notifications, sidebar ----------
function ageFilterKey(c) { const a = getExtra(c).age, ck = ageCheck(a, state.ageCrit); return ck.needsVerification ? 'verify' : a.status; }
function attentionCounts() {
  const l = cands(); return { pending: l.filter(c => effectiveElig(c).status === 'pending').length, ageVerify: l.filter(c => ageCheck(getExtra(c).age, state.ageCrit).needsVerification).length, dataChecks: l.filter(c => c.checks && c.checks.length).length };
}
function renderSidebarState() {
  const r = state.analysisResult, eng = $('sideEngine');
  if (eng) eng.innerText = r ? (r.engine === 'ai' ? 'AI-evaluated results' : 'Local evidence engine (AI not used)') : 'No screening run yet';
  const pr = $('profileRole'); if (pr) pr.innerText = state.role === 'admin' ? 'Administrator mode' : 'Recruiter mode';
  const bb = $('bellBadge'); if (bb) { const a = r ? attentionCounts() : { pending: 0, ageVerify: 0, dataChecks: 0 }, n = a.pending + a.ageVerify + a.dataChecks; bb.innerText = n > 9 ? '9+' : n; bb.classList.toggle('hidden', !n); }
}
function refreshAll() {
  if (!state.analysisResult) return;
  applyShortlist(state.analysisResult);
  if (state.tab === 'shortlist') renderShortlist();
  renderSidebarState();
  if (state.tab === 'reports') renderReports(); else if (state.tab === 'assessment') renderAssessment(); else if (state.tab === 'summary') renderHighLevelSummary();
}
function toggleSidebar(open) { const s = $('sidebar'), o = $('sideOverlay'); if (!s) return; s.classList.toggle('open', open); o.classList.toggle('hidden', !open); }
function onGlobalSearch(q) {
  const box = $('searchResults'); q = q.trim().toLowerCase();
  if (!q) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  if (!state.analysisResult) { box.innerHTML = '<div class="p-3 text-xs text-pwc-grey">Run a screening first, then search candidates, roles or skills.</div>'; return; }
  const hits = cands().filter(c => [c.name, c.currentRoleTitle, c.id, ...c.coreCompetencies, ...c.workHistory.map(w => (w.roleTitle || '') + ' ' + (w.companyName || ''))].join(' ').toLowerCase().includes(q)).slice(0, 6);
  box.innerHTML = hits.length ? hits.map(c => `<button type="button" onclick="openFromSearch('${esc(c.id)}')" class="w-full text-left px-3 py-2 hover:bg-pwc-light flex justify-between gap-3"><span class="min-w-0"><span class="block text-sm font-semibold truncate">${esc(c.name)}</span><span class="block text-[11px] text-pwc-grey truncate">${esc(c.currentRoleTitle)} · ${esc(c.id)}</span></span><span class="text-xs font-bold text-pwc-burgundy">${c.rank === '—' ? 'Unranked' : '#' + c.rank}</span></button>`).join('') : '<div class="p-3 text-xs text-pwc-grey">No matching candidates.</div>';
}
function openFromSearch(id) { $('searchResults').classList.add('hidden'); $('globalSearch').value = ''; openAssessment(id, 'overview'); }
function toggleNotifications() {
  const p = $('notifPanel'); p.classList.toggle('hidden'); if (p.classList.contains('hidden')) return;
  if (!state.analysisResult) { p.innerHTML = '<div class="p-4 text-xs text-pwc-grey">Nothing to review yet. Run a screening first.</div>'; return; }
  const a = attentionCounts(), item = (n, t, fn) => `<button type="button" onclick="${fn};toggleNotifications()" class="w-full text-left px-4 py-2.5 hover:bg-pwc-light flex items-center justify-between gap-3 text-xs"><span>${t}</span><span class="font-bold ${n ? 'text-pwc-burgundy' : 'text-pwc-grey'}">${n}</span></button>`;
  p.innerHTML = `<div class="px-4 py-3 text-xs font-bold border-b border-pwc-line">Needs attention</div>${item(a.pending, 'Candidates pending eligibility review', "goReports('ranking')")}${item(a.ageVerify, 'Candidates requiring age verification', "goReports('ranking')")}${item(a.dataChecks, 'Candidates with CV data checks', "goReports('ranking')")}`;
}
document.addEventListener && document.addEventListener('click', e => { const t = e.target; if (!t || !t.closest) return; if (!t.closest('#searchWrap')) { const r = document.getElementById('searchResults'); if (r) r.classList.add('hidden'); } if (!t.closest('#notifWrap')) { const p = document.getElementById('notifPanel'); if (p) p.classList.add('hidden'); } });
const PAGE_TITLES = { shortlist: ['Shortlist Review', 'Set role requirements, review equivalent experience and arrange eligible applicants.'], summary: ['High-Level Summary', 'Eligible shortlist and unranked applicants, with experience and decisions.'], intake: ['Engagement Intake', 'Upload the job description and CVs, and set eligibility criteria.'], assessment: ['Candidate Assessment', 'Review each candidate in depth: profile, employment, competencies and eligibility.'], cba: ['Cost-Benefit Analysis', 'Model the financial attractiveness of hiring each candidate (PKR).'], reports: ['Reports & Analytics', 'Track screening results and make evidence-based hiring decisions.'] };
function setPageTitle(t) { const x = PAGE_TITLES[t] || PAGE_TITLES.intake; if ($('pageTitle')) { $('pageTitle').innerText = x[0]; $('pageSub').innerText = x[1]; } }
