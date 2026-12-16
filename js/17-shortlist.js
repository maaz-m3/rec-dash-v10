// Job-specific review layer. Preserve the original model scores and ordering.
const shortlistBase = new WeakMap();
const shortlistKey = () => 'shortlist:v1:' + state.jobId + ':' + hashStr(JSON.stringify(state.runJD));
const shortlistSettings = () => Store.get(shortlistKey(), null) || {rules: [], order: [], exceptions: {}};
const titleKey = title => String(title || '').normalize('NFKC').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function roleEvidence(entries, rule) {
  const accepted = new Set(rule.titles.map(titleKey));
  const matched = entries.filter(e => accepted.has(titleKey(e.roleTitle)));
  const now = new Date(), end = now.getFullYear() * 12 + now.getMonth() + 1;
  const intervals = matched.filter(e => e.iv && !e.futureDated && e.iv.start < end)
    .map(e => ({start:e.iv.start, end:Math.min(e.iv.end,end)})).filter(i => i.end > i.start);
  const months = mergeIntervals(intervals).months;
  const passed = months >= rule.months;
  return {passed, months, text: rule.titles.join(' / ') + ' — ' + months + ' of ' + rule.months +
    ' months' + (matched.some(e => e.estimated) ? ' (estimated dates)' : '') +
    (matched.length ? '. ' + matched.map(e => [e.roleTitle, e.companyName, e.tenure || 'dates missing'].filter(Boolean).join(', ')).join(' · ') : '. No exact title found.')};
}

function shortlistEligibility(c, base) {
  const decision = getReview(c.id).decision;
  if (decision === 'Reject' || decision === 'Hold') {
    return {...base, status:decision === 'Reject' ? 'ineligible' : 'pending', source:'recruiter',
      reason:decision === 'Reject' ? 'Rejected in Recruiter Review.' : 'On hold in Recruiter Review.'};
  }
  if (base.status === 'eligible' && c.roleReview?.blocked) {
    return {...base, status:'pending', source:'automated', reason:'Role experience needs verification. ' +
      c.roleReview.checks.filter(x=>!x.passed).map(x=>x.text).join(' ')};
  }
  return base;
}

function applyShortlist(result, settings = shortlistSettings()) {
  const list = result.candidates, order = new Map(settings.order.map((id,i)=>[id,i]));
  const status = new Map(), tiers = {eligible:0,pending:1,ineligible:2};
  for (const c of list) {
    if (!shortlistBase.has(c)) shortlistBase.set(c, {rank:c.rank, ranking:c.ranking});
    const checks = settings.rules.map(rule => roleEvidence(getExtra(c).employment.entries, rule));
    const note = settings.exceptions[c.id] || '';
    c.roleReview = {checks, note, blocked:!note && checks.some(check=>!check.passed)};
    status.set(c,effectiveElig(c));
  }
  const original = c => shortlistBase.get(c).rank;
  const position = c => order.get(c.id) ?? Infinity;
  list.sort((a,b)=>tiers[status.get(a).status]-tiers[status.get(b).status] ||
    (status.get(a).status === 'eligible' && position(a)!==position(b) ? position(a)-position(b) : original(a)-original(b)));
  const count = list.filter(c=>status.get(c).status==='eligible').length;
  const manual = settings.order.length > 0;
  const unchanged = !manual && count === list.length && list.every((c,i)=>original(c)===i+1);
  list.forEach((c,i)=>{
    const base = shortlistBase.get(c), e = status.get(c);
    const ranked = e.status === 'eligible';
    c.rank = ranked ? i+1 : '—';
    const headline = ranked ? 'Shortlist #' + c.rank + ' of ' + count : 'Unranked · ' + ELIG_LABEL[e.status];
    const why = ranked ? (manual ? 'Recruiter order. New eligible candidates follow the saved list.' : 'Screening order among eligible candidates.') :
      e.reason || ELIG_LABEL[e.status];
    const evidence = c.roleReview.checks.map(check=>check.text);
    if (c.roleReview.note) evidence.push('Equivalent experience confirmed: ' + c.roleReview.note);
    c.ranking = {...base.ranking, headline: headline + ' · Original screening rank #' + base.rank,
      reasons:[why, ...evidence, ...(base.ranking?.reasons || [])],
      compare: unchanged
        ? base.ranking?.compare || [] : []};
  });
  result.executiveSummary = count ? list[0].name + ' leads the ' + (manual ? 'recruiter-ordered' : 'eligible') +
    ' shortlist. ' + count + ' of ' + list.length + ' eligible. ' + (list.length-count) + ' outside the shortlist.'
    : 'No eligible candidates to rank. Review pending checks and recruiter decisions.';
}

function saveShortlist(settings) {
  if (!Store.set(shortlistKey(), settings)) return showToast('Could not save changes in this browser.', 'error');
  applyShortlist(state.analysisResult, settings);
  renderShortlist();
}

function moveShortlist(id, delta) {
  const settings = shortlistSettings();
  const ids = cands().filter(c=>typeof c.rank==='number').map(c=>c.id);
  const i = ids.indexOf(id);
  if (i<0 || i+delta<0 || i+delta>=ids.length) return;
  ids.splice(i,1);
  ids.splice(i+delta,0,id);
  settings.order = ids;
  saveShortlist(settings);
  document.getElementById('short-'+id)?.focus({preventScroll:true});
}

