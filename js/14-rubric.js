// =========================================================================
// TALENTLENS: JOB DESCRIPTION RUBRIC
//   Shows, for the current JD, what the engine extracted and how each of the five areas is scored,
//   and after a run, how every candidate's score was reached. It calls the same functions the engine
//   uses (parseJDCriteria, jdResponsibilities, buildJDContext, coreSectors, getWeights), so it shows
//   what actually runs rather than a description of it. Every name here starts with rb to avoid
//   clashing with the other scripts, which share one global scope.
// =========================================================================
const RB_REQ_WORDS = /\b(years?|degree|bachelor'?s?|master'?s?|ph\.?\s?d|doctorate|mba|diploma)\b/i;
const RB_NUM_WORDS = /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty)\s+(?:or more\s+)?years?\b/i;
const RB_NICE_HEAD = /^(nice[- ]to[- ]haves?|preferred( qualifications?)?|desirable|bonus( points)?|good to have|plus)\b/i;
const RB_ANY_FIELD = /\b(any|discipline|field|subject)\b/i;
const RB_SECTOR_WORDS = /educat|school|universit|teach|skill|tvet|vocation|train|assess|examin|certif|qualif|accredit|govern|public|polic/i;
const rbNorm = s => String(s || '').toLowerCase().replace(/^[\s•\-–*·]+/, '').replace(/^\d{1,2}[.)]\s+/, '').replace(/\s+/g, ' ').trim();
const rbStrip = s => String(s || '').replace(/^[\s•\-–*·]+/, '').replace(/^\d{1,2}[.)]\s+/, '').trim();

