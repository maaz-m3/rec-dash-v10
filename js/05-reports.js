// =========================================================================
// TALENTLENS: REPORTS & ANALYTICS, RANKING, CANDIDATE ASSESSMENT, BENCHMARKING, EXPORTS
// =========================================================================
const getBadge = s => { const m = { 'Optimal Fit': 'bg-emerald-50 text-emerald-800 border-emerald-200', 'Eligible': 'bg-amber-50 text-amber-800 border-amber-200', 'Ineligible': 'bg-rose-50 text-rose-800 border-rose-200' }; return `<span class="px-2 py-0.5 rounded-md border text-[11px] font-bold ${m[s] || m['Eligible']}">${esc(s)}</span>`; };
const getStatusBadgeHTML = getBadge;
const wrapLabel = l => { const w = l.split(' '); const out = []; let cur = ''; w.forEach(x => { if ((cur + ' ' + x).trim().length > 16 && cur) { out.push(cur); cur = x; } else cur = (cur + ' ' + x).trim(); }); if (cur) out.push(cur); return out; };
const hexA = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const dimLabel = k => DIMENSIONS[k].label;

// ---------- Reports shell ----------
const REPORT_TABS = [{ id: 'overview', label: 'Screening Overview' }, { id: 'ranking', label: 'Candidate Ranking' }, { id: 'benchmark', label: 'Competency Benchmarking' }, { id: 'fincmp', label: 'Financial Comparison' }, { id: 'rubric', label: 'Scoring Rubric' }];
function pillClass(on) { return 'px-4 py-2 rounded-full text-xs font-bold border transition ' + (on ? 'bg-pwc-charcoal text-white border-pwc-charcoal' : 'bg-white text-pwc-slate border-pwc-line hover:border-pwc-orange'); }
function goReports(tab) { state.reportTab = tab; if (state.tab === 'reports') renderReports(); else switchTab('reports'); }
function renderReports() {
  renderSidebarSub();
  $('reportTabs').innerHTML = REPORT_TABS.map(t => `<button role="tab" aria-selected="${state.reportTab === t.id}" onclick="goReports('${t.id}')" class="${pillClass(state.reportTab === t.id)}">${t.label}</button>`).join('');
  REPORT_TABS.forEach(t => $('rp-' + t.id).classList.toggle('hidden', t.id !== state.reportTab));
  if (state.reportTab === 'overview') renderOverview();
  if (state.reportTab === 'ranking') { renderRankingList(state.analysisResult); filterCandidates(state.activeFilter || 'ALL'); }
  if (state.reportTab === 'benchmark') renderBenchmark();
  if (state.reportTab === 'fincmp') renderFinCompare();
  if (state.reportTab === 'rubric') renderRubricTab();
}



// ---------- Ranking list with rationale ----------


function filterCandidates(status) {
  state.activeFilter = status;
  document.querySelectorAll('.filter-pill').forEach(btn => {
    const on = btn.getAttribute('onclick').includes(`'${status}'`);
    btn.className = 'filter-pill px-3 py-1.5 rounded-lg text-xs font-semibold ' + (on ? 'bg-pwc-charcoal text-white' : 'bg-white border border-pwc-line text-pwc-slate hover:border-pwc-orange');
  });
  renderCandidateCards(status);
}


// ---------- Candidate Assessment ----------
const ASSESS_TABS = [{ id: 'overview', label: 'Candidate Overview' }, { id: 'matching', label: 'JD Matching' }, { id: 'competency', label: 'Competency Assessment' }, { id: 'eligibility', label: 'Eligibility Assessment' }, { id: 'cba', label: 'Cost-Benefit Analysis' }, { id: 'interview', label: 'Interview Questions' }, { id: 'review', label: 'Recruiter Review' }];
function openAssessment(id, sub) { state.assessId = id; if (sub) state.assessTab = sub; if (state.tab === 'assessment') renderAssessment(); else switchTab('assessment'); }
function stepAssessment(d) { const l = cands(); const i = l.findIndex(c => c.id === state.assessId); if (i < 0) return; openAssessment(l[(i + d + l.length) % l.length].id); }
function setAssessTab(t) { state.assessTab = t; renderAssessment(); }
function renderAssessment() {
  if (!state.assessId || !candById(state.assessId)) state.assessId = cands()[0] ? cands()[0].id : null;
  const c = candById(state.assessId); if (!c) return;
  $('assessCandSelect').innerHTML = candOptions(c.id);
  const m = mandatorySummary(c);
  $('assessHeader').innerHTML = `<div class="flex flex-wrap items-center gap-2"><h2 class="font-serif text-xl font-bold">${esc(c.name)}</h2>${getBadge(c.qualificationStatus)}${eligBadge(c)}<span class="text-xs text-pwc-grey">${esc(c.id)} · ${c.rank === '—' ? 'Unranked' : 'Shortlist #' + c.rank}</span></div><p class="text-xs text-pwc-grey">${esc(c.currentRoleTitle)} · ${yrsTxt(getExtra(c).employment.totalMonths, getExtra(c).employment.totalEstimated)} total exp. · JD match ${c.overallFitScore}% · mandatory ${m.total ? m.met + '/' + m.total + ' met' : 'n/a'}</p>`;
  $('assessTabs').innerHTML = ASSESS_TABS.map(t => `<button role="tab" aria-selected="${state.assessTab === t.id}" onclick="setAssessTab('${t.id}')" class="${pillClass(state.assessTab === t.id)}">${t.label}</button>`).join('');
  const body = $('assessBody');
  if (body._chart) { body._chart.destroy(); body._chart = null; }
  if (state.assessTab === 'cba') return renderCBA(body, c);
  body.innerHTML = ({ overview: assessOverview, matching: assessMatching, competency: assessCompetency, eligibility: assessEligibility, interview: interviewPanel, review: assessReview }[state.assessTab] || assessOverview)(c);
  if (state.assessTab === 'competency') drawAssessRadar(c);
  icons();
}
const listOr = (arr, none) => arr.length ? arr.map(x => `<li>${esc(x)}</li>`).join('') : `<li class="text-pwc-grey list-none">${none}</li>`;

