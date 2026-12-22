// The interviewer controls rotation so prompts stay put during a conversation.
const interviewRounds = new Map();
function rotateInterview() {
  const key = state.jobId + ':' + state.assessId;
  interviewRounds.set(key, (interviewRounds.get(key) || 0) + 1);
  renderAssessment();
  $('interviewHeading')?.focus({preventScroll:true});
}

function interviewQuestions(c, result, round) {
  const pick = items => items[round % items.length];
  const compact = text => String(text || '').replace(/\s+/g,' ').trim().slice(0,160);
  const roles = getExtra(c).employment.entries.filter(e => e.roleTitle || e.companyName);
  const role = roles.length ? pick(roles) : {};
  const where = compact([role.roleTitle,role.companyName].filter(Boolean).join(' at ') || c.currentRoleTitle);
  const job = compact(result.roleTitle);
  const matrix = c.screen?.matrix || [];
  const gaps = matrix.filter(row=>row.status !== 'covered' && row.req);
  const examples = matrix.filter(row=>row.status === 'covered' && row.evidence);
  const skill = compact(pick(c.coreCompetencies || []) || pick(result.jdCoreCompetencies || []) || job);
  const target = compact(pick(gaps)?.req || pick(result.jdKeyResponsibilities || []) || skill);
  const proof = compact(pick(examples)?.evidence || role.keySummary || pick(c.demonstratedResponsibilities || []));
  const context = where && where !== '—' ? 'In your role as ' + where : 'In your most relevant role';
  return [
    ['Scope of responsibility', where || 'Most relevant role', pick([
      context + ', which decisions could you make independently and which required approval? Give one example.',
      'What was the largest team or budget you were personally accountable for? How did you allocate resources?',
      'Describe a decision you delegated. How did you check the outcome and handle accountability?'
    ])],
    ['Evidence of impact', proof || skill, pick([
      'Walk me through one result here. What was the baseline, what did you personally change, and how was the result measured?',
      'What did the team contribute and what was your own contribution? How could someone verify the outcome?',
      'Which assumption proved wrong during this work? What did you change and what happened next?'
    ])],
    [gaps.length ? 'Experience to clarify' : 'Role requirement', target, pick([
      'What is the closest example from your work? Explain the constraints, your actions and the outcome.',
      'How would you carry out this responsibility with limited resources? What would you prioritize first?',
      'Tell me about a time this was difficult. Who challenged your approach, and how did you respond?'
    ])],
    ['Applied competency', skill, pick([
      'Describe a problem you solved using ' + skill + '. Which alternative did you rule out, and why?',
      'How would you assess a colleague’s work in this area? What would you look for first?',
      'What is a common mistake in this area? Describe a time you caught one and what you did.'
    ])],
    ['First 90 days', job, pick([
      'What would you investigate in the first month, and what evidence would you want before making a change?',
      'Which two outcomes would you commit to by day 90? How would you measure them?',
      'If two stakeholders disagreed about your priorities, how would you reach and document a decision?'
    ])]
  ];
}

function interviewPanel(c) {
  const round = interviewRounds.get(state.jobId + ':' + c.id) || 0;
  const questions = interviewQuestions(c,state.analysisResult,round);
  return `<section class="glass-card p-5 space-y-4">
    <div class="flex justify-between items-center flex-wrap gap-3">
      <h2 id="interviewHeading" tabindex="-1">Interview guide · ${esc(c.name)}</h2>
      <button class="bg-pwc-orange px-4 py-2 rounded-xl font-semibold" type="button" onclick="rotateInterview()">New questions ↻</button>
    </div>
    <p class="text-sm text-pwc-slate">Use the same evaluation criteria for everyone. Follow up on the candidate’s own actions and measurable outcomes.</p>
    <ol class="space-y-3">${questions.map(([label,basis,question],i)=>`
      <li class="bg-white rounded-xl border border-pwc-line p-4">
        <div class="eyebrow">${i+1} · ${esc(label)}</div>
        <p class="text-xs text-pwc-slate my-2 break-words">${esc(basis)}</p>
        <p class="text-sm font-semibold">${esc(question)}</p>
      </li>`).join('')}</ol>
  </section>`;
}
