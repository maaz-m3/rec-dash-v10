// =========================================================================
// TALENTLENS: LOCAL SEMANTIC MATCHER v4 (no external API)
//   concept lexicon + IDF weighting + verb-strength + best-evidence sentence per JD responsibility
// =========================================================================
const CONCEPTS = [
  ['assessment', /\b(assess\w*|examin\w*|exam\b|exams\b|test(?:s|ing)?\b|evaluat\w*|marking|grading|moderat\w*|psychometric\w*|question paper|result (?:declaration|processing))/i],
  ['certification', /\b(certif\w*|credential\w*|accredit\w*|licen[cs]\w*|diploma award|attestation|equivalence|recogni[sz]\w+ of (?:qualif|degree|prior))/i],
  ['qualification', /\b(qualification\w*|competenc(?:y|ies)[- ]based|cbta?\b|nvqf|nqf|nvq|occupational standard\w*|curricul\w*|framework)/i],
  ['tvet', /\b(tvet|vocational|technical education|skills? (?:development|training)|apprentic\w*|trade test|polytechnic|trainee\w*|workforce (?:development|skills))/i],
  ['education', /\b(educat\w*|teach\w*|school\w*|universit\w*|college\w*|academic\w*|pedagog\w*|learn(?:ing|er)s?\b|student\w*|faculty)/i],
  ['quality', /\b(quality (?:assurance|management|control)|\bqa\b|iso ?\d+|audit\w*|standards?\b|benchmark\w*|compliance|inspection)/i],
  ['governance', /\b(governance|board of governors|regulat\w*|statutory|policy|policies|legislat\w*|rules|bylaws|oversight|accountab\w*|institutional (?:development|reform|strengthening))/i],
  ['strategy', /\b(strateg\w*|vision|roadmap|planning|long[- ]term|direction|transformation)/i],
  ['stakeholders', /\b(stakeholder\w*|partnership\w*|collaborat\w*|liaison|donor\w*|industry linkage|employers?|ministr\w*|government|international (?:bodies|partners|organi[sz]ations?)|mou\b)/i],
  ['integrity', /\b(integrity|transparen\w*|anti[- ]?cheating|unfair means|malpractice|fraud|confidential\w*|secur(?:e|ity)|tamper\w*|verification)/i],
  ['digital', /\b(digit\w*|automat\w*|online|software|information system\w*|\bmis\b|\berp\b|database|data management|technology[- ]enabled|e-?(?:assessment|examination|governance)|portal|ai\b)/i],
  ['people', /\b(capacity building|train(?:ing)? (?:of )?staff|mentor\w*|talent|human resource\w*|\bhr\b|recruit\w*|team (?:of|building)|staff development|succession)/i],
  ['finance', /\b(budget\w*|financ\w*|fund(?:ing|s)?\b|procure\w*|expenditure|revenue|cost|fiscal|grant\w*)/i],
  ['change', /\b(reform\w*|change management|restructur\w*|modernis\w*|moderniz\w*|improv\w*|continuous improvement|turnaround|innovat\w*)/i],
  ['performance', /\b(performance|kpi\w*|monitor\w*|evaluation framework|m&e|results[- ]based|impact|outcome\w*|delivery)/i],
  ['workforce', /\b(labou?r market|workforce|employab\w*|job market|industry demand|employment|placement)/i],
  ['sales', /\b(sales|revenue growth|business development|client acquisition|market share|marketing|brand)/i],
  ['engineering', /\b(software|backend|frontend|api\b|architecture|devops|cloud|microservice\w*|database|code review|deploy\w*)/i],
  ['risk', /\b(risk\w*|compliance|aml\b|kyc\b|credit (?:risk|assessment)|treasury|loan\w*|portfolio)/i]
];
const VERB2 = /\b(led|lead(?:ing)?|direct(?:ed|ing)?|head(?:ed|ing)?|oversaw|oversee\w*|chair(?:ed|ing)?|headed|governed|spearhead\w*|supervis\w*|manag(?:ed|ing)|steer\w*|drove|drive|responsible for|accountable for|in charge of|presided)\b/i;
const VERB1 = /\b(develop\w*|design\w*|built|build\w*|implement\w*|establish\w*|introduc\w*|launch\w*|creat\w*|formulat\w*|prepar\w*|plan(?:ned)?|negotiat\w*|conduct\w*|organi[sz]ed|execut\w*|delivered|coordinat\w*|reform\w*|ensur\w*)\b/i;
const verbLevel = s => VERB2.test(s) ? 2 : VERB1.test(s) ? 1 : /\b(assist\w*|support\w*|participat\w*|attend\w*|helped|contribut\w*|member of)\b/i.test(s) ? 0 : 1;
const SEM_STOP = new Set('ensure develop maintain lead oversee drive build strengthen across with their within provincial key role roles'.split(' '));
function semItems(text) {
  const items = new Map(), t = String(text || '');
  CONCEPTS.forEach(([n, re]) => { if (re.test(t)) items.set('c:' + n, 1); });
  stemToks(t).forEach(w => { if (!SEM_STOP.has(w) && w.length > 3) items.set('s:' + w, items.has('s:' + w) ? 0.5 : 0.5); });
  return items;
}
function buildIdf(cvs, resp) {
  const docs = [...resp, ...cvs.flatMap(cv => splitUnits(cv.text || ''))], df = new Map();
  docs.forEach(d => semItems(d).forEach((w, k) => df.set(k, (df.get(k) || 0) + 1)));
  const N = docs.length || 1; return k => Math.log(1 + N / (1 + (df.get(k) || 0)));
}
function semanticCoverage(tags, resp, dcrit, idf, cvText) {
  const pool = [];
  tags.forEach(t => { const r = classifyRole(t, dcrit), w = r.v === 'yes' ? 1 : r.v === 'maybe' ? 0.5 : 0.3; [t.e.keySummary, ...(t.e.responsibilities || [])].filter(x => x && x.length > 15).forEach(s => pool.push({ s, w, who: `${t.e.roleTitle || 'Role'}, ${t.e.companyName || 'employer'}`, it: semItems(s) })); });
  tags.forEach(t => { const lv = roleLevel(t.e.roleTitle); if (lv < 80) return; const r = classifyRole(t, dcrit), rw = r.v === 'yes' ? 1 : r.v === 'maybe' ? 0.5 : 0.3;   // organisation-level title implies accountability for strategy/governance; the credit stays, but the evidence line only states what the CV says
    pool.push({ s: `Held ${t.e.roleTitle} at ${t.e.companyName || 'the organisation'}`, w: (lv >= 100 ? 0.85 : 0.65) * rw, who: `${t.e.roleTitle}, ${t.e.companyName || 'employer'} (implied by title)`, it: new Map(['c:strategy', 'c:governance', 'c:people', 'c:finance', 'c:performance'].map(k => [k, 1])) }); });
  splitUnits(cvText || '').filter(u => u.length > 25 && u.length < 400).forEach(s => pool.push({ s, w: 0.5, who: 'CV text', it: semItems(s) }));
  const matrix = []; let sum = 0, n = 0;
  resp.forEach(line => {
    const J = semItems(line); if (J.size < 2) return; n++;
    const jl = verbLevel(line); let tot = 0; J.forEach((w, k) => tot += w * idf(k));
    let best = { v: 0 };
    pool.forEach(p => { let hit = 0; J.forEach((w, k) => { if (p.it.has(k)) hit += w * idf(k); }); if (!hit) return; const tl = verbLevel(p.s), vf = tl >= jl ? 1 : tl === jl - 1 ? 0.85 : 0.65, v = Math.min(1, (hit / tot) * 1.35) * p.w * vf; if (v > best.v) best = { v, s: p.s, who: p.who }; });
    sum += Math.min(1, best.v / 0.55); matrix.push({ req: line.slice(0, 90), v: best.v, status: best.v >= 0.45 ? 'covered' : best.v >= 0.2 ? 'partial' : 'missing', evidence: best.s && best.v >= 0.2 ? best.s.slice(0, 150) : '', who: best.v >= 0.2 ? best.who || '' : '' });
  });
  return { n, score: n ? Math.round(100 * sum / n) : null, matrix, covered: matrix.filter(m => m.status === 'covered').map(m => m.req), missed: matrix.filter(m => m.status === 'missing').map(m => m.req), partial: matrix.filter(m => m.status === 'partial').length };
}
// concept-aware version of the JD term test used by the eligibility classifier
const _termTestBase = termTest;
termTest = function (term) {
  // A shared engineering topic (e.g. software sales) does not demonstrate
  // architecture experience. Require architecture and a cloud platform together.
  if (/\bcloud\s+architect/i.test(term)) {
    return { test: text => /\b(?:cloud|aws|azure|gcp)\b/i.test(text) &&
      /\barchitect(?:s|ure|ures|ing|ed|ural)?\b/i.test(text) };
  }
  const base = _termTestBase(term), cs = CONCEPTS.filter(([n, re]) => re.test(term)).map(x => x[1]);
  if (!cs.length) return base;
  return { test: s => cs.some(re => re.test(s)) || (base && base.test(s)) };
};