function assessMatching(c) {
  const rv = getReview(c.id);
  const mand = c.mandatoryChecks.length ? c.mandatoryChecks.map((m, i) => { const o = rv.overrides && rv.overrides[i]; const st = o === 'confirmed' ? 'met' : o === 'not_met' ? 'not_met' : m.status; const tone = { met: 'bg-emerald-50 text-emerald-800', not_met: 'bg-rose-50 text-rose-800', unclear: 'bg-amber-50 text-amber-800' }[st]; return `<tr><td class="py-2 px-3 align-top">${esc(m.requirement)}</td><td class="py-2 px-3 align-top"><span class="px-2 py-0.5 rounded text-[11px] font-bold ${tone}">${{ met: 'Met', not_met: 'Not met', unclear: 'Unclear' }[st]}${o ? ' (recruiter)' : ''}</span></td><td class="py-2 px-3 align-top text-pwc-slate">${esc(m.evidence || '—')}</td></tr>`; }).join('') : '<tr><td colspan="3" class="p-3 text-pwc-grey">No mandatory requirements were identified in the JD.</td></tr>';
  return `<div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
    <div class="glass-card rounded-2xl p-6 space-y-3 text-xs"><h3 class="font-serif text-lg font-bold">Ranking rationale for ${esc(c.name)}</h3><p class="font-bold">${esc(c.ranking.headline)}</p>
      <ul class="list-disc list-inside space-y-1 text-pwc-slate">${c.ranking.reasons.map(r => `<li>${esc(r)}</li>`).join('')}</ul>
      ${c.ranking.compare.length ? `<div class="rounded-lg bg-pwc-light p-3 space-y-1"><strong>Head-to-head</strong>${c.ranking.compare.map(r => `<p>${esc(r)}</p>`).join('')}</div>` : ''}
      <p class="text-pwc-slate"><strong>Qualification rationale:</strong> ${esc(c.qualificationRationale)}</p></div>
    <div class="space-y-6"><div class="glass-card rounded-2xl p-6 text-xs"><h3 class="font-serif text-lg font-bold mb-2">Evidence-backed strengths</h3><ul class="list-disc list-inside space-y-1 text-pwc-slate">${listOr(c.strengths, 'No strengths above the evidence threshold')}</ul>
      <h3 class="font-serif text-lg font-bold mt-4 mb-2">Gaps & risks</h3><ul class="list-disc list-inside space-y-1 text-pwc-slate">${listOr(c.gaps, 'No gaps identified')}</ul></div>
      <div class="glass-card rounded-2xl p-6 text-xs"><h3 class="font-serif text-lg font-bold mb-2">JD core competencies</h3><div class="flex flex-wrap gap-1.5">${(state.analysisResult.jdCoreCompetencies.length ? state.analysisResult.jdCoreCompetencies : ['None extracted']).map(x => `<span class="px-2.5 py-1 rounded-full bg-pwc-light border border-pwc-line font-semibold ${c.coreCompetencies.some(k => k.toLowerCase() === x.toLowerCase()) ? 'ring-1 ring-pwc-orange' : ''}">${esc(x)}</span>`).join('')}</div>
      <h3 class="font-serif text-lg font-bold mt-4 mb-2">JD key responsibilities</h3><ul class="list-disc list-inside space-y-1 text-pwc-slate">${listOr(state.analysisResult.jdKeyResponsibilities, 'None extracted')}</ul></div></div>
    <div class="lg:col-span-2 glass-card rounded-2xl p-6"><h3 class="font-serif text-lg font-bold mb-3">Mandatory qualification requirements</h3><div class="overflow-x-auto rounded-xl border border-pwc-line"><table class="min-w-full text-left text-xs"><thead class="bg-pwc-charcoal text-white"><tr><th class="py-2 px-3">Requirement (from JD)</th><th class="py-2 px-3">Result</th><th class="py-2 px-3">Evidence in CV</th></tr></thead><tbody class="divide-y divide-pwc-line bg-white">${mand}</tbody></table></div></div></div>`;
}
function assessCompetency(c) {
  const w = getWeights(), tot = w.reduce((a, b) => a + b, 0), al = weightedAlignment(c);
  const rows = c.dims.map((d, i) => `<tr><th scope="row" class="py-2.5 px-3 text-left font-bold align-top">${dimLabel(i)}<div class="font-normal text-[10px] text-pwc-grey">weight ${Math.round(w[i] / tot * 100)}%</div></th>
    <td class="py-2.5 px-3 align-top w-48">${d.score == null ? '<span class="text-amber-800 font-semibold">Insufficient evidence</span>' : `<div class="flex items-center gap-2"><div class="flex-1 h-2 rounded bg-pwc-light"><div class="h-2 rounded bg-pwc-orange" style="width:${d.score}%"></div></div><span class="font-bold num">${d.score}</span></div>`}</td>
    <td class="py-2.5 px-3 align-top num">${d.coverage}%</td><td class="py-2.5 px-3 align-top text-pwc-slate"><ul class="list-disc list-inside">${d.evidence.map(e => `<li>${esc(e)}</li>`).join('') || '<li class="list-none">—</li>'}</ul></td><td class="py-2.5 px-3 align-top text-pwc-grey">${d.source === 'ai' ? 'AI' : 'Local'}</td></tr>`).join('');
  return `<div class="grid grid-cols-1 lg:grid-cols-12 gap-6"><div class="lg:col-span-5 glass-card rounded-2xl p-6"><h3 class="font-serif text-lg font-bold mb-1">Candidate vs JD benchmark</h3><p class="text-xs text-pwc-grey mb-3">Weighted alignment: <strong>${al.score == null ? '—' : al.score}</strong> (${al.scored}/5 dimensions scored) · evidence coverage ${avgCoverage(c)}%</p><div class="relative h-80"><canvas id="assessRadar" role="img" aria-label="Radar chart of ${esc(c.name)} against the JD benchmark"></canvas></div></div>
    <div class="lg:col-span-7 glass-card rounded-2xl p-6"><h3 class="font-serif text-lg font-bold mb-3">Dimension scores & evidence</h3><div class="overflow-x-auto rounded-xl border border-pwc-line"><table class="min-w-full text-left text-xs"><thead class="bg-pwc-charcoal text-white"><tr><th class="py-2 px-3">Dimension</th><th class="py-2 px-3">Score</th><th class="py-2 px-3">Evidence coverage</th><th class="py-2 px-3">Evidence</th><th class="py-2 px-3">Source</th></tr></thead><tbody class="divide-y divide-pwc-line bg-white">${rows}</tbody></table></div></div></div>`;
}
function drawAssessRadar(c) {
  const body = $('assessBody'), cv = document.getElementById('assessRadar'); if (!cv || typeof Chart === 'undefined') return;
  body._chart = new Chart(cv.getContext('2d'), radarConfig([c]));
}
function reviewSaved(cid) { const el = document.getElementById('reviewSaved'); if (el) el.innerText = 'Saved ' + new Date().toLocaleTimeString(); }
function saveReviewField(cid, field, value) { const r = getReview(cid); r[field] = value;
  if (!Store.set(reviewKey(cid), r)) return showToast('Decision could not be saved.', 'error');
  if (field === 'decision') refreshAll();
  reviewSaved(cid); }