function addRoleRule(form) {
  const titles = [...new Set(form.elements.titles.value.split(/[,;\n]/).map(t=>t.trim()).filter(titleKey))];
  const months = Number(form.elements.years.value)*12;
  if (!titles.length || !Number.isInteger(months) || months<1 || months>720) {
    showToast('Enter at least one title and a valid duration.', 'warning'); return;
  }
  const settings = shortlistSettings();
  settings.rules.push({titles,months});
  settings.exceptions = {};
  saveShortlist(settings);
}

function removeRoleRule(index) {
  const settings = shortlistSettings();
  settings.rules.splice(index,1);
  settings.exceptions = {};
  saveShortlist(settings);
}

function verifyRole(id) {
  const settings = shortlistSettings();
  if (settings.exceptions[id]) delete settings.exceptions[id];
  else {
    const note = prompt('Document the equivalent role, dates and scope of authority you verified. This confirms all role requirements for this applicant.');
    if (!note?.trim()) return;
    settings.exceptions[id] = note.trim().slice(0,500);
  }
  saveShortlist(settings);
}

function renderShortlist() {
  const settings = shortlistSettings();
  const list = cands(), eligible = list.filter(c=>typeof c.rank==='number');
  const btn = 'class="border rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-40" type="button"';
  const rows = group => group.map(c=>{
    const e = effectiveElig(c), id = esc(c.id), r = c.roleReview;
    const decision = getReview(c.id).decision;
    const inList = typeof c.rank==='number';
    return `<article class="glass-card p-4 flex flex-wrap gap-4 items-center" id="short-${id}" tabindex="-1">
      <span class="font-bold text-lg">${inList?'#'+c.rank:'—'}</span>
      <div class="flex-1 min-w-[180px] text-xs">
        <button type="button" class="text-sm font-semibold underline" onclick="openAssessment('${id}','overview')">${esc(c.name)}</button>
        <p class="mt-1">${esc(c.currentRoleTitle || 'Title unavailable')} · ${c.overallFitScore}% fit · Original #${shortlistBase.get(c).rank}</p>
        <p class="mt-1 font-medium">${esc(ELIG_LABEL[e.status])}${decision?' · '+esc(decision):''}</p>
        ${!inList && !(e.reason || '').startsWith('Role experience')?'<p>'+esc(e.reason)+'</p>':''}
        ${r.checks.map(x=>'<p class="mt-1">'+(x.passed?'Met':'Verify')+' · '+esc(x.text)+'</p>').join('')}
        ${r.note?'<p>Verified equivalent · '+esc(r.note)+'</p>':''}
      </div>
      <div class="flex flex-wrap items-center gap-2">
        ${inList?`<button ${btn} aria-label="Move ${esc(c.name)} up" ${c.rank===1?'disabled':''} onclick="moveShortlist('${id}',-1)">↑ Up</button>
        <button ${btn} aria-label="Move ${esc(c.name)} down" ${c.rank===eligible.length?'disabled':''} onclick="moveShortlist('${id}',1)">↓ Down</button>`:''}
        ${r.blocked || r.note?`<button ${btn} onclick="verifyRole('${id}')">${r.note?'Undo verification':'Verify equivalent'}</button>`:''}
        <button ${btn} onclick="openAssessment('${id}','eligibility')">Eligibility</button>
        <button ${btn} onclick="openAssessment('${id}','review')">Decision</button>
      </div></article>`;
  }).join('');
  $('view-shortlist').innerHTML = `<div class="glass-card p-5 space-y-3">
    <h2>Required experience by role</h2>
    <p class="text-sm">Enter equivalent titles together. Each rule requires its own minimum. Titles match in full, ignoring case and punctuation. Overlapping months count once per rule.</p>
    ${settings.rules.map((rule,i)=>`<div class="flex justify-between items-center gap-3 text-sm"><strong>${rule.months/12} years · ${esc(rule.titles.join(' or '))}</strong><button ${btn} onclick="removeRoleRule(${i})">Remove</button></div>`).join('')}
    <form class="flex gap-3 items-end flex-wrap text-xs" onsubmit="event.preventDefault();addRoleRule(this)">
      <label class="flex-1 min-w-[175px]">Accepted job titles, separated by commas<input name="titles" required maxlength="500" class="block rounded-lg border p-2 w-full mt-1" placeholder="Enter one or more titles"></label>
      <label>Minimum years<input name="years" type="number" required min="0.25" max="60" step="0.25" class="block rounded-lg border p-2 w-28 mt-1"></label>
      <button class="bg-pwc-orange rounded-lg px-4 py-2 font-semibold">Add requirement</button>
    </form>
    <p class="text-xs">Missing evidence goes to review. Changing the rules clears equivalent-role confirmations. Decisions and order are saved for this job in this browser.</p>
    </div>
    <div class="flex flex-wrap gap-3 items-center justify-between"><h2 aria-live="polite">Eligible shortlist (${eligible.length}) · ${settings.order.length?'Recruiter order':'Screening order'}</h2>
    <button ${btn} onclick="saveShortlist({...shortlistSettings(),order:[]})">Restore screening order</button></div>
    ${rows(eligible)||'<p>No eligible candidates yet.</p>'}
    <h2>Outside the shortlist (${list.length-eligible.length})</h2>
    ${rows(list.filter(c=>typeof c.rank!=='number'))||'<p>None</p>'}`;
}
