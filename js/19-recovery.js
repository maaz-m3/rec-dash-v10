// Save one completed run per signed-in user. Never persist the upload queue.
const screeningRecovery = (() => {
  let owner, active, restoring = false, timer, queue = Promise.resolve(), generation = 0;
  const key = () => 'talentlens:last:' + owner;
  const announce = (message, retry = false) => {
    $('saveStatus').textContent = message;
    $('retrySave').hidden = !retry;
    $('forgetScreen').hidden = !active;
  };
  const clearTab = () => {
    try { sessionStorage.removeItem(key()); } catch {}
  };
  const reviewKeys = () => [workspace.panelKey(), workspace.logKey(), shortlistKey(), 'gateEdits:' + state.jobId,
    ...cands().flatMap(c => [reviewKey(c.id),eligKey(c.id)])];

  function snapshot() {
    const result = state.analysisResult;
    const candidates = result.candidates.map(c => {
      const base = shortlistBase.get(c);
      return {...c, rank:base.rank, ranking:base.ranking, roleReview:undefined};
    });
    const reviews = Object.fromEntries(reviewKeys().map(k => [k, Store.get(k)]));
    return JSON.stringify({version:1, savedAt:Date.now(), job:state.runJD, reviews,
      result:{...result,candidates}}, (name,value) =>
      ['imageBase64','pageImages','uploadedCVs','blob'].includes(name) ? undefined : value);
  }

  async function request(method, body) {
    const response = await fetch('/api/screening', {method,body,cache:'no-store',
      headers:{'X-TalentLens-Account':owner,'Content-Type':'application/json'}});
    if (!response.ok) throw Error('Screening request failed');
    return response.json();
  }

  function save() {
    if (!owner || !active || restoring || active !== state.analysisResult || active.jobId !== state.jobId) return;
    const current = ++generation;
    let text, cached = false;
    try { text = snapshot(); }
    catch { announce('Could not prepare screening. Export a copy.',true); return; }
    try { sessionStorage.setItem(key(),text); cached = true; } catch { clearTab(); }
    announce('Saving screening…');
    queue = queue.then(async () => {
      if (generation !== current) return;
      try {
        const response = await request('PUT',text);
        if (generation !== current) return;
        if (response.configured) { clearTab(); announce('Latest screening saved to Supabase'); }
        else announce(cached ? 'Saved in this tab · Supabase not configured' : 'Storage full · export a copy',!cached);
      } catch {
        if (generation === current) announce(cached ? 'Saved in this tab · cloud save failed' : 'Save failed · export a copy',true);
      }
    });
  }

  function completed() {
    if (restoring) return;
    active = state.analysisResult;
    clearTimeout(timer);
    timer = null;
    save();
  }

  function restore(data) {
    if (data.version !== 1 || !data.job?.jd || !data.result?.candidates?.length ||
        data.result.jobId !== makeJobId(data.job.title,data.job.jd) ||
        !data.result.candidates.every(c=>/^C-[A-Za-z0-9]+$/.test(c.id) && Array.isArray(c.mandatoryChecks) && c.ranking))
      throw Error('Invalid saved result');
    restoring = true;
    try {
      state.jobId = data.result.jobId;
      state.runJD = data.job;
      state.jdText = data.job.jd;
      active = state.analysisResult = data.result;
      for (const k of reviewKeys()) {
        const value = data.reviews?.[k];
        if (value == null) Store.del(k); else Store.set(k,value);
      }
      $('jobTitleInput').value = data.job.title;
      $('jdTextInput').value = data.job.jd;
      $('jdCharCount').textContent = data.job.jd.length.toLocaleString() + ' chars';
      $('activeRoleLabel').textContent = active.roleTitle;
      $('candidateCountBadge').textContent = active.candidates.length;
      $('exportReportBtn').classList.remove('hidden');
      rbRefreshIntake();
      if (typeof hiring !== 'undefined' && hiring.visible()) applyShortlist(active);
      else switchTab('reports');
    } finally { restoring = false; }
  }

  async function start(username) {
    owner = Store.owner = username;
    $('workspaceOpen').disabled = false;
    Store.changed = (k,old,value) => {
      if (restoring || !active || !reviewKeys().includes(k)) return;
      workspace.record(k,old,value);
      clearTimeout(timer);
      timer = setTimeout(() => { timer = null; save(); },250);
    };
    $('retrySave').onclick = () => active ? save() : start(owner);
    $('forgetScreen').onclick = async () => {
      if (!confirm('Delete your latest screening and its local review decisions? This will close the results.')) return;
      clearTimeout(timer);
      ++generation;
      $('forgetScreen').disabled = true;
      try {
        await queue;
        await request('DELETE');
        clearTab();
        const keys = reviewKeys();
        active = null;
        timer = null;
        keys.forEach(k => Store.del(k));
        location.reload();
      } catch {
        announce('Could not delete the saved screening. Try again.');
        $('forgetScreen').disabled = false;
      }
    };
    if (active) { save(); return; }
    let local, remote, unavailable = false;
    try { local = JSON.parse(sessionStorage.getItem(key())); } catch { clearTab(); }
    try { remote = await request('GET'); } catch { unavailable = true; }
    if (active || state.analysisResult) return;
    if (state.uploadedCVs.length || $('jdTextInput').value || $('jobTitleInput').value) {
      announce('New intake in progress · automatic restore skipped');
      return;
    }
    const cloud = remote?.snapshot;
    const data = local && (!cloud || local.savedAt > cloud.savedAt) ? local : cloud;
    if (!data) {
      announce(unavailable ? 'Could not check cloud storage' : remote?.configured ?
        'Supabase · latest screening saves automatically' : 'Tab recovery only · Supabase not configured',unavailable);
      return;
    }
    try {
      restore(data);
      if (data === cloud) clearTab();
      else if (remote?.configured) { save(); return; }
      announce('Restored ' + (data === cloud ? 'from Supabase' : 'from this tab') +
        ' · Re-upload CVs to rescreen' + (unavailable ? ' · Cloud unavailable' : ''),unavailable);
    } catch { announce('This saved screening could not be restored.'); }
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', () => {
      if (timer && active && owner) {
        try { sessionStorage.setItem(key(),snapshot()); } catch {}
      }
    });
    document.addEventListener?.('submit', event => {
      if (event.target.getAttribute('action') === '/logout') {
        clearTimeout(timer);
        timer = null;
        clearTab();
      }
    });
  }
  function reopen(data) {
    clearTimeout(timer);
    state.uploadedCVs = [];
    state.assessId = null;
    renderCVQueue();
    restore(data);
    save();
  }
  return {start,completed,clearTab,snapshot,reopen};
})();
