// Accuracy test for the TalentLens screening engine.
// Runs every set in tests/eval/sets through the real app in headless Chrome and compares
// the engine's results with the recruiter labels in each set's labels.csv.
//
//   npm run eval                 all sets + JD variants
//   npm run eval -- --set=ta-manager
//   CHROME_PATH=/path/to/chrome npm run eval
//
// Writes tests/eval/results/latest.json and latest.md. Exits 0; the scorecard is the output.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const args = Object.fromEntries(process.argv.slice(2).map(a => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]));
const CHROME = process.env.CHROME_PATH || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const INVENTED = 'accountable for strategy, governance and performance';
const TIER = { shortlist: 2, maybe: 1, reject: 0 };

// ---------- inputs ----------
function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some(Boolean)) rows.push(row); row = []; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows; return body.map(r => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}
const titleOf = jd => (jd.match(/^\s*Role:\s*(.+)$/m) || [, jd.split('\n')[0]])[1].trim();
function loadSet(name) {
  const dir = path.join(HERE, 'sets', name), jd = fs.readFileSync(path.join(dir, 'jd.txt'), 'utf8');
  const labels = parseCSV(fs.readFileSync(path.join(dir, 'labels.csv'), 'utf8'));
  const cvs = labels.map(l => [`${l.id}.txt`, fs.readFileSync(path.join(dir, 'cvs', `${l.id}.txt`), 'utf8')]);
  return { name, jd, title: titleOf(jd), labels, cvs };
}

// ---------- browser ----------
const server = http.createServer((q, r) => {
  const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }   // /api/analyze 404s, so the local engine runs
  r.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html' }); fs.createReadStream(p).pipe(r);
});
async function screen(browser, title, jd, cvs) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`http://localhost:${server.address().port}/index.html`, { waitUntil: 'load', timeout: 120000 });
  const out = await page.evaluate(async (title, jd, cvs) => {
    window.showToast = () => {};
    $('jobTitleInput').value = title; $('jdTextInput').value = jd; state.jdText = jd;
    state.uploadedCVs = cvs.map(([fileName, raw]) => { const text = normalizeCVText(raw); return { id: makeCandId({ fileName, text }), fileName, text, imageBase64: null, imageMime: 'image/jpeg', ocr: false, sizeLabel: '', preview: null }; });
    await runRecruitmentAnalysis();
    const r = state.analysisResult; if (!r) return null;
    const crit = typeof parseJDCriteria === 'function' ? parseJDCriteria(jd) : [];
    return { engine: r.engine, criteria: crit.map(k => ({ kind: k.kind, text: k.text, min: k.min ?? null, level: k.level ?? null, fields: k.fields || [], related: !!k.related })),
      cands: r.candidates.map(c => ({ id: c.fileName.replace(/\.txt$/, ''), name: c.name, rank: c.rank, score: c.overallFitScore, elig: effectiveElig(c).status,
        checks: (c.mandatoryChecks || []).map(m => ({ requirement: m.requirement, status: m.status, evidence: m.evidence })), json: JSON.stringify(c) })) };
  }, title, jd, cvs).catch(e => { errors.push('evaluate: ' + e.message); return null; });
  await ctx.close(); return { out, errors };
}

