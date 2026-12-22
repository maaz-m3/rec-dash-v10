// Named copies are explicit, device-local snapshots. The active review syncs separately.
const workspace = (() => {
  const panelKey = () => 'panel:' + state.jobId;
  const logKey = () => 'events:' + state.jobId;
  const tabs = ['Engagements','Compare','Panel scores','Activity'];
  const criteria = ['Technical judgement','Ownership','Delivery'];
  const when = time => esc(new Date(time).toLocaleString());
  const panel = () => Store.get(panelKey()) || [];
  let selected = [], candidate;
  function record(key,old,value) {
    if (key === logKey() || JSON.stringify(old) === JSON.stringify(value)) return;
    const id = key.split(':').at(-1);
    let action;
    if (key === panelKey()) {
      const entry = value?.find(x=>!old?.some(y=>JSON.stringify(x)===JSON.stringify(y)));
      if (entry) action = entry.id + ' · Panel score by ' + entry.name + ' · ' + entry.scores.join('/');
    } else if (key === shortlistKey()) {
      action = JSON.stringify(old?.order || []) !== JSON.stringify(value?.order || [])
        ? 'Shortlist order · ' + (value?.order?.join(' → ') || 'automatic')
        : 'Seniority rules or exceptions updated';
    } else if (key.startsWith('elig:')) {
      action = id + ' · Eligibility · ' + (value?.status || 'automatic') + ' · ' + (value?.reason || '');
    } else if (key.startsWith('review:')) {
      if (old?.decision !== value?.decision) action = id + ' · Decision · ' + (old?.decision || 'open') + ' → ' + (value?.decision || 'open');
      else if (JSON.stringify(old?.overrides) !== JSON.stringify(value?.overrides)) action = id + ' · Requirement override updated';
      else if (value?.notes && /reject/i.test(value.decision)) action = id + ' · Rejection notes updated';
    } else action = 'Requirements updated';
    if (!action) return;
    const events = Store.get(logKey()) || [];
    if (events[0]?.action === action) return;
    if (!Store.set(logKey(),[{time:Date.now(),user:Store.owner,action},...events].slice(0,250)))
      alert('Browser storage full. Activity was not recorded.');
  }
  function open() {
    selected = cands().slice(0,3).map(c=>c.id);
    candidate = selected[0];
    show(0);
    $('desk').showModal();
  }
  function show(i) {
    $('deskNav').innerHTML = tabs.map((name,n)=>`<button aria-pressed="${n===i}" onclick="workspace.show(${n})">${name}</button>`).join('');
    $('deskBody').innerHTML = i && !cands().length ? 'Run or reopen a screening first.' : [history,compare,scores,activity][i]();
  }
  const archives = () => Store.get('archives') || [];
  function history() {
    return `<p>Named copies stay in this browser. Each copy contains candidate details and review notes. Only save on a private device.</p>
      ${cands().length ? `<form onsubmit="workspace.archive(event)"><label>Engagement name<input required maxlength="90" name="title" value="${esc(state.analysisResult.roleTitle)}"></label><button class="primary">Save a copy</button></form>` : ''}
      ${archives().filter(a=>/^[a-f0-9-]{36}$/.test(a.id)).map(a=>`<article><div><b>${esc(a.title)}</b><small>${when(a.time)} · ${a.count} candidates</small></div>
      <div><button onclick="workspace.manage('${a.id}',false)">Reopen</button> <button onclick="workspace.manage('${a.id}',true)">Delete</button></div></article>`).join('') || '<article>No saved copies on this browser.</article>'}`;
  }
  function archive(e) {
    e.preventDefault();
    const title = new FormData(e.target).get('title').trim();
    if (!title) return;
    const item = {title,id:crypto.randomUUID(),time:Date.now(),count:cands().length};
    if (!Store.set('copy:'+item.id,JSON.parse(screeningRecovery.snapshot())) || !Store.set('archives',[item,...archives()])) {
      Store.del('copy:'+item.id);
      return alert('Could not save this copy. Check browser space.');
    }
    show(0);
  }
  function manage(id,remove) {
    if (remove) {
      if (confirm('Delete this browser copy permanently?') && Store.set('archives',archives().filter(a=>a.id!==id))) Store.del('copy:'+id);
      return show(0);
    }
    const copy = Store.get('copy:'+id);
    if (!copy) return alert('This copy is unavailable.');
    if (!confirm('Replace the active screening and its cloud save with this copy? The upload queue will be cleared.')) return;
    screeningRecovery.reopen(copy);
    $('desk').close();
  }
  const options = id => cands().map(c=>`<option value="${esc(c.id)}" ${id===c.id?'selected':''}>${esc(c.name)} · ${esc(c.id)}</option>`).join('');
  function compare() {
    const list = selected.map(id=>cands().find(c=>c.id===id)).filter(Boolean);
    const rows = [['Shortlist rank',c=>c.rank],['Current role',c=>c.currentRoleTitle],
      ['Eligibility',c=>effectiveElig(c).status],['Alignment / 100',c=>weightedAlignment(c).score],
      ...DIMENSIONS.map((d,i)=>[d.label,c=>c.dims[i]?.score]),['Decision',c=>getReview(c.id).decision || 'Open'],
      ['Evidence to clarify',c=>c.screen?.matrix?.find(m=>m.status!=='covered')?.req]];
    return `<table><thead><tr><th>Candidate</th>${list.map((c,i)=>`<th><select style="max-width:180px" aria-label="Candidate ${i+1}" onchange="workspace.choose(${i},this.value)">${options(c.id)}</select></th>`).join('')}</tr></thead>
      <tbody>${rows.map(([name,get])=>`<tr><th>${esc(name)}</th>${list.map(c=>`<td>${esc(get(c)??'—')}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }
  function choose(i,id) {
    const j = selected.indexOf(id);
    if (j>=0) selected[j]=selected[i];
    selected[i]=id;
    show(1);
  }
  function scores() {
    const entries = panel().filter(x=>x.id===candidate);
    const summary = criteria.map((name,i)=>{
      const values = entries.map(x=>x.scores[i]);
      return `<article>${name}<b>${(values.reduce((a,b)=>a+b,0)/values.length).toFixed(1)} / 5</b>
        ${Math.max(...values)-Math.min(...values)>=2?'Discuss rating gap':''}</article>`;
    });
    return `<label>Candidate<select onchange="workspace.select(this.value)">${options(candidate)}</select></label>
      <form onsubmit="workspace.rate(event)">
      <label>Interviewer<input required maxlength="60" name="reviewer"></label>
      ${criteria.map((name,i)=>`<label>${name}<select required name="s${i}"><option value="">Rate</option>${[1,2,3,4,5].map(n=>`<option>${n}</option>`).join('')}</select></label>`).join('')}
      <small>1 · No supporting example &nbsp; 3 · Meets the role requirement &nbsp; 5 · Demonstrates exceptional depth</small>
      <label>Evidence<input required maxlength="500" name="evidence"></label><button class="primary">Record scorecard</button></form>
      <p>Recruiter-entered ratings leave screening ranks unchanged.</p>
      ${entries.length?summary.join(''):''}${entries.map(x=>`<article><div><b>${esc(x.name)}</b> · ${esc(x.scores.join(' / '))}<small>${esc(x.evidence)}</small></div></article>`).join('')}`;
  }
  function rate(e) {
    e.preventDefault();
    const f = new FormData(e.target), name = f.get('reviewer').trim(), evidence = f.get('evidence').trim();
    if (!name || !evidence) return alert('Enter the interviewer and supporting evidence.');
    const entries = panel();
    const index = entries.findIndex(x=>x.id===candidate && x.name.toLowerCase()===name.toLowerCase());
    if (index>=0 && !confirm('Replace this interviewer’s existing ratings?')) return;
    entries[index<0?entries.length:index]={id:candidate,name,evidence,scores:criteria.map((_,i)=>Number(f.get('s'+i)))};
    if (!Store.set(panelKey(),entries)) return alert('Could not save ratings.');
    show(2);
  }
  function activity() {
    return '<p>Latest 250 review changes for this engagement.</p>' + ((Store.get(logKey())||[]).map(x=>
      `<article><div>${esc(x.action)}<small>${esc(x.user)} · ${when(x.time)}</small></div></article>`).join('') || '<article>No changes recorded.</article>');
  }
  return {open,show,archive,manage,choose,select(id){candidate=id;show(2);},rate,panelKey,logKey,record};
})();
