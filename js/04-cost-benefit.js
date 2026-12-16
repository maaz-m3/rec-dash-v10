// =========================================================================
// TALENTLENS: COST-BENEFIT ENGINE (deterministic, PKR) + PANEL + COMPARISON
// =========================================================================
const FinEngine = {
  toNum(v) { if (v === '' || v == null) return null; const n = Number(String(v).replace(/,/g, '').trim()); return Number.isFinite(n) ? n : NaN; },
  validate(raw) {
    const errors = {}, clean = {};
    const num = (k, label, { min = 0, max = 1e10 } = {}) => {
      const n = this.toNum(raw[k]);
      if (n === null) { clean[k] = null; return; }
      if (Number.isNaN(n)) errors[k] = `${label}: enter a valid number`;
      else if (n < min) errors[k] = `${label}: must be at least ${min}`;
      else if (n > max) errors[k] = `${label}: value is too large`;
      else clean[k] = n;
    };
    num('roleSalary', 'Expected role salary'); num('candSalary', 'Candidate expected salary');
    num('agencyPct', 'Agency fee %', { max: 30 }); num('multiplier', 'Revenue multiplier', { min: 1, max: 5 }); num('otherCosts', 'Additional costs');
    if (clean.agencyPct == null && !errors.agencyPct) clean.agencyPct = 0;
    if (clean.otherCosts == null && !errors.otherCosts) clean.otherCosts = 0;
    if (clean.multiplier == null && !errors.multiplier) clean.multiplier = 1;
    return { ok: !Object.keys(errors).length, errors, clean };
  },
  // Annual Salary Variance = Role Salary - Candidate Salary; Agency Fee = Candidate Salary x %;
  // Total First-Year Cost = Candidate Salary + Fee + Other; Revenue = Candidate Salary x Multiplier;
  // Net Benefit = Revenue - Total Cost; ROI = Net / Total x 100; Variance % = Variance / Role Salary x 100
  compute(c) {
    const ok = v => typeof v === 'number' && Number.isFinite(v);
    const r = { roleSalary: ok(c.roleSalary) && c.roleSalary > 0 ? c.roleSalary : null, candSalary: ok(c.candSalary) && c.candSalary > 0 ? c.candSalary : null,
      variance: null, variancePct: null, agencyFee: null, otherCosts: ok(c.otherCosts) ? c.otherCosts : 0, recruitCost: null, totalCost: null, revenue: null, net: null, roi: null,
      agencyPct: ok(c.agencyPct) ? c.agencyPct : 0, multiplier: ok(c.multiplier) ? c.multiplier : null };
    if (r.roleSalary != null && r.candSalary != null) { r.variance = r.roleSalary - r.candSalary; r.variancePct = (r.variance / r.roleSalary) * 100; }
    if (r.candSalary != null) {
      r.agencyFee = r.candSalary * r.agencyPct / 100;
      r.recruitCost = r.agencyFee + r.otherCosts;
      r.totalCost = r.candSalary + r.recruitCost;
      if (r.multiplier != null) {
        r.revenue = r.candSalary * r.multiplier; r.net = r.revenue - r.totalCost;
        r.roi = r.totalCost > 0 ? (r.net / r.totalCost) * 100 : null;
      }
    }
    return r;
  }
};

const finKey = cid => `fin:${state.jobId}:${cid}`;
function annualise(raw) { const r = { ...raw }; if (r.salaryMode === 'monthly') { const m = FinEngine.toNum(r.candMonthly); r.candSalary = (m == null || Number.isNaN(m)) ? (m === null ? '' : 'x') : m * 12; } return r; }
function finDefaults() { return { roleSalary: Store.get(`role:${state.jobId}`, '') || '', salaryMode: 'annual', candSalary: '', candMonthly: '', agencyPct: 0, multiplier: 1, otherCosts: '' }; }
const loadFin = cid => ({ ...finDefaults(), ...(Store.get(finKey(cid), {}) || {}) });
function finResultFor(c) {
  const raw = loadFin(c.id); const v = FinEngine.validate(annualise(raw));
  if (!v.ok || !(v.clean.candSalary > 0)) return null;
  return FinEngine.compute(v.clean);
}