// ---------- scoring ----------
const reqKind = t => /\byears?\b/i.test(t) ? 'years' : /\b(degree|bachelor|master|ph\.?d|doctorate|mba)\b/i.test(t) ? 'degree' : null;
function score(set, run) {
  const byId = Object.fromEntries(run.cands.map(c => [c.id, c])), rows = [];
  for (const l of set.labels) {
    const c = byId[l.id]; if (!c) { rows.push({ id: l.id, missing: true }); continue; }
    const reqs = {}; for (const k of ['years', 'degree']) { const ms = c.checks.filter(x => reqKind(x.requirement) === k), got = !ms.length ? 'not checked' : ms.some(x => x.status === 'not_met') ? 'not_met' : ms.some(x => x.status === 'unclear') ? 'unclear' : 'met'; reqs[k] = { want: l[k], got, ok: got === l[k] }; /* a JD line can produce two gates ("6 years ..., including 2 years leading"); the label covers the whole line, so the worst of them counts */ }
    rows.push({ id: l.id, name: c.name, verdict: l.verdict, trap: l.trap, expect: l.expect, reviewed: l.reviewed, rank: c.rank, score: c.score, elig: c.elig, reqs, invented: c.json.includes(INVENTED) });
  }
  const ok = rows.filter(r => !r.missing), shortlist = ok.filter(r => r.verdict === 'shortlist'), rejects = ok.filter(r => r.verdict === 'reject');
  // pairwise: every pair from different tiers should be ordered by score (tie = half)
  let pairs = 0, good = 0; for (const a of ok) for (const b of ok) if (TIER[a.verdict] > TIER[b.verdict]) { pairs++; good += a.score > b.score ? 1 : a.score === b.score ? 0.5 : 0; }
  const minShort = Math.min(...shortlist.map(r => r.score));
  const traps = ok.filter(r => r.expect).map(r => {
    if (r.expect === 'rank_below_shortlist') return { id: r.id, trap: r.trap, pass: r.score < minShort && r.elig !== 'eligible', detail: `score ${r.score} vs lowest shortlist ${minShort}; ${r.elig}` };
    const ref = byId[r.expect.split(':')[1]]; return { id: r.id, trap: r.trap, pass: !!ref && ref.score === r.score && ref.elig === r.elig, detail: `score ${r.score} vs ${ref && ref.score}; ${r.elig} vs ${ref && ref.elig}` };
  });
  const reqCells = ok.flatMap(r => Object.values(r.reqs));
  return {
    rows,
    metrics: {
      candidates: rows.length, missingFromResult: rows.filter(r => r.missing).length, unreviewedLabels: set.labels.filter(l => l.reviewed !== 'yes').length,
      wronglyRejected: shortlist.filter(r => r.elig === 'ineligible').map(r => r.id),
      wronglyPassed: rejects.filter(r => r.elig === 'eligible').map(r => r.id),
      shortlistEligible: `${shortlist.filter(r => r.elig === 'eligible').length}/${shortlist.length}`,
      rejectIneligible: `${rejects.filter(r => r.elig === 'ineligible').length}/${rejects.length}`,
      requirementAgreement: `${reqCells.filter(x => x.ok).length}/${reqCells.length}`,
      pairwiseOrder: pairs ? +(good / pairs).toFixed(3) : null,
      trapsPassed: `${traps.filter(t => t.pass).length}/${traps.length}`,
      inventedEvidence: ok.filter(r => r.invented).map(r => r.id),
    },
    traps,
  };
}

// ---------- JD variants ----------
async function variants(browser, refRun) {
  const dir = path.join(HERE, 'jd-variants', 'ta-manager'); if (!fs.existsSync(dir)) return [];
  const exp = JSON.parse(fs.readFileSync(path.join(dir, 'expected.json'), 'utf8')), set = loadSet(exp.cvSet), refElig = Object.fromEntries(refRun.cands.map(c => [c.id, c.elig])), out = [];
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.txt')).sort()) {
    const jd = fs.readFileSync(path.join(dir, f), 'utf8'), { out: run, errors } = await screen(browser, set.title, jd, set.cvs);
    if (!run) { out.push({ variant: f, error: errors.join(' | ') }); continue; }
    const yrs = run.criteria.filter(k => k.kind === 'years'), deg = run.criteria.filter(k => k.kind === 'degree'), problems = [];
    if (!yrs.some(k => k.min === exp.gates.minYears)) problems.push(`years gate ${yrs.length ? yrs.map(k => k.min).join('/') : 'missing'} (want ${exp.gates.minYears})`);
    if (yrs.some(k => k.min > exp.gates.minYears)) problems.push(`extra years gate of ${yrs.map(k => k.min).filter(m => m > exp.gates.minYears).join('/')}`);
    if (!deg.length) problems.push('degree gate missing'); else if (deg.some(k => k.level > 2)) problems.push('a degree gate above bachelor');
    const same = run.cands.filter(c => refElig[c.id] === c.elig).length;
    out.push({ variant: f.replace(/\.txt$/, ''), gatesOk: !problems.length, problems, eligibilitySameAsReference: `${same}/${run.cands.length}`, changed: run.cands.filter(c => refElig[c.id] !== c.elig).map(c => `${c.id}: ${refElig[c.id]}→${c.elig}`) });
  }
  return out;
}

