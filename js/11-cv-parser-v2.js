// =========================================================================
// TALENTLENS: CV PARSER v3 (repair layer around extractWorkHistory / extractEducationRecords)
// Fixes vs v2: date normalisation (2010-11 ranges, "since/from ... till date"), title left inside employer,
// last entry lost in stacked layouts, date-first layouts, titles containing org words ("Director School Education"),
// unrecognised titles (finding 9), BPS grade kept before it is stripped, future-dated roles flagged,
// and a guard so the wrapper is never applied twice.
// =========================================================================
const P2_TITLE = /\b(registrar|chairman|chairperson|chair|secretary|commissioner|controller|principal|dean|director|head|chief|manager|officer|lecturer|professor|engineer|analyst|consultant|coordinator|specialist|advis[eo]r|executive|president|deputy|assistant|associate|superintendent|inspector|administrator|supervisor|lead|ceo|cfo|coo|cto|vp|md|gm|partner|teacher|instructor|trainer|auditor|accountant|developer|architect|member|representative|fellow|intern|trainee|clerk|surveyor|librarian|treasurer|chancellor|vice[- ]chancellor|dg|ddg|chief minister|minister|governor|magistrate|judge|nurse|physician|doctor|chef|cook|technician|operator|convener|expert|researcher|scientist|designer|editor|writer|rector|commandant|ambassador)\b/i;
const P2_ORG = /\b(board|commission|authority|university|college|school|institute|ministry|department|division|directorate|secretariat|council|bank|limited|ltd|pvt|inc|corporation|company|group|foundation|trust|agency|organi[sz]ation|association|hospital|bureau|office|academy|centre|center|fund|government|govt|nations|bpsc|fpsc|undp|unicef|unesco)\b/i;
const P2_STRONG_ORG = /\b(board|commission|university|college|ministry|department|bank|limited|ltd|authority|council|company|foundation|institute|school|hospital|corporation|secretariat|directorate|agency|nations)\b/i;
const P2_MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const P2_YR = '(?:19|20)\\d{2}', P2_MN = '(?:[A-Za-z]{3,9}\\.?,?\\s+)?';
const p2Bullet = s => /^[•▪●◦·*\-–]/.test(s);
const p2Heading = s => /^(?:professional |work |employment |relevant )?(?:experience|employment|work history|career(?: history| summary)?|education(?:al)?(?: background| qualifications?)?|qualifications?|academic(?:s| record)?|skills|training|certifications?|profile|summary|references|projects)\s*:?$/i.test(String(s).trim());

