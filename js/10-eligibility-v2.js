// =========================================================================
// TALENTLENS: ELIGIBILITY ENGINE v2
//   organisation registry + JD requirement parser + per-requirement evaluation + hard gates.
//   Loaded after the core script; it wraps enrichResult / autoEligibility / assessEligibility only.
// =========================================================================
const PUB = 1;
// [regex, display name, organisation type, sector, public/complex flag]. Add your own rows here, or use addCustomOrg().
const ORG_REGISTRY = [
  // Pakistan: skills, assessment, education bodies
  [/\b(btevab|bteva|bevt|balochistan (board of )?technical)/i, 'BTEVAB', 'Provincial examination & TVET board', 'assessment', PUB],
  [/\b(tevta|navttc|nvtc|national vocational (and|&) technical|technical education (and|&) vocational training authority)/i, 'TEVTA / NAVTTC', 'TVET authority', 'skills', PUB],
  [/\b(psdf|punjab skills development|sindh skills development|skills development (fund|council|authority))/i, 'Skills Development Fund/Authority', 'Skills development body', 'skills', PUB],
  [/\b(bise|fbise|board of intermediate|inter board|ibcc|board of secondary|aga khan university examination board|aku-?eb)/i, 'Education / examination board', 'Examination board', 'assessment', PUB],
  [/\b(higher education commission|\bhec\b|pec\b|pakistan engineering council|pmdc|nts\b|national testing service|etea|pts\b|pakistan testing service)/i, 'HEC / testing & accreditation body', 'Accreditation / testing body', 'assessment', PUB],
  [/\b(cambridge assessment|cambridge international|pearson|edexcel|city (and|&) guilds|ocr\b|aqa\b|ielts|ets\b|nocn|ofqual|qualifications? authority|british council|ib organi[sz]ation|ibo\b)/i, 'International awarding / assessment body', 'Awarding body', 'assessment', PUB],
  [/\b(university|\bcollege\b|institute of|\biba\b|lums|nust|aiou|allama iqbal open|buitems|comsats|fast[- ]nu|itu\b|ned university|aga khan university|school of|academy|polytechnic|\bschool\b|education department|literacy)/i, 'Education institution', 'University / school / education institute', 'education', PUB],
  // Pakistan & international government, regulators, development
  [/\b(government of|govt\.? of|ministry of|secretariat|commissioner|provincial|federal|planning (and|&) development|p&d|bpsc|fpsc|nadra|fbr\b|federal board of revenue|nha\b|wapda|pia\b|pakistan railways|district (education|administration)|civil service|cabinet|assembly|municipal|development authority|\bdepartment of\b|directorate)/i, 'Government body', 'Government department / authority', 'government', PUB],
  [/\b(state bank of pakistan|\bsbp\b|secp\b|securities and exchange commission|pta\b|pakistan telecommunication authority|nepra|ogra|pemra|competition commission)/i, 'Regulator', 'Regulator', 'regulator', PUB],
  [/\b(undp|unicef|unesco|unhcr|unodc|unfpa|\bilo\b|\bwfp\b|\bwho\b|world bank|asian development bank|\badb\b|giz\b|usaid|fcdo|dfid|jica|\beu delegation|european union|gates foundation|oxfam|save the children|care international|irc\b|norwegian refugee|world vision|sdpi|aga khan (foundation|development network|rural support)|rspn|nrsp|brsp|balochistan rural support|akrsp|trust for democratic|idrac|hrcp|edhi)/i, 'International / development organisation', 'UN agency / donor / large NGO', 'development', PUB],
  // Banking & finance
  [/\b(hbl|habib bank|ubl|united bank|mcb|allied bank|abl\b|meezan|bank alfalah|alfalah|standard chartered|faysal|js bank|askari bank|bank al habib|habib metropolitan|national bank of pakistan|\bnbp\b|soneri|silkbank|samba|citibank|citi\b|hsbc|deutsche bank|dubai islamic|bankislami|sindh bank|bank of punjab|\bbop\b|zarai taraqiati|\bztbl\b|first women bank|summit bank|barclays|jpmorgan|goldman|morgan stanley|ubs\b|\bbank\b|insurance|jubilee|efu\b|state life|takaful|microfinance|khushhali|kashf|easypaisa|jazzcash|leasing|securities|asset management|capital)/i, 'Bank / financial institution', 'Banking & financial services', 'banking', 0],
  // Telecom, IT, consulting, industry
  [/\b(jazz|mobilink|telenor|ufone|zong|ptcl|nayatel|stormfiber|etisalat|vodafone|\bat&t|verizon|telecom)/i, 'Telecom operator', 'Telecommunications', 'telecom', 0],
  [/\b(systems limited|netsol|10pearls|folio3|arbisoft|techlogix|i2c|microsoft|google|amazon|aws\b|oracle|ibm\b|sap\b|cisco|meta\b|apple\b|software house|technologies|softwares?|infotech|\bit services)/i, 'Technology company', 'Information technology', 'it', 0],
  [/\b(pwc|pricewaterhouse|deloitte|\bey\b|ernst|kpmg|a\.?\s?f\.? ferguson|grant thornton|bdo\b|rsm\b|mckinsey|bcg\b|boston consulting|bain\b|accenture|hbs consulting|consulting)/i, 'Consulting / audit firm', 'Consulting & professional services', 'consulting', 0],
  [/\b(unilever|nestle|p&g|procter|engro|lucky|fauji|\bici\b|colgate|reckitt|coca[- ]cola|pepsi|shan foods|national foods|nishat|gul ahmed|packages|dawlance|toyota|honda|suzuki|textile|cement|steel|fertili[sz]er)/i, 'Corporate / manufacturing', 'Manufacturing & FMCG', 'industry', 0],
  [/\b(pso\b|pakistan state oil|ppl\b|pakistan petroleum|ogdcl|attock|shell|total parco|k-?electric|sui (northern|southern)|ssgc|sngpl|hubco|kapco|energy|power company|petroleum)/i, 'Energy company', 'Energy & utilities', 'energy', 0],
  [/\b(hospital|shaukat khanum|indus hospital|aga khan hospital|clinic|pharma|getz|searle|sanofi|gsk|abbott|healthcare|medical centre)/i, 'Healthcare / pharma', 'Healthcare & pharma', 'healthcare', 0],
  [/\b(pakistan army|pakistan navy|pakistan air force|\bispr\b|frontier corps|police|\brangers\b|defen[cs]e)/i, 'Armed forces / security', 'Defence & security', 'security', PUB]
];
let ORG_CUSTOM = [];
try { ORG_CUSTOM = Store.get('orgCustom', []) || []; } catch (e) {}
function addCustomOrg(name, sector, type, pub) { ORG_CUSTOM.push({ name, sector, type: type || 'Custom', pub: pub ? 1 : 0 }); try { Store.set('orgCustom', ORG_CUSTOM); } catch (e) {} }
const SECTOR_LABEL = { assessment: 'Assessment / examination', skills: 'Skills & TVET', education: 'Education', government: 'Government', regulator: 'Regulator', development: 'Development / NGO / UN', banking: 'Banking & finance', telecom: 'Telecom', it: 'IT', consulting: 'Consulting', industry: 'Industry / FMCG', energy: 'Energy', healthcare: 'Healthcare', security: 'Defence & security', unknown: 'Unclassified' };
const PUBLICISH = new Set(['assessment', 'skills', 'education', 'government', 'regulator', 'development', 'security']);

