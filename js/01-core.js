// =========================================================================
// TALENTLENS: CORE (config, state, storage, helpers, navigation)
// =========================================================================
const ANALYZE_ENDPOINT = '/api/analyze';          // Cloudflare Worker / Pages Function (key stays server-side)
const AI_ENABLED = false;                          // Gemini switched off: every screening uses the local engine. Set to true to call Gemini again.
const YEAR_NOW = new Date().getFullYear();
const MAX_BENCH = 8;

const DIMENSIONS = [
  { key: 'domain', label: 'Domain & Technical Fit', basis: 'technical skills, domain knowledge, relevant tools and systems, industry knowledge' },
  { key: 'responsibility', label: 'Role Responsibility Alignment', basis: 'previous responsibilities, similarity of past roles, relevant tasks and deliverables, alignment with JD responsibilities' },
  { key: 'leadership', label: 'Leadership & Ownership', basis: 'team management, stakeholder management, decision-making, project ownership, leadership experience' },
  { key: 'delivery', label: 'Delivery & Execution Depth', basis: 'completed projects, implementation experience, operational delivery, measurable achievements, complexity of responsibilities' },
  { key: 'qualification', label: 'Qualification Calibration', basis: 'education, professional certifications, professional memberships, qualification level required by the JD' }
];
const SERIES_COLORS = ['#F47721', '#D94F1E', '#FFB36B', '#6B6B6B', '#A6A6A6', '#F2A900', '#B85C38', '#3F3F3F'];
const SERIES_POINTS = ['circle', 'triangle', 'rect', 'rectRot', 'cross', 'star', 'crossRot', 'circle'];

const state = {
  jdText: '', jobId: '', uploadedCVs: [], analysisResult: null, activeFilter: 'ALL',
  tab: 'intake', reportTab: 'overview', assessTab: 'overview', assessId: null, cbaId: null,
  bench: { selected: [] }, fin: { selected: [] }, role: 'recruiter',
  charts: { bar: null, doughnut: null, bench: null }
};

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = id => document.getElementById(id);
const icons = () => { if (typeof lucide !== 'undefined') lucide.createIcons(); };
const nf = n => Math.round(n).toLocaleString('en-US');
const fmtPKR = n => (n == null || !Number.isFinite(n)) ? '—' : (n < 0 ? '-' : '') + 'PKR ' + nf(Math.abs(n));
const fmtSigned = (n, d = 1) => (n == null || !Number.isFinite(n)) ? '—' : (n > 0 ? '+' : '') + n.toFixed(d) + '%';
const clamp = (n, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));

function hashStr(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36).toUpperCase().padStart(6, '0'); }
const makeCandId = cv => 'C-' + hashStr(cv.fileName + '|' + cv.text.length + '|' + cv.text.slice(0, 300)).slice(0, 6);
const makeJobId = (title, jd) => 'J-' + hashStr(title + '|' + jd.slice(0, 500)).slice(0, 6);

// Storage adapter: swap this object for API calls (Worker + D1/KV/Supabase) to persist server-side.
const Store = {
  owner: '',
  key(k) { return 'talentlens:' + (this.owner ? 'user:' + this.owner + ':' : '') + k; },
  get(k, d = null) { try { const v = localStorage.getItem(this.key(k)); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { const old = this.get(k); localStorage.setItem(this.key(k), JSON.stringify(v)); this.changed?.(k,old,v); return true; } catch (e) { return false; } },
  del(k) { try { const old = this.get(k); localStorage.removeItem(this.key(k)); this.changed?.(k,old,null); } catch (e) { /* ignore */ } }
};

function showToast(message, type = 'info') {
  const c = $('toastContainer'); if (!c) return;
  const colors = { success: 'bg-emerald-900 border-emerald-700', error: 'bg-pwc-burgundy border-red-800', warning: 'bg-amber-900 border-amber-700', info: 'bg-pwc-charcoal border-gray-700' };
  const t = document.createElement('div');
  t.className = `pointer-events-auto px-4 py-3 rounded-xl shadow-lg border text-xs font-medium text-white animate-slide-up ${colors[type] || colors.info}`;
  t.textContent = message; c.appendChild(t);
  setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 300); }, 5000);
}

const cands = () => (state.analysisResult ? state.analysisResult.candidates : []);
const candById = id => cands().find(c => c.id === id) || null;

function setTabButton(btn, on) {
  btn.classList.toggle('nav-active', on); btn.setAttribute('aria-selected', on ? 'true' : 'false');
}

function switchTab(tabId) {
  if (typeof hiring !== 'undefined' && !hiring.screen()) return;
  if (tabId !== 'intake' && !state.analysisResult) { showToast('Import a JD and CVs, then run the screening first.', 'warning'); return; }
  // Apply saved decisions before the first results view of each new run.
  const first = state.analysisResult?.candidates[0];
  if (first && !shortlistBase.has(first)) {
    applyShortlist(state.analysisResult);
    if (typeof screeningRecovery !== 'undefined') screeningRecovery.completed();
  }
  state.tab = tabId; setPageTitle(tabId);
  ['intake', 'assessment', 'summary', 'shortlist', 'cba', 'reports'].forEach(id => {
    const v = $(`view-${id}`), b = $(`tab-${id}`); if (!v || !b) return;
    v.classList.toggle('hidden', id !== tabId); setTabButton(b, id === tabId);
  });
  if (tabId === 'shortlist') renderShortlist();
  if (tabId === 'assessment') renderAssessment();
  if (tabId === 'summary') renderHighLevelSummary();
  if (tabId === 'cba') renderCBATab();
  if (tabId === 'reports') renderReports();
  renderSidebarSub(); renderSidebarState();
}