function saveOverride(cid, idx, value) { const r = getReview(cid); r.overrides = r.overrides || {}; if (value) r.overrides[idx] = value; else delete r.overrides[idx]; Store.set(reviewKey(cid), r); refreshAll(); reviewSaved(cid); }
function assessReview(c) {
  const rv = getReview(c.id), m = mandatorySummary(c), r = finResultFor(c), al = weightedAlignment(c), id = esc(c.id);
  const rows = c.mandatoryChecks.map((q, i) => `<tr><td class="py-2 px-3 align-top">${esc(q.requirement)}</td><td class="py-2 px-3 align-top">${{ met: 'Met', not_met: 'Not met', unclear: 'Unclear' }[q.status]}</td><td class="py-2 px-3 align-top"><label class="sr-only" for="ov${i}">Recruiter confirmation</label><select id="ov${i}" onchange="saveOverride('${id}',${i},this.value)" class="px-2 py-1 rounded border border-pwc-line text-xs bg-white"><option value="">Use engine result</option><option value="confirmed" ${rv.overrides && rv.overrides[i] === 'confirmed' ? 'selected' : ''}>Recruiter: confirmed met</option><option value="not_met" ${rv.overrides && rv.overrides[i] === 'not_met' ? 'selected' : ''}>Recruiter: not met</option></select></td></tr>`).join('') || '<tr><td colspan="3" class="p-3 text-pwc-grey">No mandatory requirements identified.</td></tr>';
  return `<div class="grid grid-cols-1 lg:grid-cols-3 gap-6"><div class="lg:col-span-2 space-y-6">
    <div class="glass-card rounded-2xl p-6"><h3 class="font-serif text-lg font-bold mb-3">Recruiter decision</h3>
      <label for="decision" class="block text-xs font-semibold text-pwc-slate mb-1">Decision</label>
      <select id="decision" onchange="saveReviewField('${id}','decision',this.value)" class="px-3 py-2 rounded-lg border border-pwc-line text-sm bg-white">${['', 'Shortlist', 'Interview', 'Hold', 'Reject'].map(o => `<option value="${o}" ${rv.decision === o ? 'selected' : ''}>${o || 'Not decided'}</option>`).join('')}</select>
      <label for="notes" class="block text-xs font-semibold text-pwc-slate mt-4 mb-1">Review notes</label>
      <textarea id="notes" rows="5" onchange="saveReviewField('${id}','notes',this.value)" class="w-full px-3 py-2 rounded-lg border border-pwc-line text-sm">${esc(rv.notes)}</textarea><p id="reviewSaved" class="text-[11px] text-pwc-grey mt-1">Saved locally in this browser.</p></div>
    <div class="glass-card rounded-2xl p-6"><h3 class="font-serif text-lg font-bold mb-3">Confirm mandatory requirements</h3><div class="overflow-x-auto rounded-xl border border-pwc-line"><table class="min-w-full text-left text-xs"><thead class="bg-pwc-charcoal text-white"><tr><th class="py-2 px-3">Requirement</th><th class="py-2 px-3">Engine</th><th class="py-2 px-3">Recruiter</th></tr></thead><tbody class="divide-y divide-pwc-line bg-white">${rows}</tbody></table></div></div></div>
    <div class="glass-card rounded-2xl p-6 text-xs space-y-2 h-fit"><h3 class="font-serif text-lg font-bold">Decision-support snapshot</h3>
      <p>JD match: <strong>${c.overallFitScore}%</strong> · ${getBadge(c.qualificationStatus)}</p><p>Weighted competency alignment: <strong>${al.score == null ? '—' : al.score}</strong> (${al.scored}/5 scored)</p>
      <p>Mandatory requirements: <strong>${m.total ? `${m.met} met, ${m.unmet} not met, ${m.unclear} unclear` : 'n/a'}</strong></p>
      <p>Est. first-year ROI: <strong>${r && r.roi != null ? fmtSigned(r.roi) : 'not entered'}</strong> <span class="text-pwc-grey">(scenario; not a recommendation)</span></p>
      <p class="text-pwc-grey">Financial attractiveness is shown beside fit and mandatory requirements; none of them alone decides the hire.</p></div></div>`;
}

// ---------- Radar (shared by benchmarking and candidate page) ----------
function radarConfig(sel) {
  const ds = [{ label: 'Target JD benchmark (100)', data: DIMENSIONS.map(() => 100), borderColor: '#FD5108', backgroundColor: 'transparent', borderWidth: 2, borderDash: [5, 4], pointRadius: 0, pointBackgroundColor: '#FD5108', pointStyle: 'circle' }];
  sel.forEach((c, i) => { const col = SERIES_COLORS[i % SERIES_COLORS.length]; ds.push({ label: c.name, data: c.dims.map(d => d.score), borderColor: col, backgroundColor: hexA(col, 0.12), borderWidth: 2.5, borderDash: i % 2 ? [7, 4] : [], pointStyle: SERIES_POINTS[i % SERIES_POINTS.length], pointRadius: 3.5, pointHoverRadius: 6, pointBackgroundColor: col, spanGaps: false }); });
  return { type: 'radar', data: { labels: DIMENSIONS.map(d => wrapLabel(d.label)), datasets: ds },
    options: { responsive: true, maintainAspectRatio: false, animation: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? false : { duration: 350 },
      scales: { r: { min: 0, max: 100, ticks: { stepSize: 20, backdropColor: 'transparent', color: '#6B6B6B' }, pointLabels: { font: { size: 12, weight: '600' }, color: '#2D2D2D' }, grid: { color: '#DDD9D1' }, angleLines: { color: '#DDD9D1' } } },
      plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, padding: 14 } },
        tooltip: { callbacks: { title: items => [].concat(items[0].label).join(' '), label: ctx => { if (ctx.datasetIndex === 0) return 'JD benchmark: 100'; const v = ctx.raw; return v == null ? `${ctx.dataset.label}: insufficient evidence` : [`${ctx.dataset.label}`, `Score: ${v}`, `JD benchmark: 100`, `Gap: ${100 - v} pts below benchmark`]; } } } } } };
}