function cbaTemplate(c, u) {
  const inp = 'w-full px-3 py-2 rounded-lg border border-pwc-line text-sm font-semibold focus:border-pwc-orange num';
  return `<div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
  <div class="lg:col-span-5 glass-card rounded-2xl p-6 space-y-5">
    <div><span class="eyebrow">Financial inputs (PKR)</span><h3 class="font-serif text-lg font-bold">${esc(c.name)} <span class="text-xs font-sans font-medium text-pwc-grey">${esc(c.id)}</span></h3>
      <p class="text-xs text-pwc-grey mt-1">Annual figures unless stated. Inputs are saved against this candidate and job.</p></div>
    <div><label for="${u}-role" class="block text-xs font-semibold text-pwc-slate mb-1">Expected role salary (annual budget)</label><input id="${u}-role" data-f="roleSalary" inputmode="numeric" placeholder="e.g. 2,500,000" class="${inp}"></div>
    <div><div class="flex items-center justify-between mb-1"><label for="${u}-cand" class="block text-xs font-semibold text-pwc-slate">Candidate expected salary</label>
        <div role="group" aria-label="Salary entry mode" class="inline-flex rounded-lg border border-pwc-line overflow-hidden text-[11px] font-bold"><button type="button" data-f="modeAnnual" class="px-2.5 py-1">Annual</button><button type="button" data-f="modeMonthly" class="px-2.5 py-1">Monthly</button></div></div>
      <input id="${u}-cand" data-f="candSalary" inputmode="numeric" placeholder="Annual, e.g. 2,000,000" class="${inp}">
      <input id="${u}-candm" data-f="candMonthly" inputmode="numeric" placeholder="Monthly, e.g. 166,667" aria-label="Candidate expected monthly salary" class="${inp} hidden">
      <p data-f="annualised" class="text-[11px] text-pwc-grey mt-1"></p></div>
    <div><div class="flex justify-between text-xs font-semibold text-pwc-slate mb-1"><label for="${u}-agency">Recruitment agency fee (% of expected salary)</label><span data-f="agencyLabel" class="text-pwc-burgundy font-bold num">0%</span></div>
      <input id="${u}-agency" type="range" data-f="agencySlider" min="0" max="30" step="0.5" value="0" class="w-full" aria-label="Agency fee percentage">
      <div class="flex items-center gap-2 mt-1"><input data-f="agencyPct" inputmode="decimal" aria-label="Agency fee percentage (number)" class="${inp} !w-24"><span class="text-xs text-pwc-grey">% = <strong data-f="agencyFeeText" class="num text-pwc-charcoal">PKR 0</strong></span></div></div>
    <div><div class="flex justify-between text-xs font-semibold text-pwc-slate mb-1"><label for="${u}-mult">Revenue multiplier (assumption)</label><span data-f="multLabel" class="text-pwc-burgundy font-bold num">1.0x</span></div>
      <input id="${u}-mult" type="range" data-f="multSlider" min="1" max="5" step="0.1" value="1" class="w-full" aria-label="Revenue multiplier">
      <div class="flex items-center gap-2 mt-1"><input data-f="multiplier" inputmode="decimal" aria-label="Revenue multiplier (number)" class="${inp} !w-24"><span class="text-xs text-pwc-grey">x annual expected salary</span></div>
      <p class="text-[11px] text-pwc-grey mt-1">Scenario assumption: projected annual revenue = expected salary × multiplier. It is not a measure of actual productivity.</p></div>
    <div><label for="${u}-other" class="block text-xs font-semibold text-pwc-slate mb-1">Additional one-off recruitment costs (verification, onboarding, admin)</label><input id="${u}-other" data-f="otherCosts" inputmode="numeric" placeholder="e.g. 150,000" class="${inp}"></div>
    <p data-f="errors" role="alert" class="text-xs text-rose-700 font-semibold"></p>
    <div class="flex items-center gap-3"><button type="button" data-f="reset" class="text-xs font-semibold px-3 py-1.5 rounded-lg border border-pwc-line hover:border-pwc-orange">Reset inputs</button><span data-f="saved" class="text-[11px] text-pwc-grey"></span></div>
  </div>
  <div class="lg:col-span-7 space-y-6">
    <div data-f="kpis" aria-live="polite" class="grid grid-cols-2 xl:grid-cols-4 gap-3"></div>
    <div class="glass-card rounded-2xl p-5"><h4 class="text-sm font-bold mb-3">How the numbers fit together</h4><div data-f="breakdown" class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs"></div></div>
    <div class="glass-card rounded-2xl p-5"><h4 class="text-sm font-bold mb-1">First-year cost vs projected revenue</h4><div class="relative h-56"><canvas data-f="chart" role="img" aria-label="Stacked bar comparing first-year hiring cost with projected annual revenue"></canvas></div>
      <p data-f="note" class="mt-3 text-xs text-pwc-slate leading-relaxed"></p></div>
  </div>
</div>`;
}