window.addEventListener('DOMContentLoaded', () => {
  icons(); setupDragAndDrop(); renderCVQueue(); checkAIStatus(); loadAgeCritUI(); renderSidebarState(); setPageTitle('intake');
  $('jdTextInput').addEventListener('input', e => { state.jdText = e.target.value; $('jdCharCount').innerText = `${e.target.value.length.toLocaleString()} chars`; });
  if (typeof pdfjsLib !== 'undefined') pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
});

// ---------- Drag & drop + JD import ----------
async function handleJDUpload(event) {
  const file = event.target.files[0]; if (!file) return;
  try {
    showToast(`Extracting text from ${file.name}...`);
    const p = await parseDocumentFile(file, msg => showToast(msg));
    if (!p.text || p.text.length < 15) throw new Error('Could not read text from this file. Paste the JD text instead.');
    state.jdText = p.text; $('jdTextInput').value = p.text; $('jdCharCount').innerText = `${p.text.length.toLocaleString()} chars`;
    $('jdFileName').innerText = file.name; $('jdFileBadge').classList.remove('hidden');
    if (!$('jobTitleInput').value) $('jobTitleInput').value = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]/g, ' ');
    if (typeof rbRefreshIntake === 'function') rbRefreshIntake();
    showToast('Job Description imported.', 'success');
  } catch (err) { showToast(err.message || 'Failed to parse JD.', 'error'); }
  event.target.value = '';
}
function clearJD() { state.jdText = ''; $('jdTextInput').value = ''; $('jdFileBadge').classList.add('hidden'); $('jdCharCount').innerText = '0 chars'; if (typeof rbRefreshIntake === 'function') rbRefreshIntake(); }
function setupDragAndDrop() {
  const z = $('cvDropZone'); if (!z) return;
  ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(n => z.addEventListener(n, e => { e.preventDefault(); e.stopPropagation(); }));
  z.addEventListener('dragover', () => z.classList.add('border-pwc-orange'));
  z.addEventListener('dragleave', () => z.classList.remove('border-pwc-orange'));
  z.addEventListener('drop', e => { z.classList.remove('border-pwc-orange'); if (e.dataTransfer?.files?.length) handleCVFiles(e.dataTransfer.files); });
}