// ---------- Competency Benchmarking ----------
const benchSel = () => state.bench.selected.map(candById).filter(Boolean);
function renderBenchmark() {
  const ids = cands().map(c => c.id);
  state.bench.selected = state.bench.selected.filter(id => ids.includes(id));
  if (!state.bench.selected.length) state.bench.selected = cands().slice(0, 3).map(c => c.id);
  $('benchPicker').innerHTML = cands().map(c => `<label class="flex items-center gap-2 text-xs p-2 rounded-lg border border-pwc-line hover:border-pwc-orange cursor-pointer"><input type="checkbox" class="w-4 h-4 accent-[#FD5108]" value="${esc(c.id)}" ${state.bench.selected.includes(c.id) ? 'checked' : ''} onchange="toggleBench(this.value,this.checked,this)"><span class="font-semibold truncate">${c.rank === '—' ? 'Unranked' : '#' + c.rank} ${esc(c.name)}</span></label>`).join('');
  renderWeights(); renderMethodology(); updateBenchmark();
}
function toggleBench(id, on, el) {
  const s = state.bench.selected.filter(x => x !== id);
  if (on) { if (s.length >= MAX_BENCH) { if (el) el.checked = false; showToast(`You can compare up to ${MAX_BENCH} candidates at once.`, 'warning'); return; } s.push(id); }
  state.bench.selected = s; updateBenchmark();
}
function benchSelectTop(n) { state.bench.selected = cands().slice(0, Math.min(n, MAX_BENCH)).map(c => c.id); renderBenchmark(); }
function benchClear() { state.bench.selected = []; $('benchPicker').querySelectorAll('input').forEach(i => i.checked = false); updateBenchmark(); }
function benchFocus(id) { if (!state.bench.selected.includes(id)) state.bench.selected = [...state.bench.selected.slice(0, MAX_BENCH - 1), id]; goReports('benchmark'); }

function updateBenchmark() {
  const sel = benchSel();
  if (typeof Chart !== 'undefined' && $('benchRadar')) { if (state.charts.bench) state.charts.bench.destroy(); state.charts.bench = new Chart($('benchRadar').getContext('2d'), radarConfig(sel)); }
  const lacking = sel.filter(c => c.dims.some(d => d.score == null)).map(c => `${c.name} (${c.dims.filter(d => d.score == null).map(d => dimLabel(DIMENSIONS.findIndex(x => x.key === d.key))).join(', ')})`);
  $('benchNote').innerText = sel.length ? (lacking.length ? 'Insufficient evidence, not plotted and not scored as zero: ' + lacking.join('; ') + '.' : 'All five dimensions have evidence for every selected candidate.') : 'Select at least one candidate to compare.';
  const w = getWeights(), tot = w.reduce((a, b) => a + b, 0);
  $('benchGap').innerHTML = sel.map((c, i) => `<div class="rounded-xl border border-pwc-line p-4"><div class="flex items-center gap-2 mb-2"><span class="w-3 h-3 rounded-full" style="background:${SERIES_COLORS[i % 8]}"></span><strong class="text-sm">${esc(c.name)}</strong></div>
    ${c.dims.map((d, k) => `<div class="mb-2"><div class="flex justify-between text-[11px]"><span>${dimLabel(k)}</span><span class="num font-bold">${d.score == null ? 'n/a' : 'gap ' + (100 - d.score)}</span></div>
      <div class="h-2 rounded bg-pwc-light overflow-hidden">${d.score == null ? '<div class="h-2 w-full" style="background:repeating-linear-gradient(45deg,#E4E1DB,#E4E1DB 4px,#fff 4px,#fff 8px)"></div>' : `<div class="h-2" style="width:${d.score}%;background:${SERIES_COLORS[i % 8]}"></div>`}</div>
      <div class="text-[10px] text-pwc-grey">${d.score == null ? 'Insufficient evidence' : 'Score ' + d.score} · evidence coverage ${d.coverage}%</div></div>`).join('')}</div>`).join('') || '<p class="text-xs text-pwc-grey">Select candidates above.</p>';
  $('benchHighlights').innerHTML = sel.map((c, i) => {
    const sc = c.dims.map((d, k) => ({ k, s: d.score })).filter(x => x.s != null);
    const hi = sc.length ? sc.reduce((a, b) => b.s > a.s ? b : a) : null, lo = sc.length ? sc.reduce((a, b) => b.s < a.s ? b : a) : null, al = weightedAlignment(c), av = simpleAverage(c);
    return `<div class="rounded-xl border border-pwc-line p-4 text-xs space-y-1"><div class="flex items-center gap-2"><span class="w-3 h-3 rounded-full" style="background:${SERIES_COLORS[i % 8]}"></span><strong class="text-sm">${esc(c.name)}</strong></div>
      <p>Highest: <strong>${hi ? dimLabel(hi.k) + ' (' + hi.s + ')' : 'n/a'}</strong></p><p>Lowest: <strong>${lo ? dimLabel(lo.k) + ' (' + lo.s + ')' : 'n/a'}</strong></p>
      <p>Average competency: <strong>${av == null ? 'n/a' : av}</strong> · Weighted alignment: <strong>${al.score == null ? 'n/a' : al.score}</strong> <span class="text-pwc-grey">(${al.scored}/5 scored)</span></p>
      <p>Overall JD match: <strong>${c.overallFitScore}%</strong> · Evidence coverage: <strong>${avgCoverage(c)}%</strong></p></div>`;
  }).join('');
  $('benchTable').innerHTML = `<thead class="bg-pwc-charcoal text-white"><tr><th scope="col" class="py-2.5 px-3">Candidate</th>${DIMENSIONS.map(d => `<th scope="col" class="py-2.5 px-3">${d.label}</th>`).join('')}<th scope="col" class="py-2.5 px-3">Average</th><th scope="col" class="py-2.5 px-3">Weighted alignment</th><th scope="col" class="py-2.5 px-3">JD match</th></tr></thead>
    <tbody class="divide-y divide-pwc-line bg-white"><tr class="bg-orange-50"><th scope="row" class="py-2.5 px-3 text-left font-bold">Target JD benchmark</th>${DIMENSIONS.map(() => '<td class="py-2.5 px-3 num font-bold">100</td>').join('')}<td class="py-2.5 px-3 num font-bold">100</td><td class="py-2.5 px-3 num font-bold">100</td><td class="py-2.5 px-3">—</td></tr>
    ${sel.map(c => { const al = weightedAlignment(c), av = simpleAverage(c); return `<tr><th scope="row" class="py-2.5 px-3 text-left font-bold whitespace-nowrap">${esc(c.name)}<div class="text-[10px] font-normal text-pwc-grey">${esc(c.id)}</div></th>${c.dims.map(d => `<td class="py-2.5 px-3 num">${d.score == null ? '<span class="text-amber-800">n/a</span>' : '<strong>' + d.score + '</strong>'}<div class="text-[10px] text-pwc-grey">cov ${d.coverage}%</div></td>`).join('')}<td class="py-2.5 px-3 num">${av == null ? 'n/a' : av}</td><td class="py-2.5 px-3 num font-bold">${al.score == null ? 'n/a' : al.score}</td><td class="py-2.5 px-3 num">${c.overallFitScore}%</td></tr>`; }).join('')}</tbody>`;
  const opts = sel.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
  const a = $('benchA'), b = $('benchB'), pa = a.value, pb = b.value;
  a.innerHTML = opts; b.innerHTML = opts;
  if (sel.some(c => c.id === pa)) a.value = pa; if (sel.some(c => c.id === pb)) b.value = pb; else if (sel.length > 1) b.selectedIndex = 1;
  renderBenchAB();
}
function renderBenchAB() {
  const A = candById($('benchA').value), B = candById($('benchB').value), el = $('benchAB');
  if (!A || !B) { el.innerHTML = '<p class="text-pwc-grey">Select at least two candidates to compare them head-to-head.</p>'; return; }
  if (A.id === B.id) { el.innerHTML = '<p class="text-pwc-grey">Choose two different candidates.</p>'; return; }
  el.innerHTML = `<ul class="space-y-1.5">${DIMENSIONS.map((D, k) => { const a = A.dims[k].score, b = B.dims[k].score; if (a == null || b == null) return `<li><strong>${D.label}:</strong> cannot compare (insufficient evidence for ${a == null ? esc(A.name) : esc(B.name)})</li>`; const d = a - b; return `<li><strong>${D.label}:</strong> ${esc(A.name)} ${a} vs ${esc(B.name)} ${b} → ${d === 0 ? 'level' : (d > 0 ? esc(A.name) : esc(B.name)) + ' leads by ' + Math.abs(d)}</li>`; }).join('')}</ul>
    <p class="mt-2 text-pwc-slate">Overall JD match: ${esc(A.name)} ${A.overallFitScore}% vs ${esc(B.name)} ${B.overallFitScore}%.</p>`;
}