function renderCBA(root, cand) {
  if (root._chart) { root._chart.destroy(); root._chart = null; }
  const u = 'u' + Math.random().toString(36).slice(2, 6);
  root.innerHTML = cbaTemplate(cand, u);
  const f = k => root.querySelector(`[data-f="${k}"]`);
  const raw = loadFin(cand.id);
  const fmtIn = v => { const n = FinEngine.toNum(v); return (n == null || Number.isNaN(n)) ? (v == null ? '' : String(v)) : nf(n); };
  f('roleSalary').value = fmtIn(raw.roleSalary); f('candSalary').value = fmtIn(raw.candSalary); f('candMonthly').value = fmtIn(raw.candMonthly);
  f('agencyPct').value = raw.agencyPct; f('agencySlider').value = clamp(+raw.agencyPct || 0, 0, 30);
  f('multiplier').value = raw.multiplier; f('multSlider').value = clamp(+raw.multiplier || 1, 1, 5); f('otherCosts').value = fmtIn(raw.otherCosts);
  let mode = raw.salaryMode === 'monthly' ? 'monthly' : 'annual';

  const setMode = m => {
    mode = m; f('candSalary').classList.toggle('hidden', m === 'monthly'); f('candMonthly').classList.toggle('hidden', m !== 'monthly');
    [['modeAnnual', 'annual'], ['modeMonthly', 'monthly']].forEach(([k, v]) => { const b = f(k); b.className = 'px-2.5 py-1 ' + (m === v ? 'bg-pwc-charcoal text-white' : 'bg-white text-pwc-slate'); b.setAttribute('aria-pressed', m === v); });
  };
  const read = () => ({ roleSalary: f('roleSalary').value, salaryMode: mode, candSalary: f('candSalary').value, candMonthly: f('candMonthly').value, agencyPct: f('agencyPct').value, multiplier: f('multiplier').value, otherCosts: f('otherCosts').value });

  const kpi = (label, value, sub, tone) => `<div class="glass-card rounded-xl p-3.5 ${tone || ''}"><div class="text-[11px] font-semibold uppercase text-pwc-grey leading-tight">${label}</div><div class="text-base sm:text-lg font-bold mt-1 num break-words">${value}</div><div class="text-[11px] text-pwc-grey mt-0.5">${sub || ''}</div></div>`;

  const refresh = (save = true) => {
    const rawNow = read(); const ann = annualise(rawNow); const v = FinEngine.validate(ann);
    f('errors').innerText = Object.values(v.errors).join(' · ');
    const r = FinEngine.compute(v.clean);
    f('agencyLabel').innerText = (Number.isFinite(v.clean.agencyPct) ? v.clean.agencyPct : 0) + '%';
    f('multLabel').innerText = (Number.isFinite(v.clean.multiplier) ? v.clean.multiplier : 1).toFixed(1) + 'x';
    f('agencySlider').setAttribute('aria-valuetext', f('agencyLabel').innerText); f('multSlider').setAttribute('aria-valuetext', f('multLabel').innerText);
    f('agencyFeeText').innerText = fmtPKR(r.agencyFee == null ? 0 : r.agencyFee);
    f('annualised').innerText = mode === 'monthly' ? (r.candSalary != null ? `Annualised: ${fmtPKR(r.candSalary)} (monthly × 12)` : 'Enter a monthly salary to annualise (× 12).') : '';
    const missingSal = r.candSalary == null;
    const varTone = r.variance == null ? '' : r.variance >= 0 ? 'border-l-4 border-l-emerald-600' : 'border-l-4 border-l-rose-600';
    f('kpis').innerHTML = [
      kpi('Expected role salary', fmtPKR(r.roleSalary), 'Annual budget'),
      kpi('Candidate expected salary', fmtPKR(r.candSalary), 'Annual'),
      kpi('Annual salary variance', fmtPKR(r.variance), r.variance == null ? 'Needs both salaries' : `${fmtSigned(r.variancePct)} of budget · ${r.variance >= 0 ? 'budget saving' : 'over budget'}`, varTone),
      kpi('Recruitment agency fee', fmtPKR(r.agencyFee), `${r.agencyPct}% of expected salary`),
      kpi('Total first-year hiring cost', fmtPKR(r.totalCost), 'Salary + agency fee + other'),
      kpi('Projected annual revenue', fmtPKR(r.revenue), 'Assumption-based scenario'),
      kpi('Est. first-year net benefit', fmtPKR(r.net), 'Revenue − total cost', r.net == null ? '' : r.net >= 0 ? 'border-l-4 border-l-emerald-600' : 'border-l-4 border-l-rose-600'),
      kpi('Est. first-year ROI', r.roi == null ? '—' : fmtSigned(r.roi), r.roi == null ? 'Needs candidate salary & multiplier' : 'Net benefit ÷ total cost', 'border-l-4 border-l-pwc-orange')
    ].join('');
    const row = (a, b, c) => `<div class="rounded-lg bg-pwc-light p-3"><div class="font-bold text-pwc-charcoal">${a}</div><div class="num text-sm font-bold mt-0.5">${b}</div><div class="text-pwc-grey mt-0.5">${c}</div></div>`;
    f('breakdown').innerHTML = [
      row('Salary budget savings', fmtPKR(r.variance), 'Role budget minus candidate expectation'),
      row('Recruitment expenditure', fmtPKR(r.recruitCost), 'Agency fee + additional one-off costs'),
      row('Projected revenue contribution', fmtPKR(r.revenue), `Scenario: ${r.multiplier == null ? '—' : r.multiplier.toFixed(1) + 'x'} expected salary`),
      row('Net financial benefit & ROI', `${fmtPKR(r.net)} · ${r.roi == null ? '—' : fmtSigned(r.roi)}`, 'Revenue minus total first-year cost')
    ].join('');
    f('note').innerText = missingSal ? 'Enter the candidate’s expected salary to see costs, benefit and ROI. No ROI is shown while required inputs are missing.'
      : `Total first-year cost ${fmtPKR(r.totalCost)} against projected revenue ${fmtPKR(r.revenue)}. This is a scenario based on the multiplier you set, not verified productivity. Read it together with competency fit and mandatory requirements.`;
    drawChart(r);
    if (save) { Store.set(finKey(cand.id), rawNow); if (FinEngine.toNum(rawNow.roleSalary) > 0) Store.set(`role:${state.jobId}`, rawNow.roleSalary); f('saved').innerText = 'Saved'; }
  };
  const drawChart = r => {
    const cv = f('chart'); if (typeof Chart === 'undefined' || !cv) return;
    if (root._chart) root._chart.destroy();
    root._chart = new Chart(cv.getContext('2d'), { type: 'bar',
      data: { labels: ['First-year cost', 'Projected revenue'], datasets: [
        { label: 'Salary', data: [r.candSalary || 0, 0], backgroundColor: '#2D2D2D', stack: 's' },
        { label: 'Agency fee', data: [r.agencyFee || 0, 0], backgroundColor: '#FD5108', stack: 's' },
        { label: 'Other costs', data: [r.otherCosts || 0, 0], backgroundColor: '#FFB600', stack: 's' },
        { label: 'Projected revenue (assumption)', data: [0, r.revenue || 0], backgroundColor: '#0072B2', stack: 's' }] },
      options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, animation: { duration: 250 }, plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: c => `${c.dataset.label}: ${fmtPKR(c.raw)}` } } },
        scales: { x: { stacked: true, ticks: { callback: v => 'PKR ' + (v / 1e6).toFixed(1) + 'M' } }, y: { stacked: true } } } });
  };

  f('modeAnnual').onclick = () => { setMode('annual'); refresh(); };
  f('modeMonthly').onclick = () => { setMode('monthly'); refresh(); };
  ['roleSalary', 'candSalary', 'candMonthly', 'otherCosts'].forEach(k => f(k).addEventListener('input', () => refresh()));
  f('agencySlider').addEventListener('input', () => { f('agencyPct').value = f('agencySlider').value; refresh(); });
  f('agencyPct').addEventListener('input', () => { const n = FinEngine.toNum(f('agencyPct').value); if (n != null && !Number.isNaN(n)) f('agencySlider').value = clamp(n, 0, 30); refresh(); });
  f('multSlider').addEventListener('input', () => { f('multiplier').value = (+f('multSlider').value).toFixed(1); refresh(); });
  f('multiplier').addEventListener('input', () => { const n = FinEngine.toNum(f('multiplier').value); if (n != null && !Number.isNaN(n)) f('multSlider').value = clamp(n, 1, 5); refresh(); });
  f('reset').onclick = () => { Store.del(finKey(cand.id)); renderCBA(root, cand); };
  setMode(mode); refresh(false);
  root._refresh = refresh;
}