// ---------- Parsing helpers (names, work history, education) + data checks ----------
const NAME_BLOCK = /\b(bsc|b\.sc|msc|m\.sc|mba|phd|bachelor|bachelors|master|masters|degree|diploma|engineering|engineer|computer|systems|science|sciences|technology|technologist|executive|officer|manager|director|architect|consultant|analyst|developer|specialist|head|chief|president|vp|lead|resume|curriculum|vitae|cv|profile|summary|contact|experience|education|skills|objective|enterprise|professional|senior|junior|cross|industry|leadership|karachi|lahore|islamabad|dubai|pakistan|university|college|institute|limited|ltd|inc|corp|company|address|email|phone|mobile|linkedin|page|cto|cio|ceo|cfo)\b/i;
const MONTH_PAT = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?,?\\s+';
const DATE_RANGE_RE = new RegExp('((?:' + MONTH_PAT + ')?(?:19|20)\\d{2})\\s*(?:[-–—]|\\bto\\b|\\buntil\\b)\\s*((?:' + MONTH_PAT + ')?(?:19|20)\\d{2}|present|current|now|till date|to date|ongoing)', 'i');
const TITLE_RE = /(engineer|architect|manager|director|lead\b|consultant|analyst|developer|specialist|officer|\bhead\b|\bvp\b|president|designer|scientist|accountant|recruiter|administrator|executive|associate|advisor|supervisor|coordinator|technician|programmer|\bcto\b|\bcio\b|\bceo\b|\bcfo\b|chief|partner|principal|intern\b|trainee|owner|founder|technologist)/i;
const ORG_RE = /\b(ltd|limited|inc|llc|llp|corp|corporation|company|co\.|pvt|private|bank|group|university|systems|technologies|solutions|industries|holdings|services|authority|ministry|telecom|foods|consulting|partners|associates|enterprises|international|global|labs)\b/i;
const LOC_TAIL = /,?\s*\(?(karachi|lahore|islamabad|rawalpindi|dubai|abu dhabi|riyadh|jeddah|doha|pakistan|uae|saudi arabia|usa|uk|london|new york|singapore|remote)\b.*$/i;
const END_HEAD_RE = /^(education|academic|qualifications?|professional qualifications?|skills|technical skills|core competenc|certifications?|training|projects|references|awards|languages|interests|publications|achievements|courses|memberships?|personal (details|information)|declaration|hobbies)/i;
const EXP_HEAD_RE = /^((professional|work|employment|career|relevant) )?(experience|history)( summary)?$|^employment( history| record| background)?$|^career (history|summary|record)$|^work history$|^(professional|work|career) background$|^previous (employment|experience|positions?|employers?)$/i;
const NARR_RE = /^(led|lead|managed|built|designed|developed|delivered|architected|implemented|drove|launched|owned|created|directed|oversaw|reduced|increased|improved|deployed|migrated|engineered|established|negotiated|coordinated|analy[sz]ed|presented|mentored|spearheaded|executed|optimi[sz]ed|automated|maintained|supported|assisted|advised|responsible|worked|handled|used|provided|ensured|prepared|conducted|performed|served|collaborated|achieved|generated)\b/i;
const headNorm = l => l.replace(/[:\s]+$/, '');

function splitUnits(t) {
  const lineMode = (t.match(/\n/g) || []).length >= 5;   // real CVs keep their line breaks; do NOT split on "." (B.Sc. / M.Sc.)
  const parts = lineMode ? t.split(/\n|[•▪●◦]/) : t.split(/\n|[•▪●◦]|(?<=[.!?])\s+(?=[A-Z])/);
  return parts.map(s => s.replace(/^[\s\-–*·]+/, '').trim()).filter(s => s.length > 5);
}
const cleanLine = l => l.replace(/^[\s•▪●◦·*\-–]+/, '').trim();

function extractName(cv, segs) {
  const fileGuess = cv.fileName.replace(/\.[^/.]+$/, '').replace(/[_\-.]+/g, ' ').replace(/\b(cv|resume|curriculum|vitae|final|updated|new|copy|\d+)\b/gi, '').replace(/\s+/g, ' ').trim();
  const fileTokens = fileGuess.toLowerCase().split(' ').filter(t => t.length > 2);
  const looksName = s => {
    if (s.length < 5 || s.length > 40 || /[\d@:\/]/.test(s) || NAME_BLOCK.test(s)) return false;
    const w = s.split(/\s+/);
    return w.length >= 2 && w.length <= 4 && w.every(x => /^[A-Z][A-Za-z'’.-]*$/.test(x));
  };
  const cands = segs.slice(0, 25).filter(looksName);
  const fileOk = fileTokens.length >= 2 && fileTokens.length <= 4 && fileTokens.every(t => /^[a-z'’-]+$/.test(t)) && !NAME_BLOCK.test(fileGuess);
  const match = cands.find(s => fileTokens.some(t => s.toLowerCase().includes(t)));
  let pick = match || (fileOk ? fileGuess : cands[0]);
  if (!pick) return fileGuess || cv.fileName;
  return pick === pick.toUpperCase() || pick === pick.toLowerCase() ? titleCase(pick.toLowerCase()) : pick;
}

function splitHeader(l) {
  return l.split(/\s+[|@–—]\s+|\s+-\s+|\s+at\s+|\s*\|\s*/).flatMap(p => {
    const c = p.split(/,\s+/);
    return (c.length === 2 && ((TITLE_RE.test(c[0]) && !TITLE_RE.test(c[1]) && ORG_RE.test(c[1])) || (ORG_RE.test(c[0]) && !TITLE_RE.test(c[0]) && TITLE_RE.test(c[1])))) ? c : [p];
  }).map(x => x.trim()).filter(x => x.length > 1);
}
function classifyHeader(lines) {
  const parts = lines.flatMap(splitHeader);
  const role = parts.find(p => TITLE_RE.test(p) && p.length <= 90) || '';
  let company = parts.find(p => p !== role && ORG_RE.test(p) && !TITLE_RE.test(p)) || parts.find(p => p !== role && !TITLE_RE.test(p) && p.length <= 70) || '';
  company = company.replace(LOC_TAIL, '').trim();
  return { role, company };
}

function extractWorkHistory(text) {
  const raw = text.split('\n').map(s => s.trim()).filter(Boolean);
  const isBullet = l => /^[•▪●◦·*\-–]\s*\S/.test(l);
  let lines = raw;
  const s = raw.findIndex(l => l.length < 45 && EXP_HEAD_RE.test(headNorm(l)));
  if (s >= 0) {
    const e = raw.findIndex((l, i) => i > s && l.length < 45 && END_HEAD_RE.test(headNorm(l)));
    lines = raw.slice(s + 1, e < 0 ? raw.length : e);
  } else {
    const es = raw.findIndex(l => l.length < 45 && /^(education|academic)/i.test(headNorm(l)));
    if (es >= 0) {
      const ee = raw.findIndex((l, i) => i > es && l.length < 45 && END_HEAD_RE.test(headNorm(l)) && !/^(education|academic)/i.test(l));
      lines = raw.filter((l, i) => i < es || (ee >= 0 && i >= ee));
    }
  }
  const okHead = l => l && !isBullet(l) && !DATE_RANGE_RE.test(l) && !NARR_RE.test(l) && !/[.;]$/.test(l) && l.length <= 90 && l.split(/\s+/).length <= 14;
  const dateIdx = lines.map((l, i) => DATE_RANGE_RE.test(l) ? i : -1).filter(i => i >= 0);
  const out = [];
  dateIdx.forEach((i, k) => {
    const line = lines[i];
    if (isBullet(line) && line.length > 90) return;                     // narrative bullet that merely mentions dates
    const m = line.match(DATE_RANGE_RE);
    const tenure = m[0].replace(/\s+/g, ' ').trim();
    const rest = line.replace(m[0], ' ').replace(/[()\[\]]/g, ' ').replace(/^[\s|,:;–—-]+|[\s|,:;–—-]+$/g, '').replace(/\s{2,}/g, ' ');
    const lower = k > 0 ? dateIdx[k - 1] : -1, upper = k < dateIdx.length - 1 ? dateIdx[k + 1] : lines.length;
    const above = [], below = [];
    for (let j = i - 1; j > lower && above.length < 2 && okHead(lines[j]); j--) above.unshift(lines[j]);
    for (let j = i + 1; j < upper && below.length < 2 && okHead(lines[j]); j++) below.push(lines[j]);
    let hdr;
    if (!rest) hdr = below.length ? below : above;
    else {
      hdr = [rest];
      let c = classifyHeader(hdr);
      if (!c.role || !c.company) hdr = [rest, ...(below.length ? below.slice(0, 1) : above.slice(-1))];
    }
    const { role, company } = classifyHeader(hdr);
    if (!role && !company) return;
    let keySummary = '';
    for (let j = i + 1; j < upper && j < i + 6; j++) { if (isBullet(lines[j]) || (lines[j].length > 40 && !hdr.includes(lines[j]))) { keySummary = cleanLine(lines[j]).slice(0, 160); break; } }
    if (!out.some(o => o.tenure === tenure && o.roleTitle === role)) out.push({ roleTitle: role, companyName: company, tenure, keySummary });
  });
  // Recover employment entries expressed as durations rather than date ranges.
  // Keep these undated: downstream calculations must not invent calendar intervals.
  const durationRe = /(?:more than|over|approximately|about|around)?\s*(\d{1,2}(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)(?:\s*(?:and|,)\s*(\d{1,2})\s*months?)?/i;
  lines.forEach((line, i) => {
    const dm = line.match(durationRe);
    if (!dm || /total|overall|professional summary|career summary|experience summary/i.test(line)) return;
    const durationText = dm[0].trim();
    const candidates = [lines[i - 1], lines[i], lines[i + 1], lines[i - 2], lines[i + 2]].filter(Boolean);
    const context = candidates.filter(x => x !== line && x.length <= 120 && !DATE_RANGE_RE.test(x) && !NARR_RE.test(x));
    const roleLine = candidates.find(x => TITLE_RE.test(x) && x.length <= 120 && !NARR_RE.test(x));
    const combined = [line, ...context].join(' | ');
    let parsed = classifyHeader(candidates);
    let role = parsed.role || (roleLine ? cleanLine(roleLine) : '');
    let company = parsed.company || '';
    if (!role && !company) return;
    const key = `${role.toLowerCase()}|${company.toLowerCase()}`;
    if (out.some(o => `${String(o.roleTitle || '').toLowerCase()}|${String(o.companyName || '').toLowerCase()}` === key)) return;
    out.push({ roleTitle: role, companyName: company, tenure: durationText, durationText, keySummary: cleanLine(line).slice(0, 180), dateStatus: 'undated-duration-claim' });
  });
  return out;
}
function extractEducation(text) {
  const raw = text.split('\n').map(s => s.trim()).filter(Boolean);
  const lines = raw.length < 5 ? splitUnits(text) : raw;
  const sect = (headRe) => {
    const st = lines.findIndex(l => l.length < 45 && headRe.test(headNorm(l)));
    if (st < 0) return [];
    const en = lines.findIndex((l, i) => i > st && l.length < 45 && END_HEAD_RE.test(headNorm(l)));
    return lines.slice(st + 1, en < 0 ? lines.length : en).map(cleanLine).filter(l => l.length > 4 && l.length < 160);
  };
  const edu = sect(/^(education|academic( background)?|qualifications?)$/i);
  const cert = sect(/^(certifications?|professional certifications?|training|courses)$/i);
  if (edu.length || cert.length) return [...edu.slice(0, 5), ...cert.slice(0, 4)];
  const re = /\b(bachelor|b\.?\s?sc|b\.?\s?eng|b\.?\s?tech|master|m\.?\s?sc|mba|m\.?\s?phil|ph\.?\s?d|diploma|post ?graduate|\(hons\)|degree|certified|certification|pmp|cissp|cisa|itil|prince2|ccna|ccie)\b/i;
  return lines.map(cleanLine).filter(l => re.test(l) && l.length < 160).slice(0, 6);
}

function tenureSpan(wh) {
  const ys = [];
  wh.forEach(w => {
    const m = String(w.tenure || '').match(/(?:19|20)\d{2}/g);
    if (m) { ys.push(+m[0]); ys.push(m[1] ? +m[1] : (/(present|current|now|date|ongoing)/i.test(w.tenure) ? YEAR_NOW : +m[0])); }
  });
  return ys.length ? Math.max(...ys) - Math.min(...ys) : 0;
}

// Cross-checks every parsed/AI field against the CV text. Never silently trusts model output.
function validateCandidate(c, cv) {
  const warns = [];
  const text = (cv && cv.text) ? cv.text : '';
  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const nt = ' ' + norm(text) + ' ';
  const has = s => { const w = norm(s).split(' ').filter(x => x.length > 2); return w.length > 0 && w.filter(x => nt.includes(x)).length / w.length >= 0.6; };
  const real = s => s && !/not stated/i.test(s);

  // 1) Candidate name must be a person name, not a degree / job title / heading
  if (!c.name || NAME_BLOCK.test(c.name) || /[\d@_]|\.(pdf|docx?|txt)$/i.test(c.name)) {
    const fixed = cv ? extractName(cv, text.split(/\n|\|/).map(x => x.trim()).filter(Boolean)) : '';
    warns.push(`Name "${c.name}" looked like a title/degree; replaced with "${fixed}".`);
    if (fixed) c.name = fixed;
  } else if (cv && text.length > 50 && !has(c.name) && !norm(cv.fileName).includes(norm(c.name).split(' ')[0])) {
    warns.push('Name not found in CV text or file name.');
  }

  // 2) Work history: drop junk, verify company / role / dates against the CV
  c.workHistory = c.workHistory.filter(w => w && (w.roleTitle || w.companyName) && !/^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?$/i.test(String(w.roleTitle || '').trim()));
  if (text.length > 50) {
    let bad = 0;
    c.workHistory.forEach(w => {
      const yrs = String(w.tenure || '').match(/(?:19|20)\d{2}/g) || [];
      w.verified = (!real(w.companyName) || has(w.companyName)) && (!real(w.roleTitle) || has(w.roleTitle)) && yrs.every(y => nt.includes(y));
      if (!w.verified) bad++;
    });
    if (bad) warns.push(`${bad} of ${c.workHistory.length} work-history entries could not be matched to the CV text; verify manually.`);
  }
  const noCo = c.workHistory.filter(w => !real(w.companyName)).length;
  if (noCo) warns.push(`${noCo} work-history entr${noCo === 1 ? 'y has' : 'ies have'} no company name detected.`);
  if (!c.workHistory.length && text.length > 200) warns.push('No work history could be detected.');

  // 3) Stated years of experience vs. span of dated roles
  const span = tenureSpan(c.workHistory);
  if (span && c.yearsExperience && Math.abs(span - c.yearsExperience) > 6) warns.push(`Stated ${c.yearsExperience} yrs experience differs from ${span} yrs implied by dated roles.`);
  c.checks = warns;
  return warns;
}


// ---------- CV reading pipeline: layout-aware PDF text, OCR for scans/images, structured DOCX ----------
function normalizeCVText(t) {
  return String(t || '')
    .replace(/\u00a0/g, ' ').replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/ﬁ/g, 'fi').replace(/ﬂ/g, 'fl').replace(/ﬀ/g, 'ff').replace(/ﬃ/g, 'ffi').replace(/ﬄ/g, 'ffl')
    .replace(/[\u2023\u25E6\u2043\u2219\uF0B7\uF0A7\uF076\u25AA\u25CF\u25A0\u2756\u25BA\u27A2]/g, '•')   // bullets, incl. symbol-font private-use bullets
    .replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n')
    .split('\n').filter(l => !/^\s*(page\s+\d+(\s+of\s+\d+)?|\d+\s*\/\s*\d+)\s*$/i.test(l)).join('\n').trim();
}

// Finds a vertical gutter (two-column / sidebar layouts) so columns are read one after the other, not interleaved.
function detectColumns(items, pageW) {
  if (items.length < 40) return [items];
  const bins = new Array(100).fill(0);
  items.forEach(it => {
    if (it.w > pageW * 0.5) return;                       // full-width lines (name banner, rules) don't count as column content
    const a = Math.max(0, Math.floor(it.x / pageW * 100)), b = Math.min(99, Math.floor((it.x + it.w) / pageW * 100));
    for (let k = a; k <= b; k++) bins[k]++;
  });
  const limit = items.length * 0.02;
  let best = null, run = null;
  for (let k = 18; k <= 62; k++) {
    if (bins[k] <= limit) { run = run ? { s: run.s, e: k } : { s: k, e: k }; if (!best || run.e - run.s > best.e - best.s) best = { ...run }; }
    else run = null;
  }
  if (!best || best.e - best.s < 1) return [items];
  const splitX = ((best.s + best.e + 1) / 2) / 100 * pageW;
  const left = items.filter(it => it.x + it.w / 2 < splitX), right = items.filter(it => it.x + it.w / 2 >= splitX);
  if (left.length < items.length * 0.15 || right.length < items.length * 0.15) return [items];
  const span = a => Math.max(...a.map(i => i.x + i.w)) - Math.min(...a.map(i => i.x));
  return span(left) >= span(right) ? [left, right] : [right, left];   // main content first, sidebar after
}

// Pure function: text items {str,x,y,w,h} -> readable lines. (Unit-testable without pdf.js)
function itemsToText(items, pageW) {
  if (!items.length) return '';
  const hs = items.map(i => i.h).filter(h => h > 0).sort((a, b) => a - b);
  const medH = hs.length ? hs[Math.floor(hs.length / 2)] : 10;
  const renderCol = list => {
    const sorted = [...list].sort((a, b) => b.y - a.y || a.x - b.x);
    const lines = []; let cur = null;
    for (const it of sorted) {
      const tol = Math.max(2.5, Math.min(it.h || medH, medH) * 0.45);
      if (cur && Math.abs(it.y - cur.y) <= tol) cur.items.push(it);
      else { cur = { y: it.y, items: [it] }; lines.push(cur); }
    }
    const out = lines.map(ln => {
      const its = ln.items.sort((a, b) => a.x - b.x);
      let txt = '', prevEnd = null;
      for (const it of its) {
        if (prevEnd !== null) {
          const gap = it.x - prevEnd, h = it.h || medH;
          if (gap > h * 2.5) txt += ' | ';                                       // column gap, e.g. right-aligned dates
          else if (gap > h * 0.12 && !/\s$/.test(txt) && !/^\s/.test(it.str)) txt += ' ';
        }
        txt += it.str; prevEnd = it.x + it.w;
      }
      const big = its.every(i => (i.h || 0) >= medH * 1.2);
      return { y: ln.y, text: txt.replace(/\s+/g, ' ').replace(/\s*\|\s*$/, '').trim(), heading: big };
    }).filter(l => l.text);
    // join wrapped continuation lines (a lowercase start right under a long line) back into one bullet/sentence
    const merged = [];
    for (const l of out) {
      const prev = merged[merged.length - 1];
      if (prev && !l.heading && (/^[a-z(,;]/.test(l.text) || (/^\d/.test(l.text) && /(\b(of|and|to|for|with|the|in|on|by|a|an|or|from|across)|,)$/i.test(prev.text))) && prev.text.length > 15 && (prev.y - l.y) < medH * 2.1 && !DATE_RANGE_RE.test(l.text)) { prev.text += ' ' + l.text; prev.y = l.y; }
      else merged.push({ ...l });
    }
    return merged.map(l => (l.heading ? '\n' : '') + l.text).join('\n');
  };
  return detectColumns(items, pageW).map(renderCol).join('\n');
}

function loadScriptOnce(src) {
  return new Promise((res, rej) => {
    if (document.querySelector(`script[src="${src}"]`)) return res();
    const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load OCR engine')); document.head.appendChild(s);
  });
}
let ocrScript;
async function loadOCR() {
  if (typeof Tesseract !== 'undefined') return;
  const src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  ocrScript ??= loadScriptOnce(src).catch(error => {
    document.querySelector(`script[src="${src}"]`)?.remove();
    ocrScript = null;
    throw error;
  });
  await ocrScript;
}

// One lazy OCR worker per import. Serialize recognition so progress belongs
// to the right page and simultaneous scans do not exhaust mobile memory.
function createBatchOCR() {
  let worker, report, tail = Promise.resolve();
  return {
    read(canvas, update) {
      const task = tail.then(async () => {
        report = update;
        await loadOCR();
        worker ??= await Tesseract.createWorker('eng', 1, {
          logger: event => {
            if (event.status === 'recognizing text') report?.(event.progress);
          }
        });
        const { data } = await worker.recognize(canvas);
        return data.text || '';
      });
      tail = task.catch(() => {});
      return task;
    },
    async close() {
      await tail;
      if (worker) await worker.terminate();
    }
  };
}

async function ocrCanvas(canvas, batch, update) {
  if (batch) return batch.read(canvas, update);
  await loadOCR();
  const { data } = await Tesseract.recognize(canvas, 'eng');
  return data.text || '';
}
async function ocrPdfPage(page, batch, update) {
  try {
    const vp = page.getViewport({ scale: 2.2 });
    const canvas = document.createElement('canvas'); canvas.width = vp.width; canvas.height = vp.height;
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
    return await ocrCanvas(canvas, batch, update);
  } catch (e) { console.warn('OCR failed:', e); return ''; }
}

async function extractPdf(buffer, onStatus, batch, worker) {
  if (typeof pdfjsLib === 'undefined') throw new Error('PDF parser is still loading. Try again in a moment.');
  const pdf = await pdfjsLib.getDocument({ data: buffer, useSystemFonts: true, worker }).promise;
  const pages = [], pageReport = []; let ocrPages = 0, failedPages = [];
  const pageCount = pdf.numPages;
  try {
    for (let i = 1; i <= pageCount; i++) {
      const report = (label, fraction) => onStatus?.(
        `Page ${i} of ${pageCount} · ${label}`, 0.1 + 0.85 * (i - 1 + fraction) / pageCount);
      report('Reading text', 0);
      let pageText = '', method = 'pdf-text', ocrAttempted = false, error = '';
      try {
        const page = await pdf.getPage(i), vp = page.getViewport({ scale: 1 });
        const tc = await page.getTextContent({ includeMarkedContent: true });
        const items = tc.items.filter(it => it.str && it.str.trim()).map(it => ({
          str: it.str, x: it.transform[4], y: it.transform[5], w: it.width || 0,
          h: Math.abs(it.transform[3]) || it.height || 10,
          fontName: it.fontName || '', hasEOL: !!it.hasEOL
        }));
        pageText = itemsToText(items, vp.width);
        const compact = pageText.replace(/\s/g, '');
        const words = pageText.trim().split(/\s+/).filter(Boolean).length;
        const weak = compact.length < 100 || words < 15 || (items.length > 20 && compact.length / items.length < 2.2);
        if (weak) {
          ocrAttempted = true;
          report('Reading scan (OCR)', 0.15);
          const ocrText = await ocrPdfPage(page, batch, progress =>
            report('Reading scan (OCR)', 0.15 + 0.85 * progress));
          if (ocrText.trim().length > pageText.trim().length) { pageText = ocrText; method = 'ocr'; ocrPages++; }
          else if (ocrText.trim()) { pageText += '\n\n[OCR supplementary text]\n' + ocrText; method = 'pdf-text+ocr'; ocrPages++; }
        }
      } catch (e) {
        error = String(e && e.message || e); failedPages.push(i);
      }
      report(error ? 'Page unreadable' : 'Processed', 1);
      pages.push(pageText);
      const chars = pageText.trim().length;
      pageReport.push({
        page: i, method, characters: chars,
        quality: error ? 'failed' : chars >= 500 ? 'good' : chars >= 120 ? 'fair' : 'poor',
        ocrAttempted, error
      });
    }
  } finally { await pdf.destroy(); }
  return {
    text: normalizeCVText(pages.map((t, i) => `\n[PAGE ${i + 1}]\n${t}`).join('\n\n')),
    ocrPages, pageReport, pageCount, failedPages
  };
}

async function renderPdfFirstPageAsBase64(buf) {
  try {
    const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
    const page = await pdf.getPage(1);
    const vp = page.getViewport({ scale: 1.5 });
    const canvas = document.createElement('canvas'); canvas.width = vp.width; canvas.height = vp.height;
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
    return canvas.toDataURL('image/jpeg', 0.82).split(',')[1];
  } catch (e) { return null; }
}

async function extractDocx(buffer, onStatus) {
  if (typeof mammoth === 'undefined') throw new Error('Word parser unavailable. Check your connection.');
  onStatus?.('Reading Word document', 0.1);
  const raw = (await mammoth.extractRawText({ arrayBuffer: buffer })).value || '';
  try {   // structured pass keeps tables (very common in CV templates), lists and line breaks
    onStatus?.('Reading tables and sections', 0.55);
    const html = (await mammoth.convertToHtml({ arrayBuffer: buffer })).value;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const lines = [];
    const plain = h => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent.trim(); };
    const walk = node => {
      for (const el of node.children) {
        const tag = el.tagName.toLowerCase();
        if (tag === 'table') el.querySelectorAll('tr').forEach(tr => { const cells = [...tr.children].map(td => td.textContent.trim()).filter(Boolean); if (cells.length) lines.push(cells.join(' | ')); });
        else if (tag === 'ul' || tag === 'ol') el.querySelectorAll('li').forEach(li => lines.push('• ' + li.textContent.trim()));
        else if (/^h[1-6]$/.test(tag)) lines.push(el.textContent.trim());
        else if (tag === 'p') el.innerHTML.split(/<br\s*\/?>/i).forEach(part => { const t = plain(part); if (t) lines.push(t); });
        else walk(el);
      }
    };
    walk(doc.body);
    const structured = lines.join('\n');
    if (structured.length >= raw.length * 0.6) return normalizeCVText(structured);
  } catch (e) { console.warn('Structured DOCX read failed, using raw text:', e); }
  return normalizeCVText(raw);
}

function fileToDataUrl(file) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('Could not read image')); r.readAsDataURL(file); });
}
async function extractImage(file, onStatus, batch) {
  if (onStatus) onStatus('Running OCR on image (can take up to a minute)...');
  const dataUrl = await fileToDataUrl(file);
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Invalid image')); i.src = dataUrl; });
  const canvas = document.createElement('canvas'); canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
  canvas.getContext('2d').drawImage(img, 0, 0);
  onStatus?.('Reading image (OCR)', 0.1);
  const text = await ocrCanvas(canvas, batch, fraction => onStatus?.('Reading image (OCR)', 0.1 + 0.85 * fraction));
  const [meta, b64] = dataUrl.split(',');
  return { text: normalizeCVText(text), imageBase64: b64, imageMime: (meta.match(/data:(.*?);/) || [])[1] || 'image/jpeg' };
}

async function parseDocumentFile(file, onStatus, batch, worker) {
  const ext = file.name.split('.').pop().toLowerCase();
  if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
    const r = await extractImage(file, onStatus, batch);
    return { ...r, ocr: true, pageReport: [{ page: 1, method: 'ocr', characters: (r.text || '').length, quality: (r.text || '').length >= 120 ? 'fair' : 'poor', ocrAttempted: true, error: '' }], pageCount: 1 };
  }
  const buffer = await file.arrayBuffer();
  onStatus?.('Extracting text', 0.1);
  if (ext === 'pdf') {
    const result = await extractPdf(buffer, onStatus, batch, worker);
    return { ...result, imageBase64: null, imageMime: 'image/jpeg', ocr: result.ocrPages > 0 };
  }
  if (ext === 'docx') {
    const text = await extractDocx(buffer, onStatus);
    return { text, imageBase64: null, ocr: false, pageReport: [{ page: 1, method: 'docx-structured-text', characters: text.length, quality: text.length >= 500 ? 'good' : text.length >= 120 ? 'fair' : 'poor', ocrAttempted: false, error: '' }], pageCount: null };
  }
  if (ext === 'txt' || ext === 'md') {
    const text = normalizeCVText(new TextDecoder().decode(buffer));
    return { text, imageBase64: null, ocr: false, pageReport: [{ page: 1, method: 'plain-text', characters: text.length, quality: text.length >= 500 ? 'good' : text.length >= 120 ? 'fair' : 'poor', ocrAttempted: false, error: '' }], pageCount: 1 };
  }
  throw new Error(`Unsupported format .${ext}. Use PDF, DOCX, TXT or an image.`);
}

