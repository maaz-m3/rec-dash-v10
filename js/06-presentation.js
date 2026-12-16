// =========================================================================
// TALENTLENS: REDESIGNED PRESENTATION LAYER (overview, ranking, profile, eligibility). Reads existing results only.
// =========================================================================
function summaryExperienceText(c) {
  const entries = (getExtra(c).employment && getExtra(c).employment.entries) || [];
  if (!entries.length) return '<span class="text-pwc-grey">No employment history extracted</span>';
  return `<div class="space-y-1.5">${entries.map(e => `<div><strong>${esc(e.company || e.companyName || 'Employer not stated')}</strong><div class="text-pwc-slate">${esc(e.title || e.roleTitle || 'Role not stated')}</div><div class="text-[10px] text-pwc-grey">${esc(e.period || e.dates || e.tenure || 'Dates not stated')}</div></div>`).join('')}</div>`;
}
function renderHighLevelSummary() {
  const body = $('highLevelSummaryBody'); if (!body || !state.analysisResult) return;
  const q = (($('summarySearch') && $('summarySearch').value) || '').trim().toLowerCase();
  const f = ($('summaryEligFilter') && $('summaryEligFilter').value) || 'all';
  const all = [...cands()];
  const counts = { eligible: 0, ineligible: 0, pending: 0 };
  all.forEach(c => counts[effectiveElig(c).status]++);
  $('summaryKpis').innerHTML = [['Candidates screened',all.length],['Eligible',counts.eligible],['Ineligible',counts.ineligible],['Pending review',counts.pending]].map(([l,v]) => `<div class="rounded-xl border border-pwc-line bg-white p-3"><div class="text-[10px] uppercase tracking-wide text-pwc-grey">${l}</div><div class="text-2xl font-bold num mt-1">${v}</div></div>`).join('');
  const qc = state.analysisResult.qualityCheck, engine = state.analysisResult.engine;
  $('summaryEngineStatus').innerHTML = engine === 'ai' && qc && qc.passed ? '<strong class="text-emerald-700">Gemini screening · quality checks passed.</strong> Candidate count, source filenames, score ranges, competency evidence structure and mandatory checks were validated.' : '<strong class="text-amber-800">Local screening fallback.</strong> Gemini response did not pass validation or the API was unavailable. Treat scores as preliminary local estimates and rerun after resolving the AI issue.';
  const rows = all.filter(c => {
    const e = effectiveElig(c), hist = (getExtra(c).employment.entries || []).map(x => [x.company,x.companyName,x.title,x.roleTitle,x.period,x.tenure].join(' ')).join(' ');
    return (f === 'all' || e.status === f) && (!q || [c.name,c.currentRoleTitle,c.id,hist].join(' ').toLowerCase().includes(q));
  });
  body.innerHTML = rows.map(c => {
    const e = effectiveElig(c), ageNote = getExtra(c).age;
    return `<tr class="hover:bg-[#FFF8F3] align-top"><td class="p-3 font-bold num">${c.rank === '—' ? 'Unranked' : '#' + c.rank}</td><td class="p-3"><button type="button" onclick="openAssessment('${esc(c.id)}','overview')" class="font-bold text-pwc-burgundy hover:underline text-left">${esc(c.name)}</button><div class="text-[10px] text-pwc-grey">${esc(c.id)} · ${esc(c.fileName)}</div></td><td class="p-3">${esc(c.currentRoleTitle || 'Not stated')}</td><td class="p-3"><strong class="num text-sm">${c.overallFitScore}%</strong><div class="text-[10px] text-pwc-grey">${esc(c.qualificationStatus)}</div></td><td class="p-3 max-w-[360px]">${summaryExperienceText(c)}</td><td class="p-3 whitespace-nowrap">${esc(yrsTxt(getExtra(c).employment.totalMonths, getExtra(c).employment.totalEstimated))}</td><td class="p-3 whitespace-nowrap">${eligBadge(c)}<div class="text-[10px] text-pwc-grey mt-1">${e.source === 'recruiter' ? 'Human-confirmed' : 'Automated suggestion'}</div></td><td class="p-3 min-w-[170px]"><div class="text-[10px] text-pwc-grey">${esc(e.reason || 'Recruiter review required')}</div>${ageNote.age != null ? `<div class="text-[10px] text-amber-800 mt-1">Age data is informational only</div>` : ''}</td></tr>`;
  }).join('') || '<tr><td colspan="8" class="p-8 text-center text-pwc-grey">No candidates match this search/filter.</td></tr>';
  $('summaryResultCount').textContent = `Showing ${rows.length} of ${all.length} candidates. Ranking is based on JD fit, not age or eligibility status.`;
  icons();
}
function exportHighLevelSummary() {
  if (!state.analysisResult) return;
  const rows = [['Rank','Candidate','Current role','JD fit','Fit classification','Past experience','Total experience','Eligibility','Eligibility source','Review reason']];
  [...cands()].forEach(c => {
    const ex = getExtra(c).employment.entries || [], e = effectiveElig(c);
    rows.push([c.rank,c.name,c.currentRoleTitle,c.overallFitScore,c.qualificationStatus,ex.map(x=>`${x.company || x.companyName || ''}: ${x.title || x.roleTitle || ''} (${x.period || x.dates || x.tenure || ''})`).join(' | '),yrsTxt(getExtra(c).employment.totalMonths,getExtra(c).employment.totalEstimated),ELIG_LABEL[e.status],e.source,e.reason]);
  });
  // candidates write their own CVs: a text cell starting with = + - @ tab or CR would run as a formula in Excel or Sheets, so prefix it with '
  const cell = v => { if (typeof v === 'number') return String(v); const s = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replace(/"/g,'""')}"`; };
  const csv = rows.map(r => r.map(cell).join(',')).join('\r\n');
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})); a.href=url; a.download='TalentLens_High_Level_Candidate_Summary.csv'; a.click(); URL.revokeObjectURL(url);
}

function renderSidebarSub() {
  const el = $('sideSub'); if (!el) return; const show = state.tab === 'reports'; el.classList.toggle('hidden', !show); if (!show) return;
  el.innerHTML = REPORT_TABS.map(t => `<button type="button" onclick="goReports('${t.id}');toggleSidebar(false)" class="${state.reportTab === t.id ? 'on' : ''}" aria-current="${state.reportTab === t.id}">${t.label}</button>`).join('');
}
const expYears = c => { const e = getExtra(c).employment; return e.totalMonths == null ? null : e.totalMonths / 12; };
const relYears = c => { const e = getExtra(c).employment; return e.relevantMonths == null ? null : e.relevantMonths / 12; };
const yrsTxt = (m, est) => m == null ? 'Not Available' : fmtDur(m, est);
function ageChip(c) {
  const a = getExtra(c).age, ck = ageCheck(a, state.ageCrit);
  const tone = ck.needsVerification ? 'bg-amber-50 text-amber-900 border-amber-300' : 'bg-amber-50 text-amber-900 border-amber-300';
  const txt = ck.needsVerification ? (a.status === 'unavailable' ? 'Age Not Verified' : `Age ${ageLabel(a)}: verify`) : `Age ${a.status === 'unavailable' ? 'Not Available' : ageLabel(a)}`;
  return `<span class="inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-semibold ${tone}" title="${esc(ck.label + (a.basis ? ' | ' + a.basis : ''))}">${esc(txt)}</span>`;
}
const chip = t => `<span class="inline-flex items-center px-2 py-0.5 rounded-full border border-pwc-line bg-pwc-light text-[11px] font-semibold text-pwc-slate">${t}</span>`;


function animateKPI(el, targetText) {
  if (!el) return;
  const raw = String(targetText);
  const match = raw.match(/^([\d,]+)(.*)$/);
  if (!match) { el.textContent = raw; return; }
  const target = Number(match[1].replace(/,/g,''));
  if (!Number.isFinite(target) || target === 0) { el.textContent = raw; return; }
  const suffix = match[2] || '';
  const start = performance.now(), duration = 650;
  el.textContent = '0' + suffix;
  const tick = now => {
    const p = Math.min(1,(now-start)/duration), eased = 1-Math.pow(1-p,3);
    el.textContent = Math.round(target*eased).toLocaleString('en-US') + suffix;
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function renderOverview() {
  const data = state.analysisResult, c = data.candidates, top = c.find(x=>x.rank===1), n = c.length;
  const eff = c.map(effectiveElig), cnt = s => eff.filter(e => e.status === s).length, rec = s => eff.filter(e => e.status === s && e.source === 'recruiter').length;
  const optimal = c.filter(x => x.qualificationStatus === 'Optimal Fit').length;
  animateKPI($('kpiTotal'), n); $('kpiTotalSub').innerText = 'CVs analysed in this engagement';
  animateKPI($('kpiEligible'), cnt('eligible')); $('kpiEligibleSub').innerText = `${rec('eligible')} recruiter-confirmed`;
  animateKPI($('kpiIneligible'), cnt('ineligible')); $('kpiIneligibleSub').innerText = `${rec('ineligible')} recruiter-confirmed · ${cnt('pending')} pending review`;
  $('kpiTopCandidate').innerText = top ? top.name : '—'; $('kpiTopScore').innerText = top ? `${top.overallFitScore}% match` : 'No eligible candidates';
  animateKPI($('kpiAvgMatch'), n ? Math.round(c.reduce((a, x) => a + x.overallFitScore, 0) / n) + '%' : '—');
  animateKPI($('kpiOptimalCount'), `${optimal} / ${n}`);
  $('kpiOverCount').innerText = c.filter(x => x.qualificationStatus === 'Eligible').length; $('kpiUnderCount').innerText = c.filter(x => x.qualificationStatus === 'Ineligible').length;
  const att = attentionCounts(); $('kpiPending').innerText = att.pending; $('kpiAgeVerify').innerText = att.ageVerify; $('kpiConfirmed').innerText = eff.filter(e => e.source === 'recruiter').length;
  $('executiveSummaryText').innerText = data.executiveSummary;
  const steps = [['CVs screened', n], ['Mandatory criteria not failed', c.filter(x => mandatoryAssessment(x).state !== 'fail').length], ['Not marked ineligible', n - cnt('ineligible')], ['Optimal-fit candidates (90%+)', optimal]];
  $('funnelBars').innerHTML = steps.map(([l, v]) => `<div><div class="flex justify-between text-xs mb-1"><span class="font-semibold">${l}</span><span class="num font-bold">${v}</span></div><div class="h-2.5 rounded-full bg-pwc-light"><div class="h-2.5 rounded-full bg-pwc-orange" style="width:${n ? v / n * 100 : 0}%"></div></div></div>`).join('');
  if (typeof Chart === 'undefined') return;
  const mk = (key, id, cfg) => { if (state.charts[key]) state.charts[key].destroy(); state.charts[key] = new Chart($(id).getContext('2d'), cfg); };
  const grid = { grid: { color: '#efedea', drawTicks: false }, border: { display: false } };
  const base = { responsive: true, maintainAspectRatio: false, color: '#484644',
    font: { family: getComputedStyle(document.body).fontFamily, size: 12 },
    animation: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? false : { duration: 450, easing: 'easeOutQuart' } };
  const ring = { ...base, cutout: '74%', plugins: { legend: { position: 'bottom',
    labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 9, padding: 14,
      generateLabels(chart) {
        const labels = Chart.overrides.doughnut.plugins.legend.labels.generateLabels(chart);
        return labels.map(item => ({ ...item, text: item.text + '  ' + chart.data.datasets[0].data[item.index] }));
      }
    } }, tooltip: { callbacks: { label: item => item.label + ': ' + item.raw + ' of ' + n } } } };
  mk('bar', 'overviewBarChart', { type: 'bar', data: { labels: c.map(x => x.name), datasets: [{ label: 'JD match score (%)', data: c.map(x => x.overallFitScore), backgroundColor: c.map(x => x.qualificationStatus === 'Optimal Fit' ? '#FD5108' : x.qualificationStatus === 'Eligible' ? '#F6B26B' : '#9A9A9A'), borderRadius: 8, maxBarThickness: 40 }] },
    options: { ...base, plugins: { legend: { display: false }, tooltip: { callbacks: { afterLabel: ctx => 'Status: ' + c[ctx.dataIndex].qualificationStatus } } }, scales: { y: { beginAtZero: true, max: 100, ticks: { stepSize: 20, callback: v => v + '%' }, ...grid }, x: { ticks: { maxRotation: 25, autoSkip: true }, grid: { display: false } } } } });
  const tier = s => c.filter(x => x.qualificationStatus === s).length;
  mk('doughnut', 'tierDoughnutChart', { type: 'doughnut', data: { labels: ['Optimal Fit', 'Eligible', 'Ineligible'], datasets: [{ data: [tier('Optimal Fit'), tier('Eligible'), tier('Ineligible')], backgroundColor: ['#fd5108', '#ffb600', '#545454'], borderWidth: 3, borderColor: '#fff', hoverOffset: 5 }] }, options: ring });
  mk('elig', 'eligDoughnutChart', { type: 'doughnut', data: { labels: ['Eligible', 'Ineligible', 'Pending Review'], datasets: [{ data: [cnt('eligible'), cnt('ineligible'), cnt('pending')], backgroundColor: ['#276451', '#545454', '#ffb600'], borderWidth: 3, borderColor: '#fff', hoverOffset: 5 }] }, options: ring });
  const bins = (vals, edges, labels) => { const out = new Array(labels.length).fill(0); vals.forEach(v => { let i = edges.findIndex(e => v < e); if (i < 0) i = labels.length - 1; out[i]++; }); return out; };
  const years = c.map(expYears), known = years.filter(v => v != null), unk = years.length - known.length;
  const eLab = ['0-2 yrs', '3-5 yrs', '6-10 yrs', '11-15 yrs', '16+ yrs', 'Not available'], eVal = [...bins(known, [3, 6, 11, 16], eLab.slice(0, 5)), unk];
  mk('exp', 'expDistChart', { type: 'bar', data: { labels: eLab, datasets: [{ data: eVal, backgroundColor: eLab.map((_, i) => i === 5 ? '#b5b2b0' : '#44403e'), borderRadius: 6, maxBarThickness: 40 }] }, options: { ...base, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 }, ...grid }, x: { grid: { display: false } } } } });
  const qLab = ['Doctorate', "Master's / MBA", "Bachelor's", 'Diploma', 'Not detected'], lv = c.map(x => highestLevel(getExtra(x).educationDetail));
  mk('qual', 'qualDistChart', { type: 'bar', data: { labels: qLab, datasets: [{ data: [4, 3, 2, 1, 0].map(l => lv.filter(v => v === l).length), backgroundColor: '#FD5108', borderRadius: 6, maxBarThickness: 40 }] }, options: { ...base, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 }, ...grid }, x: { grid: { display: false } } } } });
  const sLab = ['0–19', '20–39', '40–59', '60–79', '80–100'];
  mk('score', 'scoreDistChart', { type: 'bar', data: { labels: sLab, datasets: [{ data: bins(c.map(x => x.overallFitScore), [20, 40, 60, 80], sLab), backgroundColor: ['#ece6e1','#f9c8a8','#ffab70','#ff803d','#d04a02'], borderRadius: 6, maxBarThickness: 40 }] }, options: { ...base, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 }, ...grid }, x: { grid: { display: false } } } } });
  const pts = c.map(x => ({ x: expYears(x), y: x.overallFitScore, n: x.name })).filter(p => p.x != null);
  mk('scatter', 'scatterChart', { type: 'scatter', data: { datasets: [{ label: 'Candidates', data: pts, backgroundColor: pts.map(p => 'rgba(244,119,33,.78)'), pointRadius: 5, pointHoverRadius: 8, borderColor: "#fff", borderWidth: 1.5 }] },
    options: { ...base, plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => `${ctx.raw.n}: ${ctx.raw.x.toFixed(1)} yrs experience, ${ctx.raw.y}% match` } } }, scales: { x: { title: { display: true, text: 'Total experience (years)' }, ...grid }, y: { min: 0, max: 100, title: { display: true, text: 'JD match (%)' }, ...grid } } } });
}

// ---------- Ranking list (algorithm and scores untouched; presentation + filters only) ----------
function passesRankFilters(c) {
  const ef = $('rankEligFilter') ? $('rankEligFilter').value : '', af = $('rankAgeFilter') ? $('rankAgeFilter').value : '';
  if (ef) { const e = effectiveElig(c); if (ef === 'recruiter' ? e.source !== 'recruiter' : e.status !== ef) return false; }
  if (af && !(af === 'verify' ? ageCheck(getExtra(c).age, state.ageCrit).needsVerification : getExtra(c).age.status === af)) return false;
  return true;
}
function applyRankFilters() { renderRankingList(state.analysisResult); filterCandidates(state.activeFilter || 'ALL'); }
function renderRankingList(data) {
  const b = { ai: ['AI-evaluated', 'bg-emerald-50 text-emerald-700 border-emerald-200'], local: ['Local engine: evidence-based estimates, AI not used', 'bg-amber-50 text-amber-800 border-amber-200'] }[data.engine] || ['', ''];
  const eb = $('engineBadge'); eb.innerText = b[0]; eb.className = 'self-start px-2.5 py-1 rounded-full border text-[11px] font-semibold ' + b[1];
  const list = data.candidates.filter(passesRankFilters);
  const note = $('rankFilterNote'); if (note) note.innerText = list.length === data.candidates.length ? '' : `Showing ${list.length} of ${data.candidates.length} candidates. Ranks are unchanged.`;
  // three groups by eligibility (a recruiter's decision counts), each keeping rank order
  const GROUPS = [['eligible', 'Eligible', 'Eligible under the current checks and recruiter decisions.', 'text-emerald-800'], ['pending', 'Needs your check', 'Held or awaiting verification. See Shortlist Review for details.', 'text-amber-800'], ['ineligible', 'Not eligible', 'Rejected by the recruiter or ineligible under the current checks.', 'text-rose-800']];
  const failing = c => (c.mandatoryChecks || []).filter(m => m.status !== 'met').map(m => `${m.status === 'not_met' ? 'Not met' : 'Unclear'}: ${m.requirement}`);
  const ordered = GROUPS.flatMap(([st]) => list.filter(c => effectiveElig(c).status === st));
  let lastGroup = null;
  $('rankingList').innerHTML = ordered.length ? ordered.map(c => { const x = getExtra(c), m = mandatoryAssessment(c), id = esc(c.id), st = effectiveElig(c).status, g = GROUPS.find(G => G[0] === st), n = ordered.filter(o => effectiveElig(o).status === st).length;
    const head = st !== lastGroup ? `<li class="pt-5 pb-2 border-b-2 border-pwc-line list-none"><h4 class="text-sm font-bold ${g[3]}">${g[1]} (${n})</h4><p class="text-[11px] text-pwc-grey">${g[2]}</p></li>` : ''; lastGroup = st;
    const why = st !== 'eligible' && effectiveElig(c).reason ? `<div class="pl-11 mt-1.5 text-xs ${g[3]}">${esc(effectiveElig(c).reason)}</div>` : st !== 'eligible' && failing(c).length ? `<div class="pl-11 mt-1.5 text-[11px] ${g[3]}">${failing(c).slice(0, 3).map(esc).join('<br>')}</div>` : '';
    const copyFlag = c.jdCopy ? `<div class="pl-11 mt-1.5 text-[11px] text-rose-800 font-semibold">⚠ ${c.jdCopy.words} words of this CV repeat the job description. That text was given no credit.</div>` : '';
    return head + `<li class="py-4 border-b border-pwc-line last:border-0">
    <div class="flex items-center gap-3"><span class="w-8 h-8 rounded-full bg-pwc-charcoal text-white text-sm font-bold flex items-center justify-center shrink-0">${c.rank}</span>
      <div class="min-w-0 flex-1"><button type="button" onclick="openAssessment('${id}','overview')" class="text-sm font-bold truncate hover:text-pwc-burgundy text-left max-w-full">${esc(c.name)}</button> <span class="text-[10px] font-medium text-pwc-grey">${id}</span><div class="text-[11px] text-pwc-grey truncate">${esc((x.employment.current && x.employment.current.title) || c.currentRoleTitle)}${x.employment.current && x.employment.current.employer ? ' · ' + esc(x.employment.current.employer) : ''}</div></div>
      ${getBadge(c.qualificationStatus)}<span class="text-lg font-bold text-pwc-burgundy w-14 text-right num">${c.overallFitScore}%</span></div>
    ${why}${copyFlag}
    <div class="pl-11 mt-2 flex flex-wrap items-center gap-1.5">${chip('Total exp: <strong>' + yrsTxt(x.employment.totalMonths, x.employment.totalEstimated) + '</strong>')}${chip('Relevant: <strong>' + yrsTxt(x.employment.relevantMonths, x.employment.totalEstimated) + '</strong>')}${ageChip(c)}${chip('Mandatory: <strong>' + esc(m.label) + '</strong>')}${eligBadge(c)}</div>
    <div class="pl-11 mt-2.5">${eligControl(c)}</div>
    <details class="pl-11 mt-2" ${c.rank === 1 ? 'open' : ''}><summary class="cursor-pointer text-xs font-bold text-pwc-burgundy">Ranking rationale for ${esc(c.name)}</summary>
      <div class="mt-2 text-xs text-pwc-slate space-y-2"><ul class="list-disc list-inside space-y-1">${c.ranking.reasons.map(r => `<li>${esc(r)}</li>`).join('')}</ul>
      ${c.ranking.compare.length ? `<div class="rounded-xl bg-pwc-light p-2.5 space-y-1"><strong class="text-pwc-charcoal">Head-to-head</strong>${c.ranking.compare.map(r => `<p>${esc(r)}</p>`).join('')}</div>` : ''}
      ${c.strengths.length ? `<div><strong class="text-pwc-charcoal">Evidence for strengths</strong><ul class="list-disc list-inside">${c.strengths.map(r => `<li>${esc(r)}</li>`).join('')}</ul></div>` : ''}
      ${c.gaps.length ? `<div><strong class="text-pwc-charcoal">Gaps / risks</strong><ul class="list-disc list-inside">${c.gaps.map(r => `<li>${esc(r)}</li>`).join('')}</ul></div>` : ''}
      <button type="button" onclick="openAssessment('${id}','matching')" class="text-xs font-bold text-pwc-burgundy hover:underline">Open full assessment →</button></div></details>
    <details class="pl-11 mt-2"><summary class="cursor-pointer text-xs font-bold text-pwc-burgundy">Past experience (${x.employment.entries.length})</summary>${expMiniTable(c)}</details></li>`; }).join('') : '<li class="py-6 text-center text-xs text-pwc-grey">No candidates match these filters.</li>';
}
function renderCandidateCards(filterStatus) {
  const grid = $('candidateCardsGrid'), all = cands();
  const list = all.filter(c => (filterStatus === 'ALL' || c.qualificationStatus === filterStatus) && passesRankFilters(c));
  if (!list.length) { grid.innerHTML = `<div class="col-span-full text-center py-8 bg-white rounded-2xl border border-pwc-line text-xs text-pwc-grey">No candidates match the current filters.</div>`; return; }
  grid.innerHTML = list.map(c => {
    const m = mandatorySummary(c), r = finResultFor(c), id = esc(c.id), x = getExtra(c);
    return `<div class="glass-card p-5 flex flex-col justify-between ${c.rank === 1 ? 'ring-2 ring-pwc-orange/70' : ''}"><div>
      <div class="flex items-start justify-between gap-3"><div><div class="flex items-center gap-2 flex-wrap"><h4 class="text-base font-bold"><span class="text-pwc-burgundy">${c.rank === '—' ? 'Unranked' : '#' + c.rank}</span> ${esc(c.name)}</h4>${c.rank === 1 ? '<span class="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full bg-pwc-orange text-black">Best fit</span>' : ''}${c.checks && c.checks.length ? `<span class="px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-100 text-amber-900" title="${esc(c.checks.join(' | '))}">⚠ Review data</span>` : ''}</div>
        <p class="text-xs text-pwc-grey mt-0.5">${esc(c.currentRoleTitle)} • <strong>${yrsTxt(x.employment.totalMonths, x.employment.totalEstimated)}</strong> total exp. • ${id}</p></div>
        <div class="text-right shrink-0"><div class="text-xl font-bold text-pwc-burgundy num">${c.overallFitScore}%</div><span class="text-[10px] uppercase tracking-wider text-pwc-grey">JD match</span></div></div>
      <div class="mt-3 flex flex-wrap items-center gap-1.5">${getBadge(c.qualificationStatus)}${eligBadge(c)}${ageChip(c)}</div>
      <div class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-pwc-slate"><span>Total exp: <strong>${yrsTxt(x.employment.totalMonths, x.employment.totalEstimated)}</strong></span><span>Relevant: <strong>${yrsTxt(x.employment.relevantMonths, x.employment.totalEstimated)}</strong></span><span>Mandatory: <strong>${m.total ? m.met + '/' + m.total + ' met' : 'n/a'}</strong></span><span>ROI: <strong>${r && r.roi != null ? fmtSigned(r.roi) : 'not entered'}</strong></span></div>
      <div class="mt-3 flex flex-wrap gap-1.5">${c.coreCompetencies.map(k => `<span class="px-2 py-0.5 rounded-full bg-pwc-light text-[11px] font-medium">${esc(k)}</span>`).join('')}</div>
      <div class="mt-3.5 p-3 rounded-xl bg-pwc-surface border border-pwc-line text-xs text-pwc-slate space-y-2">
        <div><strong class="text-pwc-charcoal block mb-0.5">Ranking rationale</strong><span>${esc(c.ranking.compare[0] || c.ranking.reasons[0])}</span></div>
        <div><strong class="text-pwc-charcoal block mb-0.5">Qualification rationale</strong><span>${esc(c.qualificationRationale)}</span></div>
        ${c.bestFitRationale ? `<div class="pt-2 border-t border-pwc-line text-pwc-burgundy"><strong class="block mb-0.5">Why best fit</strong><span>${esc(c.bestFitRationale)}</span></div>` : ''}</div></div>
      <div class="mt-4 pt-3 border-t border-pwc-line flex flex-wrap items-center justify-between gap-2">
        <button onclick="openAssessment('${id}','overview')" class="text-xs font-bold hover:text-pwc-burgundy">Open assessment</button>
        <button onclick="benchFocus('${id}')" class="text-xs font-bold text-pwc-burgundy">Benchmark</button>
        <button onclick="openCBA('${id}');switchTab('cba')" class="text-xs font-bold hover:text-pwc-burgundy">Cost-benefit</button></div></div>`;
  }).join('');
}

// ---------- Candidate profile (sections A-C) ----------
const initials = n => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
function ringSvg(p) { const r = 52, C = 2 * Math.PI * r; return `<svg viewBox="0 0 120 120" class="w-32 h-32" role="img" aria-label="AI match score ${p} percent"><circle cx="60" cy="60" r="${r}" fill="none" stroke="#ECE9E3" stroke-width="10"/><circle cx="60" cy="60" r="${r}" fill="none" stroke="#FD5108" stroke-width="10" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - p / 100)).toFixed(1)}" transform="rotate(-90 60 60)"/><text x="60" y="60" text-anchor="middle" font-size="24" font-weight="700" fill="#2D2D2D">${p}%</text><text x="60" y="78" text-anchor="middle" font-size="9" fill="#6B6B6B">AI MATCH</text></svg>`; }
function tenureParts(t) {
  const p = parseTenure(t), f = k => k ? (k.m != null ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][k.m] + ' ' + k.y : String(k.y)) : '';
  return [f(p.start) || 'Not Available', p.present ? 'Present' : (f(p.end) || 'Not Available')];
}
const NA = '<span class="text-pwc-grey italic">Not Available</span>';