// ---------- Weights (administrator) + methodology ----------
function toggleRole() { state.role = state.role === 'admin' ? 'recruiter' : 'admin'; renderWeights(); }
function renderWeights() {
  const w = getWeights(), tot = w.reduce((a, b) => a + b, 0), admin = state.role === 'admin';
  $('weightsPanel').innerHTML = `<div class="flex flex-wrap items-center justify-between gap-2 mb-3"><div><h4 class="font-serif text-lg font-bold">Competency weights</h4><p class="text-xs text-pwc-grey">Used for the weighted alignment score. Weights are normalised to 100%. Ranking uses the screening match score.</p></div>
    <button onclick="toggleRole()" class="text-xs font-bold px-3 py-1.5 rounded-lg border border-pwc-line hover:border-pwc-orange" aria-pressed="${admin}">${admin ? 'Administrator mode: on' : 'Switch to administrator mode'}</button></div>
    <div class="grid grid-cols-1 sm:grid-cols-5 gap-3">${DIMENSIONS.map((d, i) => `<div class="rounded-xl border border-pwc-line p-3"><label for="w${i}" class="block text-[11px] font-bold text-pwc-slate mb-1">${d.label}</label>${admin ? `<input id="w${i}" type="number" min="0" max="100" step="1" value="${w[i]}" class="w-full px-2 py-1.5 rounded border border-pwc-line text-sm num">` : `<div class="text-lg font-bold num">${Math.round(w[i] / tot * 100)}%</div>`}</div>`).join('')}</div>
    ${admin ? '<div class="mt-3 flex gap-2"><button onclick="saveWeights()" class="px-3.5 py-2 rounded-lg bg-pwc-orange hover:bg-pwc-burgundy text-black hover:text-white text-xs font-bold">Save weights</button><button onclick="resetWeights()" class="px-3.5 py-2 rounded-lg border border-pwc-line text-xs font-bold">Reset to equal</button></div>' : ''}
    <p class="text-[11px] text-pwc-grey mt-2">Administrator mode is a client-side gate for this standalone app. Enforce real permissions with server-side authentication before sharing widely.</p>`;
}
function saveWeights() {
  const w = DIMENSIONS.map((d, i) => Number($('w' + i).value));
  if (w.some(x => !Number.isFinite(x) || x < 0 || x > 100) || !w.some(x => x > 0)) { showToast('Weights must be numbers between 0 and 100, with at least one above 0.', 'error'); return; }
  Store.set('weights', w); showToast('Competency weights saved.', 'success'); renderWeights(); updateBenchmark();
}
function resetWeights() { Store.del('weights'); renderWeights(); updateBenchmark(); }
function renderMethodology() {
  const w = getWeights(), tot = w.reduce((a, b) => a + b, 0);
  $('methodologyBody').innerHTML = `<p><strong>Scale.</strong> Every dimension is scored 0–100. The target JD benchmark is 100 on all five.</p>` + DIMENSIONS.map((d, i) => `<p><strong>${d.label}</strong> (weight ${Math.round(w[i] / tot * 100)}%): assessed from ${d.basis}.</p>`).join('') +
    `<p><strong>Evidence coverage</strong> is the share of a dimension's criteria for which the CV gives evidence (0–100%). When a dimension has no usable evidence it is shown as “insufficient evidence”, excluded from averages, and never silently set to zero.</p>
    <p><strong>Source of scores.</strong> With AI connected, ratings come from the model using only CV evidence; any dimension the model omits is computed locally. Without AI, scores are computed deterministically from CV text: JD-term coverage (domain), overlap with JD responsibilities, leadership and delivery signals, and education/certification level versus the JD (qualification).</p>
    <p><strong>Weighted alignment</strong> = Σ(score × weight) ÷ Σ(weight of scored dimensions). <strong>Ranking</strong> uses the screening match score (not the weights) and places optimal-fit candidates first.</p>`;
}