function rbBuild(title, jd) {
  jd = String(jd || ''); title = String(title || '').trim() || 'Target Role';
  const ctx = buildJDContext(title, jd), crit = parseJDCriteria(jd);
  const years = crit.filter(k => k.kind === 'years'), degrees = crit.filter(k => k.kind === 'degree'), skills = crit.filter(k => k.kind === 'skill');
  // mirror screenCandidate's choices exactly
  const dcrit = years.find(k => k.terms && k.terms.length) || null, scrit = years.find(k => k.senior) || null;
  const needDom = (dcrit && dcrit.min) || ctx.tMin || 8, needSen = (scrit && scrit.min) || 5;
  const target = APEX_RE.test(title || jd.slice(0, 160)) ? 100 : 80;
  const resp = jdResponsibilities(jd, ctx), core = [...coreSectors(crit)];
  const sectorDefault = !crit.some(k => (k.terms || []).some(t => RB_SECTOR_WORDS.test(t)));
  const w = getWeights(), wTot = w.reduce((a, b) => a + b, 0);

  // where each gate came from, and what looks wrong
  const lines = jd.split('\n').map(rbStrip).filter(Boolean), used = new Set(crit.map(k => rbNorm(k.text)));
  const warnings = [];
  if (!crit.length) warnings.push({ level: 'high', text: 'No hard requirements were found. Eligibility gates and the detailed scoring do not run; every candidate is scored by the basic engine only. Put the requirements in a list under a heading such as "Requirements".' });
  years.filter(k => !k.terms || !k.terms.length).forEach(k => warnings.push({ level: 'high', text: `The years requirement "${k.text}" names no field, so any job a candidate has held counts towards it, including unrelated ones.` }));
  years.forEach(k => {   // "6 years ..., including at least 2 years leading recruiters": only the first figure becomes the gate
    const second = [...String(k.text).matchAll(/\b(?:at least|minimum of|including|with)\s+(\d{1,2})\s*\+?\s*years?[^.;,]*/gi)].map(m => m[0].trim()).filter(x => !x.startsWith(String(k.min)));
    if (second.length) warnings.push({ level: 'high', text: `"${k.text}" has two conditions, but only ${k.min} years is checked. "${second[0]}" is not enforced.` }); });
  degrees.filter(k => (k.fields || []).some(f => RB_ANY_FIELD.test(f))).forEach(k => warnings.push({ level: 'high', text: `"${k.text}" is read as a degree that must be in a subject called "${k.fields.join(', ')}". Every real degree will fail this gate, so candidates with degrees will be marked Ineligible.` }));
  const niceStart = lines.findIndex(l => l.length < 40 && RB_NICE_HEAD.test(l));
  if (niceStart >= 0) crit.filter(k => k.kind !== 'skill' && lines.slice(niceStart + 1).some(l => rbNorm(l) === rbNorm(k.text))).forEach(k => warnings.push({ level: 'high', text: `"${k.text}" sits under "${lines[niceStart]}" but is used as a hard gate.` }));
  lines.filter(l => l.length >= 12 && l.length <= 260 && RB_REQ_WORDS.test(l) && !used.has(rbNorm(l)) && !resp.some(r => rbNorm(r) === rbNorm(l)) && !/^(role|company|organisation|organization|overview)\b/i.test(l))
    .forEach(l => warnings.push({ level: 'medium', text: `Not used as a gate: "${l}"${RB_NUM_WORDS.test(l) ? '. The number is written as a word; write it as digits (for example "6 years").' : '.'}` }));
  (ctx.mandatory || []).filter(m => !used.has(rbNorm(m)) && !RB_REQ_WORDS.test(m)).forEach(m => warnings.push({ level: 'medium', text: `Listed as required but not checked for eligibility: "${m}". It only influences scores indirectly.` }));
  if (sectorDefault) warnings.push({ level: 'low', text: `No sector was found in the requirements, so the engine falls back to ${core.join(', ')}. Employers in those sectors get full weight for domain experience; every other employer gets half weight.` });

  const gates = [
    ...years.map(k => ({ kind: 'Experience', rule: `At least ${k.min} years${k.terms && k.terms.length ? ` in roles matching: ${k.terms.join('; ')}` : ' (any role)'}${k.senior ? '; must be at a senior level' : ''}`, source: k.text, fail: 'Not met: score capped at 45 and marked Ineligible. Unclear: capped at 89 and sent to Pending Review.' })),
    ...degrees.map(k => ({ kind: 'Degree', rule: `${({ 2: "Bachelor's", 3: "Master's", 4: 'Doctorate' })[k.level] || 'Degree'} or higher${(k.fields || []).length ? ` in ${k.fields.join(', ')}` : ', any subject'}${k.related ? ', or a related subject' : ''}`, source: k.text, fail: 'Not met: score capped at 45 and marked Ineligible. Unclear: capped at 89 and sent to Pending Review.' })),
  ];
  const areas = [
    { key: 'domain', how: `Years in roles whose duties match the field of the experience requirement. Each role is weighted by how recent it is (ended within 3 years 1.0, within 8 years 0.85, within 15 years 0.65, older 0.45) and by sector. Score = weighted years ÷ (1.2 × required years) × 100, capped at 100.`,
      target: `${(needDom * 1.2).toFixed(1)} weighted years for full marks (requirement: ${needDom} years${dcrit ? ` in ${dcrit.terms.join('; ')}` : ', any field'}).` },
    { key: 'responsibility', how: 'Each responsibility below is compared with every sentence in the CV using a concept list and how rare each word is across the batch. The best match per responsibility counts as covered at 0.45 or above and partial at 0.20 or above. Score = average match strength, scaled so 0.55 counts as full.',
      target: resp.length ? `${resp.length} responsibilities (listed below).` : 'No responsibilities were found, so this area cannot be scored.' },
    { key: 'leadership', how: 'Job titles only. 55% comes from the highest title held (CEO or chairman 100, director or head 80, deputy or senior manager 60, manager or lead 40, other 20) and 45% from years spent at director level or above. Team sizes in role descriptions are not counted.',
      target: `Highest title level ${target} for full marks; ${needSen} years at director level or above.` },
    { key: 'delivery', how: 'Starts at 25. Adds 7 for each number with a unit (up to 6), 4 for each achievement verb such as "launched" or "reduced" (up to 6), 10 for a promotion and 8 for an average tenure of 3 years or more. Subtracts 15 if at least 40% of three or more roles lasted under a year.',
      target: 'The same for every job description.' },
    { key: 'qualification', how: degrees.length ? 'Degree gate met 85, unclear 55, not met 20; plus 8 for a doctorate and 2 per professional certification (up to 5).' : "No degree requirement, so by highest degree: doctorate 90, master's 80, bachelor's 60, other 40; plus 2 per professional certification (up to 5).",
      target: degrees.length ? gates.filter(g => g.kind === 'Degree').map(g => g.rule).join('; ') : 'No degree requirement found.' },
  ].map((a, i) => ({ ...a, label: DIMENSIONS[i].label, weight: Math.round(w[i] / wTot * 100) }));
  return { title, gates, skills: skills.map(k => k.text), resp, areas, warnings, detailed: crit.length > 0 };
}