// Instant parse preview shown in the upload queue so bad reads are caught BEFORE analysis
function quickParse(text, fileName) {
  const segs = text.split(/\n|\|/).map(s => s.trim()).filter(Boolean);
  const name = extractName({ fileName }, segs);
  const wh = extractWorkHistory(text), edu = extractEducation(text);
  const complete = wh.filter(w => w.companyName && w.roleTitle).length;
  let q = 0;
  if (text.length > 400) q++;
  if (wh.length) q++;
  if (wh.length && complete === wh.length) q++;
  if (edu.length) q++;
  if (name.split(' ').length >= 2 && !NAME_BLOCK.test(name)) q++;
  return { name, roles: wh.length, complete, edu: edu.length, quality: q >= 5 ? 'Good' : q >= 3 ? 'Fair' : 'Poor' };
}


let importingCVs = false;
async function handleCVFiles(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  if (importingCVs) return showToast('Wait for this import to finish before adding more files.', 'warning');
  importingCVs = true;
  const controls = ['cvFileInput', 'sampleInputsBtn', 'clearCVsBtn', 'analyzeBtn'].map($).filter(Boolean);
  const disabled = controls.map(button => button.disabled);
  controls.forEach(button => { button.disabled = true; });
  $('cvDropZone').setAttribute('aria-disabled', 'true');
  const panel = $('cvImport'), issues = $('cvImportIssues'), bar = $('cvImportBar');
  panel.hidden = issues.open = false;
  issues.hidden = true;
  issues.querySelector('ul').replaceChildren();
  const batch = createBatchOCR(), results = new Array(files.length), active = new Map();
  let next = 0, done = 0, added = 0, duplicates = 0, failed = 0;

  // Equal weight per file. Page and extraction stages estimate work within
  // each file. Reserve 100% for the point when the queue is actually ready.
  function paint() {
    const partial = [...active.values()].reduce((sum, job) => sum + job.fraction, 0);
    const percent = Math.min(99, Math.floor(100 * (done + partial) / files.length));
    bar.value = percent;
    $('cvImportPercent').textContent = percent + '%';
    $('cvImportTitle').textContent = `Importing CVs · ${done} of ${files.length} processed`;
    $('cvImportStatus').textContent = [...active.values()].map(job => job.description).join('\n');
  }

  async function consume() {
    let worker;
    try {
      while (next < files.length) {
        const index = next++, file = files[index];
        const update = (label, fraction = 0) => {
          const previous = active.get(index)?.fraction || 0;
          active.set(index, { description: file.name + ' · ' + label, fraction: Math.max(previous, fraction) });
          paint();
        };
        try {
          update('Opening file');
          // Reuse PDF.js initialization within this lane, one document at a time.
          if (/\.pdf$/i.test(file.name) && window.pdfjsLib?.PDFWorker) {
            worker ??= new pdfjsLib.PDFWorker();
          }
          const p = await parseDocumentFile(file, update, batch, worker);
          if (!(p.text?.length > 10 || p.imageBase64)) throw new Error('Empty or unreadable file');
          update('Preparing preview', 0.97);
          const text = p.text || '[Scanned resume: read the attached page image]';
          const fileName = file.name;
          results[index] = { id: makeCandId({fileName, text}), fileName, text,
            imageBase64: p.imageBase64 || null, imageMime: p.imageMime || 'image/jpeg', ocr: !!p.ocr,
            pageReport: p.pageReport || [], pageCount: p.pageCount || null,
            sizeLabel: (file.size / 1024).toFixed(1) + ' KB',
            preview: p.text ? quickParse(p.text, fileName) : null };
        } catch (error) {
          results[index] = { error: error.message || 'Unable to read file' };
        } finally {
          active.delete(index);
          done++;
          paint();
        }
        if (next < files.length) await new Promise(resolve => setTimeout(resolve, 0));
      }
    } finally { worker?.destroy(); }
  }

  try {
    paint();
    const limit = navigator.deviceMemory <= 2 || navigator.hardwareConcurrency <= 2 ? 1 : 2;
    await Promise.all(Array.from({length: Math.min(limit, files.length)}, consume));
    // Preserve upload order even when later documents finish first.
    const ids = new Set(state.uploadedCVs.map(cv => cv.id));
    const imported = [];
    results.forEach((cv, i) => {
      if (cv.error || ids.has(cv.id)) {
        if (cv.error) failed++; else duplicates++;
        const row = document.createElement('li');
        row.textContent = files[i].name + ' — ' + (cv.error || 'Duplicate');
        issues.querySelector('ul').appendChild(row);
      } else {
        ids.add(cv.id);
        state.uploadedCVs.push(cv);
        imported.push([cv,files[i]]);
        added++;
      }
    });
    if (added) renderCVQueue();
    if (added && typeof hiring !== 'undefined') await hiring.imported(imported);
    issues.hidden = !(duplicates || failed);
    $('cvImportTitle').textContent = `Import complete · ${files.length} processed`;
    $('cvImportStatus').textContent = [added + ' added', duplicates && duplicates + ' duplicate(s)', failed && failed + ' unreadable or unsupported'].filter(Boolean).join(' · ');
    bar.value = 100;
    $('cvImportPercent').textContent = '100%';
  } finally {
    importingCVs = false;
    $('cvFileInput').value = '';
    $('cvDropZone').removeAttribute('aria-disabled');
    controls.forEach((button, i) => { button.disabled = disabled[i]; });
    batch.close().catch(error => console.warn('OCR cleanup failed', error));
  }
}