// ---------- Exports ----------
const LIBS = { jspdf: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', autotable: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js', xlsx: 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js' };
async function needLibs(...names) { for (const n of names) { const present = n === 'xlsx' ? typeof XLSX !== 'undefined' : n === 'jspdf' ? !!(window.jspdf && window.jspdf.jsPDF) : !!(window.jspdf && window.jspdf.jsPDF && new window.jspdf.jsPDF().autoTable); if (!present) await loadScriptOnce(LIBS[n]); } }
const pdfSafe = s => String(s ?? '').replace(/[^\x20-\x7E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022]/g, '?');
function benchTableData(sel) {
  const head = ['Candidate', ...DIMENSIONS.map(d => d.label), 'Average', 'Weighted alignment', 'JD match'];
  const rows = sel.map(c => { const al = weightedAlignment(c), av = simpleAverage(c); return [`${c.name} (${c.id})`, ...c.dims.map(d => d.score == null ? 'Insufficient evidence' : d.score), av == null ? 'n/a' : av, al.score == null ? 'n/a' : al.score, c.overallFitScore]; });
  return { head, rows: [['Target JD benchmark', 100, 100, 100, 100, 100, 100, 100, '—'], ...rows] };
}
function gapTableData(sel) { const rows = []; sel.forEach(c => c.dims.forEach((d, k) => rows.push([c.name, dimLabel(k), d.score == null ? 'Insufficient evidence' : d.score, d.score == null ? 'n/a' : 100 - d.score, d.coverage + '%', d.evidence.join(' | ')]))); return { head: ['Candidate', 'Dimension', 'Score', 'Gap to benchmark', 'Evidence coverage', 'Evidence'], rows }; }
function chartPng(chart) { const src = chart.canvas, c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0); return c.toDataURL('image/png'); }
const stamp = () => new Date().toISOString().slice(0, 10);
function methodologyText() { const w = getWeights(), tot = w.reduce((a, b) => a + b, 0); const gateLog = typeof rbGateEditLines === 'function' ? rbGateEditLines() : []; return [...['Scores are 0-100; the JD benchmark is 100 on every dimension.', ...DIMENSIONS.map((d, i) => `${d.label} (weight ${Math.round(w[i] / tot * 100)}%): ${d.basis}.`), 'Evidence coverage = share of a dimension\'s criteria evidenced in the CV. Dimensions without evidence are shown as insufficient evidence and are not scored as zero.', 'Weighted alignment = sum(score x weight) / sum(weights of scored dimensions).'], ...gateLog]; }

async function exportBenchmarkPDF() {
  const sel = benchSel(); if (!sel.length) { showToast('Select at least one candidate first.', 'warning'); return; }
  try {
    await needLibs('jspdf', 'autotable');
    const doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    doc.setFontSize(16); doc.text('TalentLens - Competency Benchmarking', 40, 40);
    doc.setFontSize(9); doc.text(pdfSafe(`Role: ${state.analysisResult.roleTitle}  |  Generated: ${stamp()}  |  Engine: ${state.analysisResult.engine === 'ai' ? 'AI-evaluated' : 'Local evidence engine'}`), 40, 56);
    let y = 70;
    if (state.charts.bench) { doc.addImage(chartPng(state.charts.bench), 'PNG', 40, y, 400, 250); }
    const t = benchTableData(sel);
    doc.autoTable({ head: [t.head.map(pdfSafe)], body: t.rows.map(r => r.map(pdfSafe)), startY: y, margin: { left: 455 }, styles: { fontSize: 7 }, headStyles: { fillColor: [45, 45, 45] }, tableWidth: 350 });
    const g = gapTableData(sel);
    doc.addPage(); doc.setFontSize(12); doc.text('Competency gap analysis', 40, 40);
    doc.autoTable({ head: [g.head.map(pdfSafe)], body: g.rows.map(r => r.map(pdfSafe)), startY: 50, styles: { fontSize: 7 }, headStyles: { fillColor: [253, 81, 8] } });
    let yy = doc.lastAutoTable.finalY + 20; doc.setFontSize(10); doc.text('Methodology', 40, yy); doc.setFontSize(8);
    methodologyText().forEach(l => { const ls = doc.splitTextToSize(pdfSafe(l), 760); if (yy > 540) { doc.addPage(); yy = 40; } yy += 12; doc.text(ls, 40, yy); yy += (ls.length - 1) * 10; });
    doc.save(`TalentLens_Competency_Benchmarking_${stamp()}.pdf`); showToast('PDF downloaded.', 'success');
  } catch (e) { console.error(e); showToast('PDF export failed: ' + e.message, 'error'); }
}
async function exportBenchmarkExcel() {
  const sel = benchSel(); if (!sel.length) { showToast('Select at least one candidate first.', 'warning'); return; }
  try {
    await needLibs('xlsx');
    const wb = XLSX.utils.book_new(), t = benchTableData(sel), g = gapTableData(sel);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([t.head, ...t.rows]), 'Competency Scores');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([g.head, ...g.rows]), 'Gap Analysis');
    const fr = sortedFinRows(sel.map(c => c.id), 'rank', 'asc'), ft = finTableData(fr);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([ft.head, ...ft.body]), 'Financial (PKR)');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Methodology'], ...methodologyText().map(x => [x])]), 'Methodology');
    XLSX.writeFile(wb, `TalentLens_Competency_Benchmarking_${stamp()}.xlsx`); showToast('Excel file downloaded.', 'success');
  } catch (e) { console.error(e); showToast('Excel export failed: ' + e.message, 'error'); }
}
async function exportFinancialPDF() {
  try {
    await needLibs('jspdf', 'autotable');
    const rows = sortedFinRows(state.fin.selected, $('finSortKey').value, $('finSortDir').value), t = finTableData(rows);
    const doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    doc.setFontSize(16); doc.text('TalentLens - Financial Comparison (PKR)', 40, 40); doc.setFontSize(9);
    doc.text(pdfSafe(`Role: ${state.analysisResult.roleTitle}  |  Generated: ${stamp()}`), 40, 56);
    doc.autoTable({ head: [t.head.map(pdfSafe)], body: t.body.map(r => r.map(pdfSafe)), startY: 70, styles: { fontSize: 7 }, headStyles: { fillColor: [253, 81, 8] } });
    const y = doc.lastAutoTable.finalY + 18; doc.setFontSize(8);
    doc.text(doc.splitTextToSize('The revenue multiplier is an assumption-based scenario, not measured productivity. ROI alone is not a hiring recommendation; consider competency fit and mandatory requirements.', 760), 40, y);
    doc.save(`TalentLens_Financial_Comparison_${stamp()}.pdf`); showToast('PDF downloaded.', 'success');
  } catch (e) { console.error(e); showToast('PDF export failed: ' + e.message, 'error'); }
}
async function exportFinancialExcel() {
  try {
    await needLibs('xlsx');
    const rows = sortedFinRows(state.fin.selected, $('finSortKey').value, $('finSortDir').value);
    const head = ['Candidate ID', 'Candidate', 'Expected salary (PKR)', 'Salary variance (PKR)', 'Variance %', 'Agency fee (PKR)', 'Total hiring cost (PKR)', 'Projected revenue (PKR)', 'Net benefit (PKR)', 'ROI %', 'JD match %', 'Qualification', 'Mandatory met'];
    const num = v => v == null ? '' : Math.round(v * 100) / 100;
    const body = rows.map(x => [x.id, x.name, num(x.salary), num(x.variance), num(x.variancePct), num(x.agencyFee), num(x.totalCost), num(x.revenue), num(x.net), num(x.roi), x.fit, x.status, x.mand.total ? `${x.mand.met}/${x.mand.total}` : 'n/a']);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([head, ...body]), 'Financial Comparison');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Notes'], ['The revenue multiplier is an assumption-based scenario, not measured productivity.'], ['ROI alone is not a hiring recommendation.']]), 'Notes');
    XLSX.writeFile(wb, `TalentLens_Financial_Comparison_${stamp()}.xlsx`); showToast('Excel file downloaded.', 'success');
  } catch (e) { console.error(e); showToast('Excel export failed: ' + e.message, 'error'); }
}