// ---------- rendering ----------
const RB_TH = 'p-3 font-bold', RB_TD = 'p-3 border-t border-pwc-line align-top';
const RB_TONE = { high: 'bg-rose-50 border-rose-300 text-rose-900', medium: 'bg-amber-50 border-amber-300 text-amber-900', low: 'bg-pwc-light border-pwc-line text-pwc-slate' };
function rbTable(head, rows) {
  return `<div class="overflow-x-auto rounded-xl border border-pwc-line"><table class="w-full text-left text-xs"><thead class="bg-pwc-light text-pwc-slate uppercase tracking-wide"><tr>${head.map(h => `<th class="${RB_TH}">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td class="${RB_TD}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function rbHtml(m) {
  const warn = m.warnings.length ? `<div class="space-y-2">${m.warnings.map(x => `<p class="text-xs border rounded-lg px-3 py-2 ${RB_TONE[x.level]}"><strong>${x.level === 'high' ? 'Check this' : x.level === 'medium' ? 'Note' : 'FYI'}:</strong> ${esc(x.text)}</p>`).join('')}</div>` : '<p class="text-xs text-emerald-800">No problems detected in how this job description was read.</p>';
  const gates = m.gates.length ? rbTable(['Gate', 'Rule the engine applies', 'Taken from this line', 'If not met'], m.gates.map(g => [esc(g.kind), esc(g.rule), `<span class="text-pwc-grey">${esc(g.source)}</span>`, esc(g.fail)]))
    : '<p class="text-xs text-pwc-grey">No hard gates. Every candidate is Eligible unless a recruiter decides otherwise.</p>';
  const skills = m.skills.length ? `<p class="text-xs text-pwc-slate mt-2"><strong>Shown as checks but not gates:</strong> ${m.skills.map(esc).join(' · ')}</p>` : '';
  const areas = rbTable(['Area', 'Weight', 'How it is scored', 'Target for this job'], m.areas.map(a => [`<strong>${esc(a.label)}</strong>`, `${a.weight}%`, esc(a.how), esc(a.target)]));
  const resp = m.resp.length ? `<ol class="list-decimal ml-5 text-xs space-y-1">${m.resp.map(r => `<li>${esc(r)}</li>`).join('')}</ol>` : '<p class="text-xs text-pwc-grey">None found.</p>';
  return `<div class="space-y-5">
    <div><h4 class="font-bold text-sm mb-2">How the engine read this job description</h4>${warn}</div>
    <div><h4 class="font-bold text-sm mb-2">Hard gates (decide Eligible, Ineligible or Pending Review)</h4>${gates}${skills}</div>
    <div><h4 class="font-bold text-sm mb-2">The five scored areas (each 0–100)</h4>${areas}</div>
    <div><h4 class="font-bold text-sm mb-2">Responsibilities used for Role Responsibility Alignment</h4>${resp}</div>
    <div><h4 class="font-bold text-sm mb-2">From area scores to the final result</h4><ol class="list-decimal ml-5 text-xs space-y-1 text-pwc-slate">
      <li>The five area scores are averaged using the weights above. An administrator can change the weights.</li>
      <li>If Gemini answered, the result is 65% this local score and 35% Gemini's overall score. Gemini's own requirement checks are replaced by the gates above.</li>
      <li>Any gate not met caps the score at 45. Any gate that is unclear caps it at 89. A score of 90 or more also needs Leadership of at least 70 and Domain of at least 65.</li>
      <li>The final score sets the fit label: Optimal Fit 90 and above, Eligible 50–89, Ineligible below 50. The eligibility status (Eligible, Ineligible, Pending Review) comes from the gates alone, and a recruiter's decision always overrides it.</li>
    </ol></div></div>`;
}
// per-candidate score sheet for the last run
function rbScoreSheet(r) {
  const head = ['#', 'Candidate', ...DIMENSIONS.map(d => d.label.split(' ')[0]), 'Weighted', 'Before gates', 'Gate', 'Final', 'Status'];
  const rows = r.candidates.map(c => {
    const s = c.screen, dims = (s ? s.dims : c.dims).map(d => d.score == null ? '—' : d.score);
    const failed = (c.mandatoryChecks || []).filter(m => m.status === 'not_met').length, unclear = (c.mandatoryChecks || []).filter(m => m.status === 'unclear').length;
    const gate = failed ? `${failed} not met → max 45` : unclear ? `${unclear} unclear → max 89` : '—', e = effectiveElig(c);
    const nw = t => `<span class="whitespace-nowrap">${esc(t)}</span>`;
    return [c.rank, esc(c.name), ...dims, s ? s.fit : '—', c.rawFitScore ?? '—', nw(gate), `<strong>${c.overallFitScore}</strong>`, nw(ELIG_LABEL[e.status] + (e.source === 'recruiter' ? ' (recruiter)' : ''))];
  });
  const note = r.engine === 'ai' ? '"Weighted" is the local engine; "Before gates" blends it 65/35 with Gemini.' : 'Gemini did not run, so "Before gates" is the local weighted score.';
  return rbTable(head, rows) + `<p class="text-xs text-pwc-grey mt-2">${note} A dash under Weighted means the detailed scoring could not run for that candidate (no dated roles or no requirements found), so the basic engine's scores are shown.</p>`;
}