// ---------- Eligibility assessment (section E): four separate things shown separately ----------
function assessEligibility(c) {
  const ma = mandatoryAssessment(c), a = getExtra(c).age, ck = ageCheck(a, state.ageCrit), man = getManual(c.id), ef = effectiveElig(c), id = esc(c.id), crit = state.ageCrit;
  const panel = (t, body) => `<div class="glass-card p-6 text-xs space-y-2"><h3 class="font-serif text-base font-bold">${t}</h3>${body}</div>`;
  const reqs = c.mandatoryChecks.length ? `<ul class="space-y-1.5">${c.mandatoryChecks.map((q, i) => { const o = (getReview(c.id).overrides || {})[i], st = o === 'confirmed' ? 'met' : o === 'not_met' ? 'not_met' : q.status; return `<li class="flex gap-2"><span class="font-bold ${st === 'met' ? 'text-emerald-700' : st === 'not_met' ? 'text-rose-700' : 'text-amber-700'}">${{ met: '✓ Met', not_met: '✗ Not met', unclear: '? Unclear' }[st]}</span><span>${esc(q.requirement)}</span></li>`; }).join('')}</ul>` : '<p class="text-pwc-grey">No mandatory criteria were identified in the JD.</p>';
  return `<div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
  ${panel('1. AI screening outcome', `<p>${getBadge(c.qualificationStatus)} <span class="ml-1">JD match <strong>${c.overallFitScore}%</strong> · rank ${c.rank === '—' ? 'Unranked' : '#' + c.rank}</span></p><p class="text-pwc-slate">${esc(c.qualificationRationale)}</p><p class="text-pwc-grey">This result is stored separately and is never overwritten by recruiter decisions.</p>`)}
  ${panel('2. Mandatory criteria assessment', `<p class="font-bold">${esc(ma.label)}</p>${reqs}<p class="text-pwc-grey">Recruiters can confirm individual criteria in the Recruiter Review tab.</p>`)}
  ${assessEligibilityAgePanel(c)}
  ${panel('4. Recruiter-confirmed eligibility', `<p class="text-pwc-slate">Select a decision to override the automated result. You can change or clear it at any time.</p>${eligControl(c)}<label for="elReason" class="block font-semibold mt-2">Reason or comment (optional, recommended when marking ineligible)</label><textarea id="elReason" rows="3" maxlength="500" onchange="setManualReason('${id}',this.value)" class="w-full px-3 py-2 rounded-xl border border-pwc-line text-sm">${esc(man ? man.reason : '')}</textarea>${man ? `<p class="text-pwc-grey">Decision recorded ${esc(new Date(man.at).toLocaleString())}.</p>` : '<p class="text-pwc-grey">No recruiter decision yet.</p>'}`)}
  <div class="lg:col-span-2 glass-card p-6 text-xs space-y-2"><h3 class="font-serif text-base font-bold">Effective eligibility used in reports</h3><p>${eligBadge(c)}</p><p class="text-pwc-slate">Automated suggestion: <strong>${ELIG_LABEL[ef.auto.status]}</strong> (${esc(ef.auto.why.join('; '))}).${ef.source === 'recruiter' ? ' The recruiter decision takes precedence in all views.' : ' No recruiter decision has been made, so the automated suggestion is shown.'}</p></div></div>`;
}