function exportRecruitmentReport() {
  if (!state.analysisResult) return;
  const r = state.analysisResult, w = window.open('', '_blank');
  if (!w) { showToast('Please allow popups to export the report.', 'warning'); return; }
  const cls = s => s === 'Optimal Fit' ? 'optimal' : s === 'Eligible' ? 'eligible' : 'ineligible';
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>TalentLens Report - ${esc(r.roleTitle)}</title><style>
body{font-family:'Geist',Arial,sans-serif;color:#2D2D2D;padding:40px;line-height:1.5}.header{border-bottom:3px solid #FD5108;padding-bottom:15px;margin-bottom:30px}.title{font-family:'Geist',Arial,sans-serif;font-size:24px;font-weight:700;letter-spacing:-.035em;margin:0}.subtitle{font-size:13px;color:#6B6B6B;margin-top:5px}
.section{margin-bottom:25px}.section-title{font-size:15px;font-weight:bold;color:#D04A02;border-bottom:1px solid #E4E1DB;padding-bottom:5px;margin-bottom:12px}.card{background:#FAFAF8;border:1px solid #E4E1DB;border-radius:8px;padding:15px;margin-bottom:12px;page-break-inside:avoid}
.cand-header{display:flex;justify-content:space-between;font-weight:bold;font-size:15px}.badge{padding:3px 8px;border-radius:4px;font-size:11px;font-weight:bold;text-transform:uppercase}.optimal{background:#ECFDF5;color:#047857}.eligible{background:#FFFBEB;color:#B45309}.ineligible{background:#FEF2F2;color:#B91C1C}
ul{margin:5px 0 0 18px;padding:0;font-size:12px}p{font-size:12px;margin:4px 0}table{border-collapse:collapse;width:100%;font-size:11px}th,td{border:1px solid #E4E1DB;padding:5px 7px;text-align:left}th{background:#2D2D2D;color:#fff}.footer{margin-top:40px;padding-top:20px;border-top:1px solid #ccc;font-size:11px;color:#6B6B6B;text-align:center}</style></head><body>
<div class="header"><div class="title">TalentLens Recruitment Report</div><div class="subtitle">Role: <strong>${esc(r.roleTitle)}</strong> | Generated: ${new Date().toLocaleDateString()} | Engine: ${r.engine === 'ai' ? 'AI-evaluated' : 'Local evidence engine'}</div></div>
<div class="section"><div class="section-title">Executive overview & recommendation</div><div class="card"><p>${esc(r.executiveSummary)}</p></div></div>
<div class="section"><div class="section-title">Competency benchmark (JD = 100)</div><table><tr><th>Candidate</th>${DIMENSIONS.map(d => `<th>${d.label}</th>`).join('')}<th>Weighted alignment</th></tr>${r.candidates.map(c => `<tr><td>${esc(c.name)}</td>${c.dims.map(d => `<td>${d.score == null ? 'n/a' : d.score}</td>`).join('')}<td>${weightedAlignment(c).score ?? 'n/a'}</td></tr>`).join('')}</table></div>
<div class="section"><div class="section-title">Candidate ranking & rationale</div>${r.candidates.map(c => { const fr = finResultFor(c), m = mandatorySummary(c); return `<div class="card"><div class="cand-header"><span>${c.rank === '—' ? 'Unranked' : '#' + c.rank} ${esc(c.name)} (${esc(c.id)}) · ${c.yearsExperience || '?'} yrs</span><div><span class="badge ${cls(c.qualificationStatus)}">${esc(c.qualificationStatus)}</span> <span style="color:#D04A02;margin-left:8px">${c.overallFitScore}% match</span></div></div>
<p><strong>Ranking rationale</strong></p><ul>${c.ranking.reasons.map(x => `<li>${esc(x)}</li>`).join('')}${c.ranking.compare.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
${extraReportLine(c)}<p><strong>Mandatory requirements:</strong> ${m.total ? `${m.met}/${m.total} met` : 'n/a'}${fr ? ` · <strong>Scenario ROI:</strong> ${fr.roi == null ? '—' : fmtSigned(fr.roi)} (total hiring cost ${fmtPKR(fr.totalCost)})` : ''}</p></div>`; }).join('')}</div>
<div class="footer">TalentLens · AI-assisted screening supports, and does not replace, recruiter judgement · Confidential</div></body></html>`;
  w.document.write(html); w.document.close(); showToast('Executive Talent Report generated.', 'success');
}

// ---------- Sample inputs (real pipeline, no pre-baked results) ----------
const SAMPLE_JD = `Role: Principal Enterprise Cloud & AI Architect
Practice: Technology Consulting & Cloud Transformation

Overview:
We are seeking a Principal Enterprise Cloud & AI Architect to lead multi-cloud modernization, FinOps governance, and enterprise GenAI platform deployments for large clients.

Core Responsibilities:
- Architect resilient AWS and Azure landing zones with automated Infrastructure-as-Code (Terraform).
- Lead C-suite executive workshops to align cloud roadmaps with measurable cost-optimization targets.
- Govern enterprise AI/ML pipelines and data security compliance (SOC2, ISO 27001).
- Mentor cross-functional engineering squads of 10-20 consultants and solutions architects.

Required Qualifications:
- 8 to 12 years of progressive enterprise cloud architecture and consulting experience.
- Bachelor's degree in Computer Science or a related field.
- Deep mastery of AWS or Azure, Kubernetes, Terraform and LLM/RAG integration patterns.
- Proven track record managing large technology transformation engagements.`;
const SAMPLE_CVS = [
  ['Ayesha_Khan_CV.pdf', `Ayesha Khan
Senior Cloud Solutions Architect
Karachi, Pakistan | ayesha.khan@example.com | +92 300 0000000

PROFESSIONAL SUMMARY
Cloud architect with 10 years of experience delivering multi-cloud transformations for banks and telecom operators.

EXPERIENCE
Senior Cloud Solutions Architect | Meridian Digital Solutions Ltd | Mar 2019 – Present
• Led AWS and Azure landing zone design with Terraform for 6 financial services clients.
• Presented FinOps business cases to CIOs, saving PKR 480 million annually.
• Managed a team of 14 engineers and owned delivery of enterprise RAG assistants.
Cloud Engineer | Indus Telecom Pvt Ltd | Jun 2014 – Feb 2019
• Implemented Kubernetes clusters and automated CI/CD for 40+ production services.
• Delivered migration of 120 workloads to Azure within budget.

EDUCATION
BSc (Hons) Computer Science – FAST National University, 2010 – 2014
MBA – IBA Karachi, 2017 – 2019

CERTIFICATIONS
AWS Certified Solutions Architect – Professional
HashiCorp Certified: Terraform Associate

SKILLS
AWS, Azure, Kubernetes, Terraform, FinOps, SOC2, ISO 27001, LLM/RAG`],
  ['Omar_Siddiqui_Resume.docx', `Omar Siddiqui
VP of Global Infrastructure & Cloud Engineering
Lahore, Pakistan | omar.siddiqui@example.com

SUMMARY
Executive technology leader with 19 years of experience running global infrastructure organisations.

WORK HISTORY
Gulf Digital Holdings Group
Vice President, Infrastructure & Cloud
Jan 2015 – Present
Directed a 120-person global cloud division with a $45M annual budget.
Advised the board on sovereign cloud strategy and M&A technology due diligence.
Pinnacle Systems International
Managing Director, Technology
2007 – 2014
Owned the P&L for the regional technology business and led enterprise architecture strategy.

EDUCATION
Master of Science in Information Systems – University of Karachi

CERTIFICATIONS
PMP – Project Management Institute
Member of IEEE`],
  ['Hira_Malik_CV.pdf', `Hira Malik
Cloud & Data Platform Lead
Islamabad, Pakistan | hira.malik@example.com

SUMMARY
9 years of experience building secure data and AI platforms on Azure.

EXPERIENCE
Cloud & Data Platform Lead | Zenith Analytics Pvt Ltd | 2018 – Present
- Engineered ISO 27001 compliant Azure landing zones and Terraform modules.
- Led technical delivery for 3 enterprise data and LLM modernization programs.
Data Engineer | Nexa Systems Limited | 2015 – 2018
- Built production data pipelines serving 2 million users.

EDUCATION
B.Sc. Software Engineering – NUST, 2011 – 2015

SKILLS
Azure, Terraform, ISO 27001, LLM pipelines, Python`],
  ['Bilal_Ahmed_Resume.docx', `Bilal Ahmed
Mid-Level DevOps Engineer
Karachi, Pakistan | bilal.ahmed@example.com

SUMMARY
3.5 years of experience in DevOps support.

EXPERIENCE
DevOps Engineer | Techwave Solutions | Jan 2022 – Present
• Maintained CI/CD pipelines, Docker containers and AWS EC2 instances.
• Assisted senior architects with Terraform scripts and monitoring dashboards.

EDUCATION
Diploma in Computer Science – Sindh Board of Technical Education`]
];
async function loadSampleInputs() {
  $('jobTitleInput').value = 'Principal Enterprise Cloud & AI Architect';
  $('jdTextInput').value = SAMPLE_JD; state.jdText = SAMPLE_JD; $('jdCharCount').innerText = `${SAMPLE_JD.length.toLocaleString()} chars`; if (typeof rbRefreshIntake === 'function') rbRefreshIntake();
  state.uploadedCVs = SAMPLE_CVS.map(([fileName, rawText]) => { const text = normalizeCVText(rawText); const cv = { fileName, text }; return { id: makeCandId(cv), fileName, text, imageBase64: null, imageMime: 'image/jpeg', ocr: false, sizeLabel: `${(text.length / 1024).toFixed(1)} KB`, preview: quickParse(text, fileName) }; });
  renderCVQueue();
  showToast('Loaded sample JD and 4 fictional CVs. Running the real screening pipeline...', 'info');
  return runRecruitmentAnalysis();
}