// ---------- mounting ----------
let rbTimer = null;
function rbRefreshIntake() {
  const el = $('rubricIntakeBody'); if (!el) return;
  const jd = ($('jdTextInput') && $('jdTextInput').value || '').trim();
  if (jd.length < 20) { el.innerHTML = '<p class="text-xs text-pwc-grey">Paste or upload a job description to see the rubric the engine will use.</p>'; return; }
  try { el.innerHTML = rbHtml(rbBuild($('jobTitleInput') && $('jobTitleInput').value, jd)); } catch (e) { el.innerHTML = `<p class="text-xs text-rose-800">The rubric could not be built: ${esc(e.message)}</p>`; }
}
function rbScheduleIntake() { clearTimeout(rbTimer); rbTimer = setTimeout(rbRefreshIntake, 300); }
function renderRubricTab() {
  const el = $('rubricReportBody'); if (!el) return; const r = state.analysisResult, run = state.runJD;
  if (!r || !run) { el.innerHTML = '<p class="text-xs text-pwc-grey">Run a screening to see the rubric and score sheet.</p>'; return; }
  try { el.innerHTML = `<div class="space-y-6"><div><h4 class="font-bold text-sm mb-2">How each candidate's score was reached</h4>${rbScoreSheet(r)}</div>${rbHtml(rbBuild(run.title, run.jd))}</div>`; }
  catch (e) { el.innerHTML = `<p class="text-xs text-rose-800">The rubric could not be built: ${esc(e.message)}</p>`; }
}
['jdTextInput', 'jobTitleInput'].forEach(id => { const el = $(id); if (el) el.addEventListener('input', rbScheduleIntake); });
rbRefreshIntake();