function removeCV(id) { state.uploadedCVs = state.uploadedCVs.filter(c => c.id !== id); renderCVQueue(); }
function clearAllCVs() { $('cvImport').hidden = true; state.uploadedCVs = []; renderCVQueue(); }

function renderCVQueue() {
  if (typeof hiring !== 'undefined') hiring.removed();
  const list = $('cvQueueList'), n = state.uploadedCVs.length;
  $('queuedCountText').innerText = `${n} file${n === 1 ? '' : 's'} ready`;
  $('clearCVsBtn').classList.toggle('hidden', n === 0);
  if (!n) {
    list.innerHTML = `<div class="text-center py-8 px-4 rounded-xl bg-gray-50 border border-gray-100"><p class="text-xs text-pwc-grey">No CVs imported yet. Upload files above or click <strong class="text-pwc-charcoal">"Load Sample Engagement"</strong> to test.</p></div>`;
    return;
  }
  const qc = { Good: 'text-emerald-700', Fair: 'text-amber-700', Poor: 'text-rose-700' };
  list.innerHTML = state.uploadedCVs.map(cv => {
    const isDoc = /\.docx?$/i.test(cv.fileName), isImg = /\.(png|jpe?g|webp)$/i.test(cv.fileName);
    const badge = isDoc ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-red-50 text-pwc-burgundy border-red-200';
    const label = isDoc ? 'DOCX' : isImg ? 'IMG-OCR' : (cv.ocr ? 'PDF-OCR' : 'PDF');
    const pv = cv.preview;
    const detail = pv
      ? `Detected: <strong>${esc(pv.name)}</strong> • ${pv.roles} role${pv.roles === 1 ? '' : 's'} (${pv.complete} with title + company) • ${pv.edu} education • Parse: <strong class="${qc[pv.quality]}">${pv.quality}</strong>`
      : 'No text layer: AI will read the page image';
    return `<div class="flex items-center justify-between p-3 rounded-xl bg-white border border-gray-200 hover:border-pwc-orange/50 transition">
      <div class="flex items-center gap-3 min-w-0"><span class="px-2 py-1 rounded text-[10px] font-bold border ${badge} shrink-0">${label}</span>
        <div class="min-w-0"><p class="text-xs font-semibold truncate">${esc(cv.fileName)}</p><p class="text-[11px] text-pwc-grey">${esc(cv.sizeLabel)} • ${detail}</p></div></div>
      <button onclick="removeCV('${cv.id}')" class="p-1.5 text-gray-400 hover:text-pwc-burgundy rounded-lg" title="Remove"><i data-lucide="trash-2" class="w-4 h-4"></i></button></div>`;
  }).join('');
  icons();
}