// ----- Main Cost-Benefit tab -----
function candOptions(selId) { return cands().map(c => `<option value="${esc(c.id)}"${c.id === selId ? ' selected' : ''}>${c.rank === '—' ? 'Unranked' : '#' + c.rank} ${esc(c.name)} (${esc(c.id)})</option>`).join(''); }
function renderCBATab() {
  if (!state.cbaId || !candById(state.cbaId)) state.cbaId = cands()[0] ? cands()[0].id : null;
  $('cbaCandSelect').innerHTML = candOptions(state.cbaId);
  const c = candById(state.cbaId); if (c) renderCBA($('cbaRoot'), c);
}
function openCBA(id) { state.cbaId = id; renderCBATab(); }

// ----- Financial comparison (Reports & Analytics) -----
function finRowFor(c) {
  const r = finResultFor(c), m = mandatorySummary(c);
  return { c, r, id: c.id, name: c.name, rank: c.rank, fit: c.overallFitScore, status: c.qualificationStatus, mand: m, align: weightedAlignment(c).score,
    salary: r && r.candSalary, variance: r && r.variance, variancePct: r && r.variancePct, agencyFee: r && r.agencyFee, recruitCost: r && r.recruitCost, totalCost: r && r.totalCost, revenue: r && r.revenue, net: r && r.net, roi: r && r.roi };
}
function sortedFinRows(ids, key, dir) {
  const rows = ids.map(candById).filter(Boolean).map(finRowFor);
  const val = x => key === 'rank' ? x.rank : x[key];
  rows.sort((a, b) => {
    const av = val(a), bv = val(b);
    if (av == null && bv == null) return a.rank - b.rank; if (av == null) return 1; if (bv == null) return -1;
    return dir === 'asc' ? av - bv : bv - av;
  });
  return rows;
}
function renderFinPicker() {
  state.fin.selected = state.fin.selected.filter(id => cands().some(c => c.id === id));
  $('finPicker').innerHTML = cands().map(c => `<label class="flex items-center gap-2 text-xs p-2 rounded-lg border border-pwc-line hover:border-pwc-orange cursor-pointer"><input type="checkbox" class="w-4 h-4 accent-[#FD5108]" value="${esc(c.id)}" ${state.fin.selected.includes(c.id) ? 'checked' : ''} onchange="toggleFin(this.value,this.checked)"><span class="font-semibold truncate">${c.rank === '—' ? 'Unranked' : '#' + c.rank} ${esc(c.name)}</span></label>`).join('');
}
function toggleFin(id, on) { const s = new Set(state.fin.selected); on ? s.add(id) : s.delete(id); state.fin.selected = [...s]; state.fin.touched = true; renderFinCompare(true); }
function finTableData(rows) {
  const head = ['Candidate', 'Expected salary', 'Salary variance (PKR)', 'Variance %', 'Agency fee', 'Total hiring cost', 'Projected revenue', 'Net benefit', 'ROI', 'JD match', 'Qualification', 'Mandatory met'];
  const body = rows.map(x => [`${x.name} (${x.id})`, fmtPKR(x.salary), fmtPKR(x.variance), x.variancePct == null ? '—' : fmtSigned(x.variancePct), fmtPKR(x.agencyFee), fmtPKR(x.totalCost), fmtPKR(x.revenue), fmtPKR(x.net), x.roi == null ? '—' : fmtSigned(x.roi), x.fit + '%', x.status, x.mand.total ? `${x.mand.met}/${x.mand.total}` : 'n/a']);
  return { head, body };
}
function renderFinCompare(fromToggle) {
  if (!fromToggle) { if (!state.fin.touched && !state.fin.selected.length) state.fin.selected = cands().map(c => c.id); renderFinPicker(); }
  const rows = sortedFinRows(state.fin.selected, $('finSortKey').value, $('finSortDir').value);
  const t = finTableData(rows);
  const missing = rows.filter(x => !x.r).length;
  $('finCmpTable').innerHTML = `<thead class="bg-pwc-charcoal text-white"><tr>${t.head.map(h => `<th scope="col" class="py-2.5 px-3 font-semibold whitespace-nowrap">${h}</th>`).join('')}</tr></thead>
    <tbody class="divide-y divide-pwc-line bg-white">${rows.map((x, i) => `<tr class="hover:bg-pwc-surface"><th scope="row" class="py-2.5 px-3 text-left font-bold whitespace-nowrap">${esc(x.name)}<div class="text-[10px] font-normal text-pwc-grey">${esc(x.id)} · ${x.rank === '—' ? 'Unranked' : 'Shortlist #' + x.rank}</div></th>${t.body[i].slice(1).map((v, k) => `<td class="py-2.5 px-3 num whitespace-nowrap ${k === 7 && x.roi != null ? (x.roi >= 0 ? 'text-emerald-700 font-bold' : 'text-rose-700 font-bold') : ''}">${esc(v)}</td>`).join('')}</tr>`).join('') || '<tr><td class="p-4 text-pwc-grey" colspan="12">Select at least one candidate.</td></tr>'}</tbody>`
    + (missing ? `<caption class="caption-bottom text-left text-[11px] text-pwc-grey p-2">${missing} candidate(s) have no salary inputs yet. Enter them in Cost-Benefit Analysis.</caption>` : '');
}
function renderFinPickerIfNeeded() { const el = $('finPicker'), sig = cands().map(c => c.id).join(','); if (el.dataset.sig !== sig) { state.fin.selected = state.fin.selected.filter(id => cands().some(c => c.id === id)); renderFinPicker(); el.dataset.sig = sig; } }