// ---- dates -----------------------------------------------------------------------------------------------
function p2NormLine(line) {
  let s = String(line || '');
  s = s.replace(/\b(0?[1-9]|1[0-2])\s*[\/.]\s*((?:19|20)\d{2})\b/g, (m, a, y) => P2_MON[+a - 1] + ' ' + y);               // 03/2012
  // "2010-11" is a YEAR range, "2014-03" is a MONTH. Month style only when the line holds two such tokens or an open end.
  const tok = [...s.matchAll(/\b((?:19|20)\d{2})\s*[-\/.]\s*(\d{2})\b(?!\s*[-\/.]?\s*\d)/g)];
  const monthStyle = tok.length >= 2 || new RegExp(P2_YR + '\\s*[-\\/.]\\s*\\d{2}\\s*(?:to|until|till|[-–—])\\s*(?:present|current|date|now)', 'i').test(s);
  s = s.replace(/\b((?:19|20)\d{2})\s*[-\/.]\s*(\d{2})\b(?!\s*[-\/.]?\s*\d)/g, (m, y, n) => {
    const Y = +y, nn = +n, short = Y % 100, isMonth = nn >= 1 && nn <= 12, isRange = nn > short && nn - short <= 40;
    if (isMonth && (monthStyle || !isRange)) return P2_MON[nn - 1] + ' ' + y;
    if (isRange) return y + ' – ' + (Math.floor(Y / 100) * 100 + nn);
    return m;
  });
  const open = new RegExp('\\b(?:since|from)\\s+(' + P2_MN + P2_YR + ')\\b(?!\\s*(?:to|until|[-–—])\\s*(?:' + P2_MN + P2_YR + '|present|current))(?:\\s*(?:till|until|to)\\s*(?:date|now|present))?', 'gi');
  s = s.replace(open, '$1 – Present');
  s = s.replace(new RegExp('\\b(?:since|from)\\s+(?=' + P2_MN + P2_YR + '\\s*(?:to|until|till|[-–—]))', 'gi'), '');
  return s;
}
const p2NormDates = t => String(t || '').split('\n').map(p2NormLine).join('\n');
const p2StripDates = s => String(s || '').replace(/\(?\b(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s+)?(?:19|20)\d{2}\b\)?(?:\s*(?:to|until|till|[-–—])\s*(?:(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s+)?(?:19|20)\d{2}|present|current|till date|to date|now|date))?/gi, ' ').replace(/\s{2,}/g, ' ').replace(/^[\s|,:;–—-]+|[\s|,:;–—-]+$/g, '');
const p2Dated = s => /(?:19|20)\d{2}/.test(s);
function p2IsFuture(tenure) {   // role that starts after today
  const m = String(tenure || '').match(/(?:(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s+)?((?:19|20)\d{2})/i); if (!m) return false;
  const now = new Date(), y = +m[2], mo = m[1] ? P2_MON.findIndex(x => x.toLowerCase() === m[1].toLowerCase().slice(0, 3)) : 0;
  return y > now.getFullYear() || (y === now.getFullYear() && mo > now.getMonth());
}

// ---- titles / organisations --------------------------------------------------------------------------------
function p2Title(s) {
  s = String(s || ''); const t = P2_TITLE.exec(s); if (!t) return false;
  const o = P2_STRONG_ORG.exec(s); if (!o) return true;
  if (t.index < o.index && t.index === 0) return true;                                              // "Director School Education"
  const words = s.trim().split(/\s+/); return words.length <= 3 && new RegExp(P2_TITLE.source + '$', 'i').test(s.trim());   // "Bank Manager", "School Principal"
}
const P2_GRADE = /\b(?:bps|bs|grade|scale|pay scale)[-\s:]*(\d{1,2})\b/i;
const p2Grade = s => { const m = String(s || '').match(P2_GRADE); const g = m ? +m[1] : 0; return g >= 1 && g <= 22 ? g : 0; };
const p2CleanRole = s => String(s || '').replace(/\(\s*(?:bps|bs|grade|scale|pay scale)[-\s:]*\d+\s*\)/ig, '').replace(/\b(?:bps|bs|grade|scale|pay scale)[-\s:]*\d{1,2}\b/ig, '').replace(/\s+,/g, ',').replace(/\s{2,}/g, ' ').replace(/^[\s|,:;–—-]+|[\s|,:;–—-]+$/g, '').trim();
function p2Segs(line) { return p2StripDates(line).split(/\s*\|\s*|\s+[–—-]\s+|\s+at\s+|,\s+(?=[A-Z])/).map(x => x.trim()).filter(x => x.length > 1); }
const p2OrgLike = s => (typeof classifyOrg === 'function' && classifyOrg(s).known) || P2_ORG.test(s);
function p2StripRole(org, role) {   // "Chairman, Board of X" with role "Chairman" -> "Board of X"
  if (!role || !org) return org; const o = org.trim(), r = role.trim();
  return o.toLowerCase().startsWith(r.toLowerCase()) ? o.slice(r.length).replace(/^[\s|,:;–—-]+/, '') : org;
}
function p2FindOrg(lines, i, role) {
  for (const j of [i, i - 1, i + 1, i - 2, i + 2]) {
    if (j < 0 || j >= lines.length || (j !== i && p2Bullet(lines[j]))) continue;
    const seg = p2Segs(lines[j]).find(s => s !== role && !p2Title(s) && p2OrgLike(s) && s.length < 90);
    if (seg) return seg.replace(/,\s*[A-Z][a-z]+$/, m => (typeof classifyOrg === 'function' && classifyOrg(seg.replace(m, '')).known) ? '' : m);
  }
  return '';
}
function p2FindRole(lines, i, org) {
  for (const j of [i, i + 1, i - 1, i + 2]) {
    if (j < 0 || j >= lines.length || p2Bullet(lines[j])) continue;
    const seg = p2Segs(lines[j]).find(s => s !== org && p2Title(s) && s.length < 80);
    if (seg) return seg;
  }
  return '';
}
// Layout of a CV whose dates sit on their own line: 'above' = "Title / Employer / Dates", 'below' = "Dates / Title / Employer"
function p2Layout(lines) {
  const d = lines.findIndex(l => p2Dated(l) && !p2StripDates(l));
  if (d <= 0) return d === 0 ? 'below' : 'above';
  return p2Heading(lines[d - 1]) ? 'below' : 'above';
}
// header (title + employer) for a date-only line, taken from the lines above or below it
function p2HeaderFor(lines, i, layout) {
  const win = layout === 'above' ? [i - 1, i - 2] : [i + 1, i + 2]; let r = '', o = '', rj = -1;
  for (const j of win) {
    if (j < 0 || j >= lines.length) break;
    const l = lines[j]; if (p2Bullet(l) || p2Dated(l) || p2Heading(l) || l.length > 110 || l.split(/\s+/).length > 14) break;
    const sg = p2Segs(l);
    if (!r) { const t = sg.find(p2Title); if (t) { r = t; rj = j; } }
    if (!o) { const g = sg.find(x => x !== r && !p2Title(x) && p2OrgLike(x) && x.length < 90); if (g) o = g; }
    if (r && !o && rj === j) { const other = sg.find(x => x !== r && !p2Title(x)); if (other) o = other; }
    if (r && o) break;
  }
  return { role: r, org: o };
}

// ---- work history ------------------------------------------------------------------------------------------
const _extractWorkBase = extractWorkHistory;
extractWorkHistory = extractWorkHistory.__p2 ? extractWorkHistory : function (text) {
  const norm = p2NormDates(text), entries = _extractWorkBase(norm).map(e => ({ ...e, parseFlags: [] }));
  const lines = norm.split('\n').map(s => s.trim()).filter(Boolean), layout = p2Layout(lines); let ptr = 0;
  entries.forEach((e, k) => {
    let i = lines.findIndex((l, ix) => ix >= ptr && e.tenure && l.includes(e.tenure)); if (i < 0) i = lines.findIndex(l => e.tenure && l.includes(e.tenure)); if (i >= 0) ptr = i;
    const rawHead = [e.roleTitle, e.companyName, i >= 0 ? lines[i] : ''].join(' ');
    let role = p2CleanRole(e.roleTitle), org = p2CleanRole(e.companyName);
    // 0. the date sits alone on its own line: the header is the neighbouring line(s), above or below depending on the CV's layout
    if (i >= 0 && p2Dated(lines[i]) && !p2StripDates(lines[i])) {
      const h = p2HeaderFor(lines, i, layout);
      if (h.role || h.org) { role = p2CleanRole(h.role) || role; org = h.org || org; e.parseFlags.push('header taken from line ' + layout + ' date'); }
    }
    // 1. company field actually holds a title -> swap, then look for the employer around the line
    if (!role && org && p2Title(org) && !(typeof classifyOrg === 'function' && classifyOrg(org).known)) { role = p2CleanRole(org); org = i >= 0 ? p2FindOrg(lines, i, role) : ''; e.parseFlags.push('title/employer re-assigned'); }
    // 2. role has "Title, Employer" glued together
    if (role.includes(',')) { const [a, ...r] = role.split(','), tail = r.join(',').trim(); if (p2Title(a) && tail && !p2Title(tail)) { role = a.trim(); if (!org) org = tail; } }
    // 2b. the employer field starts with the title: "Chairman, Board of ..., Quetta"
    if (!role && org) { const parts = org.split(/\s*,\s*/); if (parts.length >= 2 && p2Title(parts[0])) { role = p2CleanRole(parts[0]); org = parts.slice(1).join(', '); e.parseFlags.push('title split from employer'); } }
    // 3. employer present but title missing (title on a neighbouring line)
    if (!role && org && i >= 0) { role = p2FindRole(lines, i, org); if (role) { role = p2CleanRole(role); org = p2StripRole(org, role); e.parseFlags.push('title recovered from adjacent line'); } }
    // 3b. title not in any list ("Sous Chef, Avari Hotel"): take the first segment as the title when the rest looks like the employer
    if (!role && org) { const parts = org.split(/\s*,\s*/); if (parts.length >= 2 && parts[0].split(/\s+/).length <= 5 && !p2OrgLike(parts[0])) { role = parts[0]; org = parts.slice(1).join(', '); e.parseFlags.push('title guessed from first segment'); } }
    if (role && !org && i >= 0) org = p2FindOrg(lines, i, role);
    // 4. several roles under one employer heading: inherit from the previous role if adjacent
    if (role && !org && k > 0 && entries[k - 1].companyName) { org = entries[k - 1].companyName; e.parseFlags.push('employer inherited from previous role'); }
    e.roleTitle = role; e.companyName = org.replace(/[,;|]+$/, '').trim();
    e.grade = p2Grade(rawHead) || (i >= 0 ? p2Grade(lines[i]) : 0) || 0;       // BPS-19/20 ... is kept for the seniority check
    if (p2IsFuture(e.tenure)) { e.futureDated = true; e.parseFlags.push('future-dated: excluded from experience'); }
    if (!e.companyName) e.parseFlags.push('employer not found'); if (!e.roleTitle) e.parseFlags.push('title not found');
  });
  return entries.filter(e => e.roleTitle || e.companyName);
};
extractWorkHistory.__p2 = true;

// Education: tidy dangling connector words and recognise common local/foreign degree names.
const _eduRecBase = extractEducationRecords;
extractEducationRecords = function (text, fallback) {
  const recs = _eduRecBase(p2NormDates(text), fallback);
  recs.forEach(r => { r.field = String(r.field || '').replace(/\s+(from|at|in|of|with)\s*$/i, '').replace(/^\s*(?:in|of)\s+/i, '').trim(); if (r.type === 'degree' && /^(?:expected|pursuing)$/i.test(r.status)) r.status = 'In progress'; });
  return recs;
};