// ---------- report ----------
function markdown(report) {
  const L = [`# Screening accuracy — ${report.when}`, '', `Commit \`${report.commit}\`, engine \`${report.engine}\`. Labels reviewed: ${report.totals.reviewed}. ${report.totals.reviewed.startsWith('0/') ? 'All labels are still a first pass; treat these numbers as provisional.' : ''}`, '',
    '| Set | Shortlist kept Eligible | Rejects marked Ineligible | Wrongly rejected | Wrongly passed | Requirement agreement | Pairwise order | Traps passed | Invented evidence |', '|---|---|---|---|---|---|---|---|---|'];
  for (const s of report.sets) { const m = s.metrics; L.push(`| ${s.name} | ${m.shortlistEligible} | ${m.rejectIneligible} | ${m.wronglyRejected.join(', ') || '—'} | ${m.wronglyPassed.join(', ') || '—'} | ${m.requirementAgreement} | ${m.pairwiseOrder} | ${m.trapsPassed} | ${m.inventedEvidence.join(', ') || '—'} |`); }
  for (const s of report.sets) {
    L.push('', `## ${s.name}`, '', '| ID | Label | Engine | Score | Rank | Years (label → engine) | Degree (label → engine) | Trap |', '|---|---|---|---|---|---|---|---|');
    for (const r of s.rows) { if (r.missing) { L.push(`| ${r.id} | — | missing from result | | | | | |`); continue; } const f = x => x.ok ? `${x.want} ✓` : `${x.want} → **${x.got}**`; L.push(`| ${r.id} | ${r.verdict} | ${r.elig} | ${r.score} | ${r.rank} | ${f(r.reqs.years)} | ${f(r.reqs.degree)} | ${r.trap ? (s.traps.find(t => t.id === r.id).pass ? '✓ ' : '✗ ') + r.trap : ''} |`); }
    if (s.errors.length) L.push('', 'Page errors: ' + s.errors.join(' | '));
  }
  if (report.variants.length) {
    L.push('', '## Job description variants (ta-manager)', '', '| Variant | Gates extracted correctly | Eligibility same as reference | Problems |', '|---|---|---|---|');
    for (const v of report.variants) L.push(`| ${v.variant} | ${v.error ? 'error' : v.gatesOk ? '✓' : '✗'} | ${v.eligibilitySameAsReference ?? ''} | ${v.error || [...v.problems, ...v.changed].join('; ') || '—'} |`);
  }
  return L.join('\n') + '\n';
}

server.listen(0, async () => {
  if (!CHROME) { console.error('No Chrome found. Set CHROME_PATH.'); process.exit(2); }
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
  const names = fs.readdirSync(path.join(HERE, 'sets')).filter(n => !args.set || n === args.set).sort(), report = { when: new Date().toISOString().slice(0, 16).replace('T', ' '), sets: [], variants: [] };
  try { report.commit = fs.readFileSync(path.join(ROOT, '.git', 'HEAD'), 'utf8').trim(); const ref = report.commit.match(/^ref: (.+)$/); if (ref) report.commit = fs.readFileSync(path.join(ROOT, '.git', ref[1]), 'utf8').trim().slice(0, 7); } catch { report.commit = 'unknown'; }
  let taRef = null;
  for (const n of names) {
    const set = loadSet(n), { out, errors } = await screen(browser, set.title, set.jd, set.cvs);
    if (!out) { report.sets.push({ name: n, metrics: { error: errors.join(' | ') }, rows: [], traps: [], errors }); console.log(`${n}: FAILED — ${errors.join(' | ')}`); continue; }
    report.engine = out.engine; if (n === 'ta-manager') taRef = out;
    const s = score(set, out); report.sets.push({ name: n, criteria: out.criteria, ...s, errors }); console.log(`${n}: ${JSON.stringify(s.metrics)}`);
  }
  if (!args.set && taRef) { report.variants = await variants(browser, taRef); report.variants.forEach(v => console.log(`variant ${v.variant}: ${v.error || (v.gatesOk ? 'gates ok' : v.problems.join('; '))}; eligibility same ${v.eligibilitySameAsReference ?? '-'}`)); }
  const all = report.sets.flatMap(s => s.rows); report.totals = { reviewed: `${all.filter(r => r.reviewed === 'yes').length}/${all.length}` };
  fs.mkdirSync(path.join(HERE, 'results'), { recursive: true });
  fs.writeFileSync(path.join(HERE, 'results', 'latest.json'), JSON.stringify(report, null, 1));
  fs.writeFileSync(path.join(HERE, 'results', 'latest.md'), markdown(report));
  console.log('\nWrote tests/eval/results/latest.md'); await browser.close(); server.close();
});