function classifyOrg(name, roleBlob) {
  const n = String(name || '').trim();
  if (!n) return { name: '—', known: false, sector: 'unknown', type: 'Employer not extracted', pub: 0, source: 'none' };
  const lc = n.toLowerCase();
  for (const o of ORG_CUSTOM) if (lc.includes(String(o.name).toLowerCase())) return { name: n, known: true, sector: o.sector, type: o.type, pub: o.pub, source: 'custom' };
  for (const [re, label, type, sector, pub] of ORG_REGISTRY) if (re.test(n)) return { name: n, known: true, sector, type, pub, label, source: 'registry' };
  // not in registry: try the role text (e.g. "Director of Examinations") but mark as inferred, never as verified
  return { name: n, known: false, sector: 'unknown', type: 'Not in registry: verify', pub: 0, source: 'unknown' };
}

// ---------- JD requirement parser ----------
const GENERIC_TERMS = /^(leadership|organi[sz]ational leadership|management|governance|operations|administration|strategy|strategic leadership)$/i;
function termTest(term) { const ws = term.toLowerCase().split(/\s+/).filter(w => w.length > 2).map(w => '(?=[\\s\\S]*\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '').slice(0, Math.max(5, w.length - 3)) + ')'); return ws.length ? new RegExp('^' + ws.join(''), 'i') : null; }
// ---------- Reading requirements from the JD ----------
const JD_NUM_WORD = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, twenty: 20 };
const JD_DEG_RE = /\b(master|bachelor|ph\.?d|doctorate|mba|degree)\b/i;
const JD_YRS_RE = /\b\d{1,2}\s*(?:(?:to|-|–)\s*\d{1,2}\s*)?(?:\+|or more)?\s*years?\b/i;
const JD_HEAD_WORDS = /^(requirements?|qualifications?|responsibilities|key responsibilities|about|what|who|must|benefits|skills|experience|education|nice|preferred|desirable|bonus|good to have|eligibility)/i;
const JD_NICE_HEAD = /^(nice[- ]to[- ]haves?|preferred( qualifications?| skills| experience)?|desirable( criteria| qualifications?)?|bonus( points)?|good[- ]to[- ]haves?|pluses)\b/i;
const JD_NICE_INLINE = /\b(preferred|preferably|is a plus|would be a plus|an advantage|advantageous|nice[- ]to[- ]have|desirable|ideally|a bonus)\b/i;
const JD_SUB_YEARS = /\b(?:including|incl\.?|with|of which)\s+(?:at least\s+|a minimum of\s+|minimum\s+|over\s+)?(\d{1,2})\s*(?:\+|or more)?\s*years?'?\s*(?:of\s+)?(?:experience\s+)?([^.;,]*)/i;
const JD_LEAD_RE = /\blead|\bmanag|supervis|\bhead\b|people management|\bteam\b/i;
// "six years" and "six (6) years" -> "6 years"
const jdNumWords = s => s.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|twenty)\b(?:\s*\(\s*\d{1,2}\s*\))?(?=\s*(?:\+|or more)?\s*(?:full[- ]time\s+)?years?)/gi, m => JD_NUM_WORD[m.split(/[\s(]/)[0].toLowerCase()]);
// JD lines ready for parsing: bullets stripped, number words as digits, paragraphs split into sentences, and a sentence
// that holds both a degree and a years requirement split into one clause each ("you hold a bachelor's ... and have 6 years ...")
function jdLines(jd) {
  const base = String(jd || '').replace(/[’‘]/g, "'").split('\n').map(s => s.replace(/^[\s•\-–*·]+/, '').replace(/^\d{1,2}[.)]\s+/, '').trim()).filter(Boolean).map(jdNumWords);   // strip bullets and "1." markers only, so "8 to 12 years" keeps its 8
  const out = [];
  base.forEach(l => (l.length > 160 ? l.split(/(?<=[.;])\s+(?=[A-Z])/) : [l]).forEach(s => {
    if (!(JD_DEG_RE.test(s) && JD_YRS_RE.test(s))) { out.push(s); return; }
    const segs = [];
    s.split(/,\s*(?:and\s+)?|\s+and\s+(?=(?:have|hold|bring|possess)\b|\d)/i).forEach(p => {
      const starts = JD_DEG_RE.test(p) || /^\s*(?:have|hold|bring|possess)?\s*(?:at least\s+|a minimum of\s+|minimum\s+)?\d{1,2}\s*(?:(?:to|-|–)\s*\d{1,2}\s*)?(?:\+|or more)?\s*years?/i.test(p);
      if (segs.length && !starts) segs[segs.length - 1] += ', ' + p; else segs.push(p);
    });
    segs.forEach(x => out.push(x.trim()));
  }));
  return out;
}
// lines under a "Nice to have" style heading, or that say "preferred" without also saying "required": advisory, never a gate
function jdNiceLines(lines) {
  const nice = new Set(); let inNice = false;
  lines.forEach(l => {
    const head = l.length < 60 && !/\d/.test(l) && !/[.;]$/.test(l) && (/:$/.test(l) || JD_HEAD_WORDS.test(l));
    if (head) { inNice = JD_NICE_HEAD.test(l.replace(/:$/, '').trim()); return; }
    if (inNice || (JD_NICE_INLINE.test(l) && !/\b(required|must|minimum|at least)\b/i.test(l))) nice.add(l);
  });
  return nice;
}
function parseJDCriteria(jd) {
  const raw = jdLines(jd), nice = jdNiceLines(raw);
  const hs = raw.findIndex(l => l.length < 60 && /qualif|requirement|experience|eligib|must/i.test(l) && !/\byears?\b/i.test(l));
  const pool = [...(hs >= 0 ? raw.slice(hs + 1, hs + 14) : []), ...raw.filter(l => JD_YRS_RE.test(l) || JD_DEG_RE.test(l))];
  const out = [], seen = new Set();
  pool.forEach(l => {
    const key = l.toLowerCase(); if (seen.has(key) || l.length < 12 || l.length > 260) return; seen.add(key);
    if (nice.has(l)) { out.push({ kind: 'skill', text: l, pref: true }); return; }
    const ym = l.match(/(\d{1,2})\s*(?:(?:to|-|–)\s*\d{1,2}\s*)?(?:\+|or more)?\s*years?/i);   // "8 to 12 years" -> minimum 8
    if (ym) {
      // "6 years in recruitment, including at least 2 years leading recruiters": the second condition becomes its own gate
      const tail = l.slice(ym.index + ym[0].length), sm = tail.match(JD_SUB_YEARS), main = sm ? l.slice(0, ym.index + ym[0].length + sm.index).replace(/[,\s]+$/, '') : l;
      const senior = /\b(senior|leadership|executive|head|director)\b/i.test(main.split(/experience/i)[0] || main);
      const after = (main.split(/\b(?:experience|expertise)\s+(?:in|of|within|as|across)\s+/i)[1] || '');
      const before = ((main.match(/years?'?\s+(?:of\s+)?(.+?)\s+(?:experience|expertise)\b/i) || [])[1] || '');   // "years of progressive enterprise cloud architecture and consulting experience"
      const inField = ((main.match(/years?'?\s+(?:of\s+)?(?:work\s+)?(?:in|within|across)\s+(.+)/i) || [])[1] || '');   // "At least 6 years in recruitment or talent acquisition"
      const rest = (after || (senior ? '' : before) || inField).replace(/\b(progressive|relevant|proven|hands-on|professional|extensive|demonstrated|solid)\b/gi, '').replace(/\s{2,}/g, ' ').replace(/\.$/, '').trim();
      const orgCond = /complex|public sector|large|multinational|institution/i.test(rest) && !/educat|assess|certif|skill/i.test(rest);
      const terms = orgCond ? [] : rest.split(/,|\bor\b|\band\b/i).map(s => s.trim()).filter(s => s.length > 3);
      const k = { kind: 'years', text: l, min: +ym[1], senior, orgCond, terms, noDomain: !orgCond && !terms.length && !senior };   // noDomain: the years need verifying, not auto-passing
      out.push(k);
      if (sm) {
        const desc = sm[2].replace(/\.$/, '').trim(), seniorSub = /\b(senior|executive|director|head)\b/i.test(desc), lead = !seniorSub && JD_LEAD_RE.test(desc);
        const subTerms = lead || seniorSub ? terms : desc.split(/,|\bor\b|\band\b/i).map(s => s.trim()).filter(s => s.length > 3);
        k.hasSub = true;
        out.push({ kind: 'years', text: `${sm[1]} years ${desc}`.trim(), parent: l, sub: true, min: +sm[1], senior: seniorSub, lead, orgCond: false, terms: subTerms, noDomain: !subTerms.length && !lead && !seniorSub });
      }
    } else if (JD_DEG_RE.test(l)) {
      const level = /ph\.?d|doctorate/i.test(l) ? 4 : /master|mba|m\.?phil|post ?graduate/i.test(l) ? 3 : 2;
      const fm = l.match(/(?:degree|master'?s?|bachelor'?s?|ph\.?d\.?)\s+(?:degree\s+)?in\s+(.+?)(?:,?\s*or\s+(?:a\s+)?(?:related|relevant)|\s+from\b|\.|$)/i);
      const anyField = fm && /^(?:an?y?\s+)?(?:discipline|field|subject|area)s?\b|^any\b/i.test(fm[1].trim());   // "in any discipline" names no subject
      out.push({ kind: 'degree', text: l, level, fields: fm && !anyField ? fm[1].split(/,|\bor\b|\band\b|\//i).map(s => s.trim()).filter(Boolean) : [], related: /related|relevant|equivalent/i.test(l), recog: /recogni[sz]ed|accredited/i.test(l) });
    } else if (/\b(strong|proven|knowledge|demonstrated|track record|ability)\b/i.test(l) && l.length > 25) out.push({ kind: 'skill', text: l });
  });
  return out.slice(0, 10);
}

// ---------- Education field matching ----------
const FIELD_FAM = {
  management: /manag|business|\bmba\b|commerce|administration|leadership|human resource|\bhrm?\b|entrepreneur|marketing|organi[sz]ation/i,
  social: /social|sociolog|psycholog|econom|political|international relations|development stud|anthropolog|public policy|\bpolicy\b|gender|criminolog|mass comm|journalism|peace|conflict|geograph|history|philosoph|\bmsw\b/i,
  education: /educat|teaching|curricul|pedagog|tesol|instruction|learning|\bm\.?ed\b|\bb\.?ed\b/i,
  public: /public admin|public policy|governance|public management|civil|\bmpa\b/i,
  technology: /comput|software|information (tech|system)|\bit\b|data (science|engineering)|\bcs\b|cyber|electrical|electronic|telecom/i
};
const FIELD_UNRELATED = /engineer|computer|software|information tech|physics|chemi|biolog|math|statistic|medic|pharm|nurs|\blaw\b|\bllm\b|accounting|financ|banking|architect|agricultur|data science|electrical|mechanical|\bcs\b/i;
function jdFamilies(fields) { const fam = new Set(); fields.forEach(f => { if (/manag|business/i.test(f)) fam.add('management'); if (/social/i.test(f)) fam.add('social'); if (/educat/i.test(f)) fam.add('education'); if (/public|admin|policy|govern/i.test(f)) { fam.add('public'); fam.add('management'); } if (/comput|software|information|data|technolog|\bit\b|engineer/i.test(f)) fam.add('technology'); }); return fam; }
function fieldVerdict(text, crit) {
  const t = String(text || '').toLowerCase(), fam = jdFamilies(crit.fields);
  if (!t.trim()) return 'unknown';
  for (const f of fam) if (FIELD_FAM[f].test(t)) return 'match';
  if (crit.fields.some(f => f.length > 3 && t.includes(f.toLowerCase()))) return 'match';
  return FIELD_UNRELATED.test(t) && !crit.related ? 'unrelated' : 'other';   // JD says "or a related field": never auto-fail a field the lists cannot classify
}
function evalDegree(c, crit) {
  const recs = (c.extra && c.extra.educationDetail || []).filter(r => r.type === 'degree');
  const done = recs.filter(r => r.status !== 'In progress');
  const best = Math.max(0, ...done.map(r => r.level));
  if (!done.length) return { status: 'unclear', evidence: recs.length ? 'Only in-progress degree found.' : 'No degree could be extracted from the CV; verify manually.' };
  const ok = done.filter(r => r.level >= crit.level);
  if (!ok.length) return { status: 'not_met', evidence: `Highest completed level is ${LEVEL_NAME[best]}, below the required ${LEVEL_NAME[crit.level]}.` };
  if (!crit.fields.length) return { status: 'met', evidence: ok[0].raw.slice(0, 120) };
  const rated = ok.map(r => ({ r, v: fieldVerdict(`${r.field} ${r.qualification}`, crit) }));
  const m = rated.find(x => x.v === 'match');
  const note = crit.recog ? ' HEC recognition of the institution is not verified automatically; confirm equivalence for foreign degrees.' : '';
  if (m) return { status: 'met', evidence: `${m.r.qualification}${m.r.institution ? ', ' + m.r.institution : ''}: field matches ${crit.fields.join(' / ')}.` + note };
  const u = rated.find(x => x.v === 'unknown' || (x.v === 'other' && crit.related));
  if (u) return { status: 'unclear', evidence: `${u.r.qualification}: level is met but the field "${u.r.field || 'not stated'}" is not in the JD list (${crit.fields.join(', ')}); recruiter to judge relatedness.` };
  return { status: 'not_met', evidence: `Level is met, but the field (${rated.map(x => x.r.field || x.r.qualification).join('; ')}) is outside ${crit.fields.join(', ')}.` };
}

// ---------- Experience evaluation ----------
const SENIOR_RE = /(?<!assistant |sub[- ]|section |personal |private |office )\b(chairman|chairperson|chief|ceo|coo|cfo|cto|president|vice president|\bvp\b|director|head of|general manager|\bgm\b|secretary|registrar|controller of|commissioner|dean|principal|managing|executive director|deputy director|additional|member board|partner)\b/i;
const MANAGER_RE = /\b(manager|lead\b|superintendent|in-?charge|coordinator|deputy|assistant director)\b/i;
// The base parser sometimes reads "Title | Employer | dates" as company=Title and drops the employer; repair it from the CV line itself.
function repairEntry(e, text) {
  if (e.roleTitle || !e.companyName || !e.tenure) return;
  const y0 = (String(e.tenure).match(/(?:19|20)\d{2}/) || [''])[0];
  const line = String(text || '').split('\n').find(l => l.includes('|') && y0 && l.includes(y0) && l.includes(e.companyName));
  if (!line) return;
  const segs = line.split('|').map(x => x.trim()).filter(x => x && !/^[\s\d\-–—,.()\/a-z]*(?:19|20)\d{2}[\s\S]*$/i.test(x.slice(0, 30)) || /[A-Za-z]{4}/.test(x.replace(/present|current|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec/ig, '')) && !/^\W*(?:19|20)\d{2}/.test(x));
  const clean = segs.filter(x => !/(?:19|20)\d{2}/.test(x));
  if (clean.length < 2) return;
  const org = clean.find(x => classifyOrg(x).known) || clean[1];
  e.companyName = org; e.roleTitle = clean.find(x => x !== org) || '';
}
const MON3 = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const nowMonthIdx = () => { const d = new Date(); return d.getFullYear() * 12 + d.getMonth(); };
// "Mar 2018 – Present" / "2010 – 2012" -> { start, end } as year*12+month (same scale as the core's intervals)
function tenureToIv(t) {
  const toks = [...String(t || '').matchAll(/(?:(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s+)?((?:19|20)\d{2})|\b(present|current|till date|to date|now)\b/gi)]; if (!toks.length || toks[0][3]) return null;
  const now = nowMonthIdx(), at = (m, y, first) => y * 12 + (m ? MON3.indexOf(m.slice(0, 3).toLowerCase()) : first ? 0 : 11);
  const start = at(toks[0][1], +toks[0][2], true); let end = toks[1] ? (toks[1][3] ? now : at(toks[1][1], +toks[1][2], false)) : at(null, +toks[0][2], false);
  if (end < start) end = start; return { start, end: Math.min(end, Math.max(start, now)) };
}
const isFutureEntry = e => !!(e && (e.futureDated || (e.iv && e.iv.start > nowMonthIdx())));
function localEntries(text) {   // work history from the local parser, in the core's entry shape
  if (typeof extractWorkHistory !== 'function') return [];
  try { return extractWorkHistory(text).map(w => { const iv = tenureToIv(w.tenure); return { roleTitle: w.roleTitle || '', companyName: w.companyName || '', tenure: w.tenure, grade: w.grade, futureDated: !!w.futureDated, iv, months: iv ? iv.end - iv.start + 1 : 0, keySummary: '', responsibilities: [], _local: true }; }); } catch (e) { return []; }
}
function roleTags(c, text) {
  let entries = (c.extra && c.extra.employment && c.extra.employment.entries) || [];
  if (!entries.some(e => e && e.iv)) { const loc = localEntries(text); if (loc.some(e => e.iv)) entries = loc; }   // finding 10: AI history without dates -> build tags from the local parser instead of skipping the candidate
  c._futureRoles = entries.filter(isFutureEntry);      // a role that starts after today is never counted; the recruiter sees it flagged
  return entries.filter(e => !isFutureEntry(e)).map(e => {
    repairEntry(e, text);
    const blob = `${e.roleTitle} ${e.keySummary || ''} ${(e.responsibilities || []).join(' ')}`.toLowerCase();
    return { e, blob, org: classifyOrg(e.companyName, blob), senior: SENIOR_RE.test(e.roleTitle) ? 2 : MANAGER_RE.test(e.roleTitle) ? 1 : 0 };
  });
}
// finding 10: keep the AI's own mandatory checks next to the local ones; when they disagree the requirement goes to the recruiter
function mergeAiChecks(local, ai) {
  if (!Array.isArray(ai) || !ai.length) return local;
  const tk = r => new Set(stemToks(String(r || '')));
  return local.map((m, i) => {
    const a = tk(m.requirement); let best = null, bs = 0;
    ai.forEach(x => { if (!x || !x.requirement) return; const b = tk(x.requirement); let n = 0; a.forEach(w => { if (b.has(w)) n++; }); const sc = n / Math.max(1, Math.min(a.size, b.size)); if (sc > bs) { bs = sc; best = x; } });
    if (!best || bs < 0.5) best = ai.length === local.length ? ai[i] : null;
    if (best && ['met', 'not_met'].includes(best.status) && ['met', 'not_met'].includes(m.status) && best.status !== m.status)
      return { requirement: m.requirement, status: 'unclear', evidence: `${m.evidence} The AI read this as "${best.status}" (${String(best.evidence || '').slice(0, 100)}): local engine and AI disagree, recruiter to decide.` };
    return m;
  });
}
function classifyRole(t, crit) {   // returns 'yes' | 'maybe' | 'no' with a reason
  const { org, blob, senior } = t, fixedPub = PUBLICISH.has(org.sector);
  let dom = 'yes', why = '';
  if (crit.noDomain) { dom = 'maybe'; why = 'requirement names no domain: relevance needs verifying'; }
  else if (crit.terms.length) {
    const spec = crit.terms.filter(x => !GENERIC_TERMS.test(x)), gen = crit.terms.filter(x => GENERIC_TERMS.test(x));
    const hits = spec.filter(x => { const r = termTest(x); return r && r.test(blob); });
    const sectorHit = fixedPub && ['assessment', 'skills', 'education'].includes(org.sector) && org.known;
    const textHit = spec.length && hits.length >= Math.max(1, Math.ceil(spec.length / 2));   // the role's OWN text covers at least half the domain terms: relevant whatever the employer's sector (a cloud architect at a telecom is a cloud architect)
    if (sectorHit || (fixedPub && hits.length >= 1) || (fixedPub && gen.length && senior >= 1)) { dom = 'yes'; why = `${SECTOR_LABEL[org.sector]} organisation`; }
    else if (textHit) { dom = 'yes'; why = `role text covers ${hits.length} of ${spec.length} domain terms`; }
    else if (hits.length >= 2 || (hits.length === 1 && org.sector === 'unknown')) { dom = 'maybe'; why = `text mentions ${hits.join(', ')} but employer sector is ${SECTOR_LABEL[org.sector]}`; }
    else { dom = 'no'; why = `${SECTOR_LABEL[org.sector]} employer, no JD domain evidence`; }
  }
  let lead = 'yes';
  if (crit.lead) {   // "2 years leading recruiters": a manager/lead title counts; a description of leading a team needs checking
    lead = senior >= 1 ? 'yes' : /\b(lead|led|leading|manag\w*|supervis\w*)\b[^.]{0,40}\b(team|recruiters|consultants|staff|people|reports|engineers)\b/i.test(blob) ? 'maybe' : 'no';
    if (lead !== 'yes') why = (why ? why + '; ' : '') + (lead === 'maybe' ? 'leads people per the role text, but the title is not a manager or lead title' : 'not a role leading people');
  }
  if (crit.senior) { lead = senior === 2 ? 'yes' : senior === 1 ? 'maybe' : 'no'; if (lead === 'no') why = (why ? why + '; ' : '') + 'title is not senior'; }
  let orgc = 'yes';
  if (crit.orgCond) { orgc = org.known ? 'yes' : 'maybe'; if (orgc === 'maybe') why = (why ? why + '; ' : '') + 'employer not in registry'; }
  const rank = { yes: 2, maybe: 1, no: 0 }, v = Math.min(rank[dom], rank[lead], rank[orgc]);
  return { v: v === 2 ? 'yes' : v === 1 ? 'maybe' : 'no', why: why || 'qualifies' };
}
function evalYears(c, crit, tags) {
  const conf = [], poss = [], excl = []; let undatedQual = 0;
  tags.forEach(t => {
    const r = classifyRole(t, crit), lab = `${t.e.roleTitle || 'Role'} at ${t.e.companyName || 'unknown employer'}`;
    if (!t.e.iv) { if (r.v !== 'no') undatedQual++; return; }
    (r.v === 'yes' ? conf : r.v === 'maybe' ? poss : excl).push({ iv: t.e.iv, lab, why: r.why, months: t.e.months });
  });
  const mc = mergeIntervals(conf.map(x => x.iv)).months, mp = mergeIntervals([...conf, ...poss].map(x => x.iv)).months, need = crit.min * 12;
  const y = m => (m / 12).toFixed(1) + ' yrs';
  const cl = a => a.slice(0, 4).map(x => `${x.lab} (${fmtDur(x.months)})`).join('; ');
  const anyDated = conf.length + poss.length + excl.length;
  let status = mc >= need ? 'met' : mp >= need || undatedQual || !anyDated ? 'unclear' : 'not_met';   // no dated role to judge = verify, never a silent fail
  let ev = `Qualifying: ${y(mc)} (need ${crit.min}).` + (conf.length ? ` Counted: ${cl(conf)}.` : '');
  if (poss.length) ev += ` Possible, needs verification (+${y(mp - mc)}): ${poss.slice(0, 3).map(x => `${x.lab}: ${x.why}`).join('; ')}.`;
  if (excl.length) ev += ` Not counted: ${excl.slice(0, 4).map(x => `${x.lab}: ${x.why}`).join('; ')}.`;
  if (undatedQual) ev += ` ${undatedQual} undated role(s) might qualify; dates needed.`;
  if (!anyDated) ev += ' No dated roles could be read from the CV; verify manually.';
  return { status, evidence: ev, months: mc + 0.5 * (mp - mc), possible: mp, total: tags.reduce((s, t) => s + (t.e.months || 0), 0) };
}
function evalSkill(c, crit, text) {
  const toks = [...new Set(stemToks(crit.text))]; if (!toks.length) return { status: 'unclear', evidence: 'Could not derive keywords.' };
  const low = new Set(stemToks(text)); const hit = toks.filter(w => low.has(w)), f = hit.length / toks.length;
  return { status: f >= 0.5 ? 'met' : 'unclear', evidence: f >= 0.5 ? `Keyword evidence: ${hit.slice(0, 6).join(', ')}.` : 'Little direct evidence in the CV; recruiter to judge. (Knowledge/"proven" criteria are never auto-failed.)' };
}

// ---------- Apply to every candidate: checks, sector relevance, gates, re-rank ----------
function applyEligibilityEngine(result, cvs, ctx0) {
  // a role profile (03-profile-scoring.js + jd-profile-*.js) owns the criteria, scoring and gates for its JD; the generic path below runs for every other JD
  const prof = (ctx0 && ctx0.profile) || (typeof pickProfile === 'function' ? pickProfile(result.roleTitle, ($('jdTextInput') && $('jdTextInput').value) || '') : null);
  if (prof && typeof applyProfileEligibility === 'function') return applyProfileEligibility(result, cvs, { ...(ctx0 || {}), profile: prof });
  const jd = ($('jdTextInput') && $('jdTextInput').value) || '', crit = typeof rbApplyGateEdits === 'function' ? rbApplyGateEdits(parseJDCriteria(jd), state.jobId) : parseJDCriteria(jd); /* a recruiter's corrections to the gates (js/14-rubric.js) apply here */ if (!crit.length) return; const ctx = { ...(ctx0 || {}), jobTitle: result.roleTitle || '' }; try { ctx.idf = buildIdf(cvs, jdResponsibilities(jd, ctx0)); } catch (e) { ctx.idf = null; }
  result.mandatoryRequirements = crit.filter(x => x.kind !== 'skill').map(x => x.text);
  result.candidates.forEach(c => {
    const cv = cvs.find(x => x.id === c.id), text = cv ? cv.text : '', tags = roleTags(c, text); c._tags = tags;
    const all = crit.map(k => { const r = k.kind === 'degree' ? evalDegree(c, k) : k.kind === 'years' ? evalYears(c, k, tags) : evalSkill(c, k, text); return { requirement: k.text, status: r.status, evidence: r.evidence, _r: r, _k: k }; });
    c.softChecks = all.filter(x => x._k.kind === 'skill').map(({ requirement, status, evidence }) => ({ requirement, status, evidence }));
    const checks = all.filter(x => x._k.kind !== 'skill');
    c.mandatoryChecks = mergeAiChecks(checks.map(({ requirement, status, evidence }) => ({ requirement, status, evidence })), result.engine === 'ai' ? c.mandatoryChecks : []);
    if (cv && cv._jdCopy && cv._jdCopy.share >= 0.5) c.mandatoryChecks.push({ requirement: 'The CV describes the candidate rather than repeating the job description', status: 'unclear', evidence: `${Math.round(cv._jdCopy.share * 100)}% of this CV repeats the job description word for word. That text was given no credit; check what is left before deciding.` });   // never a silent reject: the recruiter decides
    // sector relevance = share of dated career time that qualifies for the first domain-specific years criterion
    const dk = checks.findIndex(q => q._k.kind === 'years' && q._k.terms.length);
    const share = dk >= 0 && checks[dk]._r.total ? clamp(checks[dk]._r.months / checks[dk]._r.total, 0, 1) : null;
    const sc = (typeof screenCandidate === 'function') ? screenCandidate(c, crit, tags, jd, ctx, c.mandatoryChecks, text) : null; let raw = c.overallFitScore;
    if (sc) {
      const ai = result.engine === 'ai'; raw = ai ? Math.round(0.65 * sc.fit + 0.35 * raw) : sc.fit;
      c.dims = c.dims.map((d, k) => { const e = sc.dims[k]; if (e.score == null) return d; return ai && d.score != null ? { ...e, score: Math.round(0.65 * e.score + 0.35 * d.score), evidence: [...e.evidence, ...(d.evidence || []).slice(0, 1)] } : e; });
      c.screen = sc; const lab = k => DIMENSIONS[k].label;
      c.strengths = sc.dims.map((d, k) => ({ d, k })).filter(x => x.d.score != null && x.d.score >= 70).sort((a, b) => b.d.score - a.d.score).slice(0, 3).map(x => `${lab(x.k)} (${x.d.score}/100): ${x.d.evidence[0]}`);
      c.gaps = [...sc.dims.map((d, k) => ({ d, k })).filter(x => x.d.score != null && x.d.score < 55).map(x => `${lab(x.k)} (${x.d.score}/100): ${x.d.evidence[0]}`), ...sc.missed.slice(0, 2).map(x => `No evidence for JD responsibility: ${x}`)].slice(0, 5);
    }
    let fit = raw;
    const failed = c.mandatoryChecks.filter(m => m.status === 'not_met'), unclear = c.mandatoryChecks.filter(m => m.status === 'unclear');
    if (failed.length) fit = Math.min(fit, 45); else if (unclear.length) fit = Math.min(fit, 89);
    if (sc && fit >= 90 && (sc.dims[2].score < 70 || sc.dims[0].score < 65)) fit = 89;   // Optimal Fit needs real domain depth AND leadership level
    c.rawFitScore = raw; c.sectorRelevance = share; c.overallFitScore = fit;
    c.qualificationStatus = fit >= 90 ? 'Optimal Fit' : fit >= 50 ? 'Eligible' : 'Ineligible';
    const gate = failed.length ? 'Unmet: ' + failed.map(m => m.requirement).join(', ') + '.'
      : unclear.length ? 'Verify: ' + unclear.map(m => m.requirement).join(', ') + '.'
      : c.mandatoryChecks.length ? 'All mandatory checks passed.' : 'No mandatory checks extracted.';
    const limit = fit === raw ? '' : failed.length ? 'The mandatory requirements limit the score to 45%.'
      : unclear.length ? 'Pending checks limit the score to 89%.'
      : 'The top band requires leadership ≥70 and domain fit ≥65.';
    c.scoreNote = [raw === fit ? '' : 'Fit before limits: ' + raw + '%.', limit, gate].filter(Boolean).join(' ');
    c.qualificationRationale = c.qualificationAnalysisNote = [gate, limit].filter(Boolean).join(' ');
  });
  rankAndSummarise(result, cvs);
}
// sort, rank, comparison text and executive summary (shared by the generic path and the role-profile path)
function rankAndSummarise(result, cvs = []) {
  const inputOrder = new Map(cvs.map((cv, i) => [cv.id, i]));
  const gate = c => {
    const checks = c.mandatoryChecks || [];
    return checks.some(m => m.status === 'not_met') ? 2 : checks.some(m => m.status === 'unclear') ? 1 : 0;
  };
  const statuses = ['all checks passed', 'verification needed', 'unmet requirement'];
  // Use the same ordered keys for the sort and its explanation. Preserve
  // intake order on a true tie, without using a candidate's name.
  const keys = [
    [gate, 1, 'Mandatory checks', v => statuses[v]],
    [c => mandatorySummary(c).unmet, 1, 'Unmet requirements', String],
    [c => c.overallFitScore, -1, 'Fit after eligibility limits', v => v + '%'],
    [c => Math.round((c.screen?.domYears || 0) * 10), -1, 'Weighted domain experience', v => (v / 10).toFixed(1) + ' years'],
    [c => c.rawFitScore ?? c.overallFitScore, -1, 'Fit before eligibility limits', v => v + '%']
  ];
  const decidingKey = (a, b) => keys.find(([value]) => value(a) !== value(b));
  const compare = (a, b) => {
    const key = decidingKey(a, b);
    return key ? key[1] * (key[0](a) - key[0](b)) :
      (inputOrder.get(a.id) ?? cvs.length) - (inputOrder.get(b.id) ?? cvs.length);
  };
  const explain = (a, b) => {
    const key = decidingKey(a, b);
    if (!key) return 'Equal on all ranking factors. Listed in upload order.';
    const [value, , label, format] = key;
    return label + ': ' + format(value(a)) + ' vs ' + format(value(b)) + '.';
  };
  const L = result.candidates;
  L.sort(compare);
  L.forEach((c, i) => c.rank = i + 1);
  buildRankings(L);
  L.forEach((c, i) => {
    if (!c.ranking) return;
    c.ranking.compare = [L[i - 1], L[i + 1]].filter(Boolean).map(other =>
      'Compared with #' + other.rank + ' ' + other.name + ' — ' + explain(c, other));
    const s = c.screen;
    if (!s) return;
    const total = s.matrix.length;
    const partial = s.matrix.filter(row => row.status === 'partial').length;
    c.ranking.reasons.unshift(s.domYears.toFixed(1) + ' weighted domain years. ' +
      (total ? s.covered.length + ' of ' + total + ' responsibilities covered, ' + partial + ' partially matched and ' + s.missed.length + ' without evidence.' : 'No responsibilities extracted for comparison.'));
  });
  if (!L.length) { result.executiveSummary = 'No candidates to rank.'; return; }
  const n = result.candidates.length, ok = result.candidates.filter(c => c.mandatoryChecks.every(m => m.status === 'met')).length, bad = result.candidates.filter(c => c.mandatoryChecks.some(m => m.status === 'not_met')).length, top = result.candidates[0];
  result.executiveSummary = `${top.name} ranks #1 of ${n} (${top.overallFitScore}%, ${top.qualificationStatus}). ${ok} of ${n} meet every mandatory criterion; ${bad} fail at least one.` + (result.engine === 'local' ? ' (Local engine: verify evidence.)' : '');
}
const _enrichBase = enrichResult;
enrichResult = function (result, cvs, ctx) { _enrichBase(result, cvs, ctx); try { applyEligibilityEngine(result, cvs, ctx); } catch (e) { console.warn('Eligibility engine failed; keeping base result', e); } };

// Automated eligibility now follows the criteria: any failed criterion = Ineligible, any unclear = Pending, else Eligible.
autoEligibility = function (c) {
  const ma = mandatoryAssessment(c), why = [];
  const bad = c.mandatoryChecks.filter((m, i) => { const o = (getReview(c.id).overrides || {})[i]; return (o === 'confirmed' ? 'met' : o === 'not_met' ? 'not_met' : m.status) === 'not_met'; });
  if (ma.state === 'fail') { why.push('Not met: ' + bad.map(m => m.requirement.slice(0, 70)).join(' | ')); return { status: 'ineligible', why }; }
  if (ma.state === 'review') { why.push(ma.label + '; recruiter verification needed'); return { status: 'pending', why }; }
  why.push(ma.state === 'none' ? 'No mandatory criteria detected in the JD' : 'All mandatory criteria met'); return { status: 'eligible', why };
};

// Evidence + employer tagging panel under the eligibility tab
const _assessEligBase = assessEligibility;
assessEligibility = function (c) {
  const base = _assessEligBase(c); if (!c._tags) return base;
  const stI = { met: '✓', not_met: '✗', unclear: '?' };
  const ev = c.mandatoryChecks.map(m => `<li><b>${stI[m.status]}</b> ${esc(m.requirement)}<div class="text-pwc-grey">${esc(m.evidence)}</div></li>`).join('');
  const rows = c._tags.map(t => `<tr><td class="py-1 pr-2">${esc(t.e.companyName || '—')}</td><td class="pr-2">${esc(t.e.roleTitle || '—')}</td><td class="pr-2">${esc(SECTOR_LABEL[t.org.sector])}</td><td class="pr-2">${esc(t.org.type)}</td><td>${t.org.source === 'registry' || t.org.source === 'custom' ? 'Recognised' : '<span class="text-amber-700">Unverified</span>'}</td></tr>`).join('');
  const fut = (c._futureRoles || []).length ? `<p class="text-amber-700">⚠ ${(c._futureRoles || []).length} future-dated role(s) ignored: ${(c._futureRoles || []).map(e => esc((e.roleTitle || 'Role') + ' (' + (e.tenure || '') + ')')).join('; ')}. Confirm with the candidate.</p>` : '';
  return base + `<div class="glass-card p-6 text-xs space-y-3 mt-6">${fut}<h3 class="font-serif text-base font-bold">Criterion evidence</h3><ul class="space-y-2">${ev}</ul>${(c.softChecks || []).length ? `<h3 class="font-serif text-base font-bold pt-2">Knowledge / capability criteria (advisory, never auto-fail)</h3><ul class="space-y-2">${c.softChecks.map(m => `<li><b>${m.status === 'met' ? '✓' : '?'}</b> ${esc(m.requirement)}<div class="text-pwc-grey">${esc(m.evidence)}</div></li>`).join('')}</ul>` : ''}${c.sectorRelevance != null ? `<p>Sector relevance of career: <b>${Math.round(c.sectorRelevance * 100)}%</b> (generic score ${c.rawFitScore}% → ${c.overallFitScore}%)</p>` : ''}${c.screen && c.screen.matrix && c.screen.matrix.length ? `<h3 class="font-serif text-base font-bold pt-2">JD responsibility evidence</h3><ul class="space-y-2">${c.screen.matrix.map(x => `<li><b>${x.status === 'covered' ? '✓' : x.status === 'partial' ? '~' : '✗'}</b> ${esc(x.req)}<div class="text-pwc-grey">${x.evidence ? esc(x.who) + ': “' + esc(x.evidence) + '”' : 'No supporting statement found in the CV.'}</div></li>`).join('')}</ul>` : ''}<h3 class="font-serif text-base font-bold pt-2">Employer tagging</h3><div class="overflow-x-auto"><table class="w-full text-left"><tr class="text-pwc-grey"><th>Employer</th><th>Role</th><th>Sector</th><th>Type</th><th>Status</th></tr>${rows}</table></div></div>`;
};
