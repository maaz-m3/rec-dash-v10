// =========================================================================
// TALENTLENS: CV PARSER v2 (repair layer around extractWorkHistory / extractEducationRecords)
// =========================================================================
const P2_TITLE = /\b(registrar|chairman|chairperson|chair|secretary|commissioner|controller|principal|dean|director|head|chief|manager|officer|lecturer|professor|engineer|analyst|consultant|coordinator|specialist|advis[eo]r|executive|president|deputy|assistant|associate|superintendent|inspector|administrator|supervisor|lead|ceo|cfo|coo|cto|vp|partner|teacher|instructor|trainer|auditor|accountant|developer|architect|member|representative|fellow|intern|trainee|clerk|surveyor|librarian|treasurer|chancellor|vice[- ]chancellor|dg|ddg|chief minister|minister|governor|magistrate|judge|nurse|physician|doctor)\b/i;
const P2_ORG = /\b(board|commission|authority|university|college|school|institute|ministry|department|division|directorate|secretariat|council|bank|limited|ltd|pvt|inc|corporation|company|group|foundation|trust|agency|organi[sz]ation|association|hospital|bureau|office|academy|centre|center|fund|government|govt|nations|bpsc|fpsc|undp|unicef|unesco)\b/i;
const P2_STRONG_ORG = /\b(board|commission|university|college|ministry|department|bank|limited|ltd|authority|council|company|foundation|institute|school|hospital|corporation|secretariat|directorate|agency|nations)\b/i;
const P2_MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function p2NormDates(t) {   // 03/2012, 3-2012, 2012-03  ->  Mar 2012
  return String(t || '')
    .replace(/\b(0?[1-9]|1[0-2])\s*[\/.]\s*((?:19|20)\d{2})\b/g, (m, a, y) => P2_MON[+a - 1] + ' ' + y)
    .replace(/\b((?:19|20)\d{2})\s*[-\/.]\s*(0[1-9]|1[0-2])\b(?!\s*[-\/.]?\s*\d)/g, (m, y, a) => P2_MON[+a - 1] + ' ' + y)
    .replace(/\b(?:since|from)\s+((?:[A-Za-z]{3,9}\.?,?\s+)?(?:19|20)\d{2})\b(?!\s*(?:to|[-–—]))/gi, '$1 – Present');
}
const p2Title = s => P2_TITLE.test(String(s || '')) && !P2_STRONG_ORG.test(String(s || ''));
const p2StripDates = s => String(s || '').replace(/\(?\b(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s+)?(?:19|20)\d{2}\b\)?(?:\s*(?:to|until|till|[-–—])\s*(?:(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s+)?(?:19|20)\d{2}|present|current|till date|to date|now|date))?/gi, ' ').replace(/\s{2,}/g, ' ').replace(/^[\s|,:;–—-]+|[\s|,:;–—-]+$/g, '');
const p2CleanRole = s => String(s || '').replace(/\(\s*(?:bps|grade|scale|pay scale)[-\s]*\d+\s*\)/ig, '').replace(/\s{2,}/g, ' ').trim();
function p2Segs(line) { return p2StripDates(line).split(/\s*\|\s*|\s+[–—-]\s+|\s+at\s+|,\s+(?=[A-Z])/).map(x => x.trim()).filter(x => x.length > 1); }
function p2FindOrg(lines, i, role) {
  for (const j of [i, i - 1, i + 1, i - 2, i + 2]) {
    if (j < 0 || j >= lines.length || (j !== i && /^[•▪●◦·*\-–]/.test(lines[j]))) continue;
    const seg = p2Segs(lines[j]).find(s => s !== role && !p2Title(s) && (classifyOrg(s).known || P2_ORG.test(s)) && s.length < 90);
    if (seg) return seg.replace(/,\s*[A-Z][a-z]+$/, m => classifyOrg(seg.replace(m, '')).known ? '' : m);
  }
  return '';
}
function p2FindRole(lines, i, org) {
  for (const j of [i, i + 1, i - 1, i + 2]) {
    if (j < 0 || j >= lines.length || /^[•▪●◦·*\-–]/.test(lines[j])) continue;
    const seg = p2Segs(lines[j]).find(s => s !== org && p2Title(s) && s.length < 80);
    if (seg) return seg;
  }
  return '';
}
const _extractWorkBase = extractWorkHistory;
extractWorkHistory = function (text) {
  const norm = p2NormDates(text), entries = _extractWorkBase(norm).map(e => ({ ...e, parseFlags: [] }));
  const lines = norm.split('\n').map(s => s.trim()).filter(Boolean); let ptr = 0;
  entries.forEach((e, k) => {
    let i = lines.findIndex((l, ix) => ix >= ptr && e.tenure && l.includes(e.tenure)); if (i < 0) i = lines.findIndex(l => e.tenure && l.includes(e.tenure)); if (i >= 0) ptr = i;
    let role = p2CleanRole(e.roleTitle), org = String(e.companyName || '').trim();
    // 0. date sits alone on its own line between two stacked entries: the header is the line ABOVE it
    if (i >= 1 && !p2StripDates(lines[i]) && i + 2 < lines.length && /(?:19|20)\d{2}/.test(lines[i + 2]) && !/^[•▪●◦·*\-–]/.test(lines[i - 1]) && lines[i - 1].length < 110) {
      const sg = p2Segs(lines[i - 1]), t = sg.find(p2Title), o = sg.find(x => x !== t && (classifyOrg(x).known || P2_ORG.test(x)));
      if (t && sg.length >= 2) { role = p2CleanRole(t); org = o || sg.find(x => x !== t) || ''; e.parseFlags.push('header taken from line above date'); }
    }
    // 1. company field actually holds a title -> swap, then look for the employer around the line
    if (!role && org && p2Title(org) && !classifyOrg(org).known) { role = p2CleanRole(org); org = i >= 0 ? p2FindOrg(lines, i, role) : ''; e.parseFlags.push('title/employer re-assigned'); }
    // 2. role has "Title, Employer" glued together
    if (role.includes(',')) { const [a, ...r] = role.split(','), tail = r.join(',').trim(); if (p2Title(a) && tail && !p2Title(tail)) { role = a.trim(); if (!org) org = tail; } }
    // 3. employer present but title missing (title on a neighbouring line)
    if (!role && org && i >= 0) { role = p2FindRole(lines, i, org); if (role) { role = p2CleanRole(role); e.parseFlags.push('title recovered from adjacent line'); } }
    if (role && !org && i >= 0) org = p2FindOrg(lines, i, role);
    // 4. several roles under one employer heading: inherit from the previous role if adjacent
    if (role && !org && k > 0 && entries[k - 1].companyName) { org = entries[k - 1].companyName; e.parseFlags.push('employer inherited from previous role'); }
    e.roleTitle = role; e.companyName = org.replace(/[,;|]+$/, '').trim();
    if (!e.companyName) e.parseFlags.push('employer not found'); if (!e.roleTitle) e.parseFlags.push('title not found');
  });
  return entries.filter(e => e.roleTitle || e.companyName);
};
// Education: tidy dangling connector words and recognise common local/foreign degree names.
const _eduRecBase = extractEducationRecords;
extractEducationRecords = function (text, fallback) {
  const recs = _eduRecBase(p2NormDates(text), fallback);
  recs.forEach(r => { r.field = String(r.field || '').replace(/\s+(from|at|in|of|with)\s*$/i, '').replace(/^\s*(?:in|of)\s+/i, '').trim(); if (r.type === 'degree' && /^(?:expected|pursuing)$/i.test(r.status)) r.status = 'In progress'; });
  return recs;
};
