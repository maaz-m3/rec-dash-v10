// =========================================================================
// TALENTLENS: AGE + HISTORY v2 (targeted additions; the scoring/parsing engine is not modified)
//   - education: own section-aware, multi-line parser (reads the CV text; falls back to the engine's list)
//   - employment: adds table rows and paragraph-form roles on top of the engine's parsed roles
//   - age: explicit DOB/age -> bachelor's graduation year - assumed graduation age -> "Age Not Available".
//          Work history is only a consistency check and is NEVER added to a graduation age.
// =========================================================================
state.gradAge = 22;

// ---------- Degree / qualification recognition (case-sensitive for short forms so "be"/"ms" in prose never match) ----------
const DEG_L4 = /\b(ph\.?\s?d|d\.?\s?phil|doctorate|doctoral)\b/i;
const DEG_L3_I = /\b(masters?|master's|m\.?\s?sc|m\.?\s?phil|m\.?\s?eng|m\.?\s?tech|mba|emba|m\.?\s?com|llm|post\s?-?graduate\s+diploma|pgd)\b/i;
const DEG_L3_CS = /\b(M\.?\s?Ed\b|M\.?ED\b|MS|MA|MCS|MIT|M\.S\.|M\.A\.)(?![a-z])/;
const DEG_L2_I = /\b(bachelors?|bachelor's|b\.?\s?sc|b\.?\s?eng|b\.?\s?tech|b\.?\s?com|bba|llb|undergraduate|mbbs)\b/i;
const DEG_L2_CS = /\b(B\.?\s?Ed\b|B\.?ED\b|BS|BE|BA|BCS|BIT|BSCS|BSSE|BSEE|BSIT|B\.S\.|B\.E\.|B\.A\.)(?![a-z])/;
const DEG_L1 = /\b(diploma|associate degree|dae)\b/i;
const SCHOOL_RE = /\b(matric(ulation)?|intermediate|f\.?\s?sc|hssc|ssc|o[- ]levels?|a[- ]levels?|high school|secondary school)\b/i;
const PROF_RE = /\b(ACCA|FCCA|CIMA|ACMA|FCMA|CFA|CPA|ICAP|ICMAP|ACA|FCA|CMA|CIA|FRM|chartered accountant|chartered)\b/;
const MEMBER_LINE = /^(member(ship)?|fellow(ship)?|associate member|affiliate)\b|\b(member|fellow) (of|in)\b|\bmembership\b/i;
const INST_RE = /\b(universit(y|ies)|college|institute|school|academy|polytechnic|board|campus|iba|nust|lums|fast|ned|comsats|giki|szabist|aga khan|iqra|bahria|ku|uet)\b/i;
const EDU_HEAD = /^(education(al)?( (background|history|qualifications?|details|&\s*training|and training))?|academic( (background|qualifications?|record|history|credentials|profile))?|qualifications?|academics)$/i;
const CERT_HEAD = /^((professional|technical|additional)\s+)?(certifications?|certificates?|licen[cs]es?( (&|and) certifications?)?|courses|trainings?|training (&|and) (courses|certifications?)|qualifications?|development)$/i;
const MEM_HEAD = /^((professional|industry)\s+)?(memberships?|affiliations?|associations?)$/i;
function degreeLevel(s) {
  s = String(s || '');
  if (DEG_L4.test(s)) return 4;
  if (DEG_L3_I.test(s) || DEG_L3_CS.test(s)) return 3;
  if (DEG_L2_I.test(s) || DEG_L2_CS.test(s)) return 2;
  if (DEG_L1.test(s)) return 1;
  return 0;
}
const isYearOnly = l => /^\(?\s*((19|20)\d{2})(\s*[-–—to]+\s*((19|20)\d{2}|present|ongoing|current|expected\s*(19|20)\d{2}))?\s*\)?$/i.test(l.trim());
const isGradeLine = l => /^(c?gpa|grade|percentage|marks|result|class|first class|distinction|thesis|dean|honou?rs?|score)\b/i.test(l.trim()) || /^\(?(c?gpa|grade)\b/i.test(l.trim());

function fieldOfStudy(q) {
  let t = String(q || '').replace(/\(\s*hons\.?\s*\)/ig, ' ').replace(/\s+/g, ' ').trim();
  const abbr = /^(?:B\.?\s?Sc\.?|B\.?\s?S\.?|B\.?\s?E\.?|B\.?\s?A\.?|B\.?\s?Com\.?|BBA|BCS|BIT|MBBS|LLB|M\.?\s?Sc\.?|M\.?\s?S\.?|M\.?\s?A\.?|M\.?\s?Phil\.?|M\.?\s?Eng\.?|B\.?\s?Eng\.?|B\.?\s?Tech\.?|M\.?\s?Tech\.?|Ph\.?\s?D\.?|MBA|EMBA)(?=[\s.(:,\-–]|$)/i;
  const word = /^(?:bachelors?|bachelor's|masters?|master's|doctor(?:ate)?(?: of philosophy)?|post\s?-?graduate diploma|diploma|associate degree)(?:\s+(?:of|in)\s+(?:science|arts|engineering|technology|commerce|business administration|philosophy|laws)\b)?(?:\s+degree)?/i;
  const before = t; t = t.replace(word, '').trim(); if (t === before) t = t.replace(abbr, '').trim();
  t = t.replace(/^[\s.:,\-–—]+/, '').replace(/^(?:in|of)\s+/i, '').replace(/^\(([^)]+)\)$/, '$1').replace(/[\s,;:\-–—]+$/, '').trim();
  return t && t.length < 70 && !/^\d/.test(t) ? t : '';
}
function parseEduRecord(S, kind) {
  const nowY = new Date().getFullYear(), raw = S;
  const head = S.split(/\s*\|\s*/)[0];
  let level = degreeLevel(head), type;
  const prof = PROF_RE.test(head) || PROF_RE.test(S) && level === 0;
  if (SCHOOL_RE.test(head) && level === 0) type = 'school';
  else if (level > 0) type = 'degree';
  else if (kind === 'member' || (MEMBER_LINE.test(head) && !prof)) type = 'membership';
  else if (prof) type = 'professional';
  else if (kind === 'cert' || CERT_RE.test(head) || /certif|licen[cs]e|course|training|diploma/i.test(head)) type = 'certification';
  else type = kind === 'edu' ? 'other' : 'certification';
  const ys = (S.match(/\b(?:19|20)\d{2}\b/g) || []).map(Number).filter(y => y >= 1960 && y <= nowY + 8);
  const inProg = /\b(in progress|pursuing|currently|ongoing|expected|anticipated|present|current|final year|enrolled|appearing|candidate)\b/i.test(S);
  let startYear = null, endYear = null;
  const presentEnd = /(?:19|20)\d{2}\s*(?:[-–—]|to)\s*(present|ongoing|current)\b/i.test(S);
  if (presentEnd) { startYear = ys[0] ?? null; endYear = null; }
  else if (ys.length >= 2) { startYear = ys[0]; endYear = ys[ys.length - 1]; }
  else if (ys.length === 1) { if (/\b(since|from)\b\s*[:\-]?\s*(\w+\s+)?(19|20)\d{2}/i.test(S)) startYear = ys[0]; else endYear = ys[0]; }
  const status0 = (inProg && (endYear == null || endYear >= nowY || /expected|anticipated|pursuing|in progress|ongoing|present|current/i.test(S))) || (endYear != null && endYear > nowY) ? 'In progress' : (endYear != null ? 'Completed' : 'Not Provided');
  const status = type === 'membership' ? (endYear != null && !presentEnd ? 'Completed' : 'Not Provided') : status0;
  // split into parts, drop years / grades
  let parts = S.split(/\s*\|\s*|\s+[–—-]\s+|,\s+(?=[A-Z(])/).map(p => p.replace(/\(?\b(?:19|20)\d{2}\b(?:\s*[-–—]\s*(?:(?:19|20)\d{2}|present|ongoing|current))?\)?/gi, '').replace(/\b(expected|anticipated|in progress|pursuing|ongoing)\b/ig, '').replace(/\(\s*[,;\s]*\)/g, '').replace(/[\s,;:\-–—(]+$/g, '').trim()).filter(p => p.length > 1 && !isGradeLine(p) && !/^(c?gpa|cgpa)\b/i.test(p));
  let institution = '', field = '';
  const ISSUER_RE = /\b(institute|council|association|board|foundation|amazon|aws|microsoft|google|cisco|hashicorp|oracle|pmi|isaca|isc2|scrum|axelos|coursera|udemy|linkedin|ibm|red hat|comptia|salesforce|vmware|sap)\b/i;
  let qualParts = parts;
  if (type === 'certification' && parts.length > 1) { const iss = parts.slice(1).find(p => INST_RE.test(p) || ISSUER_RE.test(p)); const rest = parts.slice(1).filter(p => p !== iss); qualParts = [[parts[0], ...rest].join(' – '), ...(iss ? [iss] : [])]; }
  const qual = (type === 'certification' ? qualParts[0] : parts[0]) || head;
  const instPart = qualParts.slice(1).find(p => INST_RE.test(p) || (type === 'certification' && ISSUER_RE.test(p))) || (type === 'certification' ? [] : parts.slice(1)).find(p => p.length <= 45 && degreeLevel(p) === 0 && !/^[a-z]/.test(p));
  if (instPart) institution = instPart;
  if (type === 'degree' || type === 'school') {
    field = fieldOfStudy(qual);
    const mInst = qual.match(/((?:[A-Z][\w&.'-]*\s+){0,3}(?:University|College|Institute|School|Academy)\b.*)$/);
    if (mInst && !institution) { institution = mInst[1].trim(); field = fieldOfStudy(qual.slice(0, qual.indexOf(mInst[1])).trim() || qual) ; }
    if (!field && parts[1] && !INST_RE.test(parts[1]) && instPart !== parts[1] && degreeLevel(parts[1]) === 0 && parts[1].length < 50 && parts.length > 2) field = parts[1];
  } else if (type === 'professional') { field = 'Professional Qualification'; const body = (S.match(PROF_RE) || [])[0]; if (body && !INST_RE.test(institution)) institution = body; }
  else if (type === 'membership') field = 'Professional Membership'; else field = 'Certification';
  return { raw, qualification: qual, degree: qual, institution, field, startYear, endYear, gradYear: endYear, status, level, type, isCert: type === 'professional' || type === 'certification' || type === 'membership' };
}
function extractEducationRecords(text, fallbackList) {
  const raw = String(text || '').split('\n').map(s => s.trim()).filter(Boolean), recs = [];
  const kindOf = l => { const h = headNorm(l); if (l.length >= 55) return null; if (EDU_HEAD.test(h)) return 'edu'; if (CERT_HEAD.test(h)) return 'cert'; if (MEM_HEAD.test(h)) return 'member'; return null; };
  const isBoundary = l => { const h = headNorm(l); if (/^(?:awards?|honou?rs?|achievements?|publications?|projects?)(?: and (?:awards|honou?rs|achievements))?$/.test(h)) return true; return l.length < 50 && !l.includes('|') && (EXP_HEAD_RE.test(h) || END_HEAD_RE.test(h) || kindOf(l)) || (/^[A-Z][A-Z &/]{3,40}$/.test(l) && degreeLevel(l) === 0 && !INST_RE.test(l) && !PROF_RE.test(l)); };
  for (let i = 0; i < raw.length; i++) {
    const kind = kindOf(raw[i]); if (!kind) continue;
    const sec = []; let j = i + 1; while (j < raw.length && !(isBoundary(raw[j]) && !(kindOf(raw[j]) === null && degreeLevel(raw[j]) > 0))) { sec.push(cleanLine(raw[j])); j++; }
    let cur = null; const HDR = /^(qualification|degree|institution|university|college|school|field( of study)?|major|start( year| date)?|end( year| date)?|graduation( year| date)?|year|status|from|to|period|duration|grade|cgpa|programme|program|course)$/i;
    const flush = () => { if (cur) { const S = cur.join(' | '); if (!(S.includes('|') && S.split('|').every(c => HDR.test(c.trim())))) { const r = parseEduRecord(S, kind); if (r.type !== 'other' || (INST_RE.test(S) && /(19|20)\d{2}/.test(S))) recs.push(r); } } cur = null; };
    sec.filter(Boolean).forEach(l => {
      const starts = degreeLevel(l) > 0 || PROF_RE.test(l) || SCHOOL_RE.test(l) || kind === 'cert' || kind === 'member';
      const attach = isYearOnly(l) || isGradeLine(l) || (cur && INST_RE.test(l) && !starts) || (cur && !starts && l.length < 60);
      if (cur && attach && !(kind !== 'edu' && !isYearOnly(l) && !INST_RE.test(l) && !isGradeLine(l))) cur.push(l); else { flush(); cur = [l]; }
    }); flush(); i = j - 1;
  }
  const norm = s => String(s).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  // Short CVs may end with a single degree line and no section heading.
  // Require a leading credential, institution and date. Ignore job requirements.
  if (!recs.some(r => r.type === 'degree')) {
    for (const line of raw) {
      const row = cleanLine(line);
      if (!/^(?:[BM]\.?\s?Ed|BBA|MBA|LLB|LLM|BS|BA|BSc|BCom|BTech|MSc|BEng|MEng|Ph\.?D|Bachelor(?:'s)?|Master(?:'s)?)\b/i.test(row) ||
          !INST_RE.test(row) || !/\b(?:19|20)\d{2}\b/.test(row) ||
          /\b(required|preferred|seeking|mandatory|minimum|applicants?|must|desired)\b/i.test(row)) continue;
      const record = parseEduRecord(row, 'edu');
      if (record.type === 'degree') recs.push(record);
    }
  }
  (fallbackList || []).forEach(l => { const n = norm(l).split(' ').filter(w => w.length > 2); if (!n.length) return; if (!recs.some(r => { const rn = norm(r.raw); return n.filter(w => rn.includes(w)).length / n.length >= 0.6; })) { const r = parseEduRecord(l, 'edu'); if (r.level > 0 || r.isCert) recs.push(r); } });
  const uniq = []; recs.forEach(r => { if (!uniq.some(u => norm(u.qualification) === norm(r.qualification) && u.endYear === r.endYear)) uniq.push(r); });
  return uniq;
}
function parseEducation(lines) { return (lines || []).map(l => parseEduRecord(l, 'edu')); }   // kept for backward compatibility

// ---------- Employment: tables and paragraphs, merged with (never replacing) the engine's parsed roles ----------
const P_MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?,?\\s+';
const P_DATE = '(?:' + P_MON + ')?(?:19|20)\\d{2}';
const P_RANGE = new RegExp('(' + P_DATE + ')\\s*(?:to|until|till|through|and|-|–|—)\\s*(' + P_DATE + '|present|current|now|date)', 'i');
const TITLE_PHRASE = /((?:(?:Senior|Junior|Lead|Principal|Chief|Assistant|Associate|Deputy|Regional|Group|Executive|Head of|Vice)\s+)*(?:[A-Z][A-Za-z&]+\s+){0,2}(?:Engineer|Manager|Analyst|Consultant|Director|Officer|Specialist|Architect|Developer|Accountant|Administrator|Coordinator|Supervisor|Advisor|Executive|Associate|Intern|President|Controller|Auditor|Planner|Designer|Scientist|Technician)\b(?:\s+(?:of|for|in)\s+[A-Z][A-Za-z&]+)?)/;
const COMPANY_PHRASE = /\b(?:at|with|for|by|joined)\s+((?:[A-Z][\w&.'-]*)(?:\s+(?:&|and|of|for)?\s*[A-Z][\w&.'-]*){0,5})/;
const DATEISH = /^((jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s+)?(19|20)\d{2}$|^(present|current|ongoing|now|till date|to date)$/i;
function parseTableRoles(text) {
  const out = [], rows = String(text).split('\n').map(s => s.trim()).filter(l => l.split('|').length >= 3); let map = null;
  const HC = /^(employer|company|organi[sz]ation|firm)$/i, HT = /^(job title|title|position|designation|role)$/i, HS = /^(start( date)?|from)$/i, HE = /^(end( date)?|to)$/i, HP = /^(period|duration|dates?|tenure)$/i, HR = /^(key )?(responsibilities|duties|description|achievements)$/i;
  rows.forEach(l => {
    const cells = l.split('|').map(c => c.trim());
    if (cells.some(c => HC.test(c)) && cells.some(c => HT.test(c))) { map = {}; cells.forEach((c, i) => { if (HC.test(c)) map.company = i; else if (HT.test(c)) map.title = i; else if (HS.test(c)) map.start = i; else if (HE.test(c)) map.end = i; else if (HP.test(c)) map.period = i; else if (HR.test(c)) map.resp = i; }); return; }
    if (degreeLevel(cells[0]) > 0 || cells.some(c => INST_RE.test(c) && degreeLevel(l) > 0)) return;
    let role = '', company = '', tenure = '', resp = '';
    if (map && map.company != null && map.title != null) {
      role = cells[map.title] || ''; company = cells[map.company] || ''; resp = map.resp != null ? cells[map.resp] || '' : '';
      tenure = map.period != null ? cells[map.period] || '' : [cells[map.start], cells[map.end]].filter(Boolean).join(' – ');
    } else {
      const di = cells.findIndex((c, i) => DATEISH.test(c) && cells[i + 1] && DATEISH.test(cells[i + 1]));
      if (di < 0) return; tenure = cells[di] + ' – ' + cells[di + 1];
      const rest = cells.filter((c, i) => i !== di && i !== di + 1 && c); resp = rest.find(c => c.length > 45) || '';
      const cl = classifyHeader(rest.filter(c => c !== resp)); role = cl.role; company = cl.company;
    }
    if (!/(19|20)\d{2}/.test(tenure) || (!role && !company)) return;
    out.push({ roleTitle: role.trim(), companyName: company.trim(), tenure: tenure.trim(), keySummary: resp.trim().slice(0, 200), source: 'table' });
  });
  return out;
}
function parseParagraphRoles(text) {
  const out = [], units = String(text).split(/(?<=[.!?])\s+(?=[A-Z])|\n/).map(s => s.trim()).filter(s => s.length > 25);
  units.forEach(s => {
    // A continuing appointment in prose may have only a start date.
    // Require explicit "since" and a named role, never infer this from "from".
    const m = P_RANGE.exec(s) || new RegExp('^since\\s+(' + P_DATE + ')\\b', 'i').exec(s);
    if (!m) return;
    const tenure = (m[1] + ' – ' + (m[2] || 'Present')).replace(/\bpresent\b/i, 'Present').replace(/\bcurrent\b|\bnow\b|\bdate\b/i, 'Present');
    const asM = s.match(new RegExp('\\b(?:as|role of|position of)\\s+(?:an?\\s+|the\\s+)?' + TITLE_PHRASE.source)), tm = asM ? { 1: asM[1], index: asM.index } : (s.match(TITLE_PHRASE) ? { 1: s.match(TITLE_PHRASE)[1], index: s.match(TITLE_PHRASE).index } : null);
    if (!tm) return;
    const after = s.slice(s.indexOf(tm[1], tm.index) + tm[1].length), cm = after.match(COMPANY_PHRASE) || s.match(COMPANY_PHRASE);
    let company = cm ? cm[1].replace(/[\s,;.]+$/, '') : ''; if (company && tm[1].includes(company)) company = '';
    if (!m[2] && (!company || !/\b(?:has been|have been|serves as|working as|works as|is the|as a|as an)\b/i.test(s))) return;
    const tail = cm ? after.slice((after.indexOf(cm[0]) >= 0 ? after.indexOf(cm[0]) : 0) + cm[0].length) : '';
    const resp = tail.replace(/^[\s,;:.]*(?:where|during which|in which|and)?\s*(?:I\s+)?/i, '').replace(/[\s.]+$/, '');
    out.push({ roleTitle: tm[1].trim(), companyName: company, tenure, keySummary: resp.length > 12 ? resp.slice(0, 200) : '', source: 'paragraph' });
  });
  return out;
}
function roleQuality(e) {
  let q = 0; const r = e.roleTitle || '', c = e.companyName || '';
  if (r && r.length <= 60 && TITLE_RE.test(r)) q += 2; if (c && c.length <= 60) q += 1;
  if (/\b(I|my|we|where|which|worked as|served as)\b/.test(r + ' ' + c) || r.length > 80 || c.length > 80) q -= 3;
  if (/^(from|between|since)\b/i.test(r)) q -= 2; return q;
}
function experienceScope(text) {
  const out = []; let skip = false;
  const kind = l => { const t = l.trim(); if (!t || t.length >= 55 || t.includes('|')) return null; const h = headNorm(t); if (EDU_HEAD.test(h) || CERT_HEAD.test(h) || MEM_HEAD.test(h)) return 'skip'; if (EXP_HEAD_RE.test(h) || END_HEAD_RE.test(h) || (/^[A-Z][A-Z &/]{3,40}$/.test(t) && degreeLevel(t) === 0)) return 'keep'; return null; };
  String(text).split('\n').forEach(l => { const k = kind(l); if (k === 'skip') skip = true; else if (k === 'keep') skip = false; if (!skip) out.push(l); });
  return out.join('\n');
}
function extractEmploymentRecords(text, baseWH) {
  const out = (baseWH || []).map(w => ({ roleTitle: w.roleTitle || '', companyName: w.companyName || '', tenure: w.tenure || '', keySummary: w.keySummary || '', verified: w.verified, source: 'parser' }));
  let extra = []; try { const scoped = experienceScope(text); extra = [...parseTableRoles(scoped), ...parseParagraphRoles(scoped)]; } catch (e) { console.warn('Extra employment parsing skipped:', e); }
  const yrs = e => (String(e.tenure).match(/(?:19|20)\d{2}/g) || []).join('-');
  extra.forEach(e => {
    const i = out.findIndex(o => yrs(o) && yrs(o) === yrs(e));
    if (i < 0) out.push({ ...e }); else if (roleQuality(e) > roleQuality(out[i])) out[i] = { ...e, keySummary: e.keySummary || out[i].keySummary };
  });
  return out;
}

// ---------- Age ----------
function parseDobString(s) {
  let m, d, mo, y, note = '';
  const MI = k => MONTH_IDX[k.toLowerCase().slice(0, 3)];
  if ((m = s.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.]((?:19|20)\d{2})/))) { const a = +m[1], b = +m[2]; y = +m[3]; if (b > 12 && a <= 12) { mo = a; d = b; } else { d = a; mo = b; if (a <= 12 && b <= 12) note = 'Day/month order assumed to be dd/mm/yyyy.'; } }
  else if ((m = s.match(/((?:19|20)\d{2})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else if ((m = s.match(/(\d{1,2})(?:st|nd|rd|th)?[\s\-\/.,]+([A-Za-z]{3,9})\.?[\s\-\/.,]+((?:19|20)\d{2})/)) && MI(m[2]) != null) { d = +m[1]; mo = MI(m[2]) + 1; y = +m[3]; }
  else if ((m = s.match(/([A-Za-z]{3,9})\.?[\s\-\/.,]+(\d{1,2})(?:st|nd|rd|th)?[\s\-\/.,]+((?:19|20)\d{2})/)) && MI(m[1]) != null) { mo = MI(m[1]) + 1; d = +m[2]; y = +m[3]; }
  else if ((m = s.match(/((?:19|20)\d{2})/))) return { yearOnly: +m[1] };
  else return null;
  if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return null;
  return { y, mo, d, note };
}
function extractAgeSources(text, edu, emp) {
  const src = { stated: null, bachelor: null, reason: '', empCheck: null };
  const dobM = text.match(/(?:date\s+of\s+birth|d\.?\s?o\.?\s?b\.?|birth\s*date|born(?:\s+on|\s+in)?)\s*[:\-–]?\s*([^\n|]{4,40})/i);
  if (dobM) { const p = parseDobString(dobM[1]); if (p && p.yearOnly) src.stated = { kind: 'birthyear', year: p.yearOnly, source: 'Birth year stated in CV' }; else if (p) src.stated = { kind: 'dob', ...p, source: 'Date of birth stated in CV' }; }
  if (!src.stated || src.stated.kind === 'birthyear') { const am = text.match(/\b(?:age|aged)\s*[:\-–]?\s*(\d{2})\b/i) || text.match(/\b(\d{2})\s*[- ]?\s*years?\s*old\b/i); if (am && +am[1] >= 16 && +am[1] <= 75) src.stated = { kind: 'age', value: +am[1], source: 'Age stated in CV' }; }
  const degrees = (edu || []).filter(e => e.type === 'degree');
  const done = degrees.filter(e => e.level === 2 && e.status === 'Completed' && e.endYear).sort((a, b) => a.endYear - b.endYear);
  if (done.length) src.bachelor = { degree: done[0].qualification, institution: done[0].institution, gradYear: done[0].endYear };
  else if (degrees.some(e => e.level === 2 && e.status === 'In progress')) src.reason = "The bachelor's degree appears to be in progress, so there is no graduation year to estimate from.";
  else if (degrees.some(e => e.level === 2)) src.reason = "A bachelor's degree was found but it has no graduation year.";
  else if (degrees.some(e => e.level >= 3)) src.reason = "Only a postgraduate degree was found; the bachelor's graduation year is needed for an estimate.";
  else src.reason = 'No bachelor\'s degree with a graduation year was found in the education history.';
  const pg = degrees.filter(e => e.level >= 3 && e.status === 'Completed' && e.endYear).sort((a, b) => a.endYear - b.endYear)[0];
  if (pg) src.postgradYear = pg.endYear;
  src.empCheck = { firstWorkYear: emp && emp.firstStart != null ? Math.floor(emp.firstStart / 12) : null, careerYears: emp && emp.totalMonths != null ? emp.totalMonths / 12 : null };
  return src;
}
function deriveAge(src, gradAge, now = new Date()) {
  const base = { status: 'unavailable', age: null, type: 'Not Available', basis: '', source: '', confidence: null, verification: 'Age Not Verified', gradYear: null, assumedGradAge: null, birthYear: null, assumptions: [] };
  const nowY = now.getFullYear(), s = src && src.stated;
  const year = src?.bachelor?.gradYear;
  if (Number.isInteger(year) && year >= 1960 && year <= 2026) {
    base.presumed = { age: 22 + (2026 - year), year };
  }
  if (!s) return { ...base, basis: 'No explicit age or date of birth was found.', assumptions: ['The graduation estimate is unverified. Age is excluded from candidate scoring, ranking and eligibility.'] };
  let age = null, basis = '';
  if (s.kind === 'dob' && Number.isInteger(s.y) && Number.isInteger(s.mo) && Number.isInteger(s.d) && s.mo >= 1 && s.mo <= 12 && s.d >= 1 && s.d <= new Date(s.y, s.mo, 0).getDate()) {
    age = nowY - s.y; if (now.getMonth() + 1 < s.mo || (now.getMonth() + 1 === s.mo && now.getDate() < s.d)) age--; basis = 'Date of birth stated in CV';
  } else if (s.kind === 'age' && Number.isInteger(s.value)) { age = s.value; basis = 'Age explicitly stated in CV'; }
  else if (s.kind === 'birthyear' && Number.isInteger(s.year)) { age = nowY - s.year; basis = 'Birth year stated in CV'; }
  if (age == null || age < 16 || age > 100) return { ...base, basis: 'Age statement could not be validated.', assumptions: ['The extracted date/age was outside the supported range or invalid. Verify the source document manually.'] };
  return { ...base, status: 'stated', age, type: 'Self-reported', basis, source: s.source || basis, confidence: 'Source-stated; not independently verified', verification: 'Self-reported · independent verification required', birthYear: s.kind === 'birthyear' ? s.year : s.kind === 'dob' ? s.y : null, assumptions: ['Age is displayed for information only. It is not used in candidate scoring, ranking or automated eligibility.'] };
}

function extractAge(text, emp, edu, now = new Date(), gradAge) { return deriveAge(extractAgeSources(text, edu, emp), gradAge || state.gradAge, now); }
function ageLabel(a) { return a.status === 'stated' ? `${a.age} (self-reported in CV)` : 'Age Not Available'; }

const EMPTY_EXTRA = () => ({ contact: { email: null, phone: null, linkedin: null, location: null }, educationDetail: [], ageSrc: null, employment: { entries: [], totalMonths: null, relevantMonths: null, totalEstimated: false, overlaps: 0, gaps: [], flags: ['Employment analysis not available.'], promotions: [], progression: 'Not Available', stated: 0, current: null, firstStart: null, span: null, employerCount: 0, previousEmployerCount: 0 }, age: { status: 'unavailable', age: null, type: 'Not Available', confidence: null, basis: 'Age analysis not available.', verification: 'Age Not Verified', assumptions: [] } });
// Single source of truth: every view reads the age through here, so ranking, profile, reports and charts always agree.
function getExtra(c) { const ex = c.extra || EMPTY_EXTRA(); return ex.ageSrc ? { ...ex, age: deriveAge(ex.ageSrc, state.gradAge) } : ex; }
function enrichResult(result, cvs, ctx) {
  result.candidates.forEach(c => {
    try {
      const cv = cvs.find(x => x.id === c.id), text = cv ? cv.text : '', ex = EMPTY_EXTRA();
      ex.contact = extractContact(text); ex.educationDetail = extractEducationRecords(text, c.education);
      ex.employment = analyzeEmployment({ ...c, workHistory: extractEmploymentRecords(text, c.workHistory) }, text, ctx);
      ex.ageSrc = extractAgeSources(text, ex.educationDetail, ex.employment); ex.age = deriveAge(ex.ageSrc, state.gradAge); c.extra = ex;
    } catch (e) { console.warn('Enrichment failed for', c.name, e); c.extra = EMPTY_EXTRA(); c.extra.error = String(e.message || e); }
  });
}
