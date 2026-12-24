const hiring = (()=>{
  const url='/api/hiring', modal=()=>$('hiringModal'), root=()=>$('hiring');
  const stages='Applied, Screening, Recruiter review, Shortlisted, Initial interview, Technical assessment, Final interview, References, Offer, Hired, On hold, Withdrawn, Rejected';
  const pages=['Dashboard','Job openings','Applicants','Pipeline','Interviews','Offers','Talent pool','Analytics','Clients','Activity','Settings'];
  const symbols=['layout-dashboard','briefcase','users','columns','calendar','file-text','bookmark','bar-chart','building','clock','settings'];
  let data,owner,accountRole,loadError,restricted=false,page=0,filter='',linked='',term='',client='',recruiter='',from='',until='',editing=false;
  const pending=new Map(), chosen=new Set();
  const visible=()=>!root().hidden;
  const role=()=>data?.user.role||accountRole, manage=()=>['admin','manager'].includes(role()), write=()=>manage()||role()==='recruiter';
  const job=id=>data.jobs.find(j=>j.id===id), person=a=>data.people.find(p=>p.id===a.person), app=id=>data.applications.find(a=>a.id===id);
  const today=()=>new Date().toISOString().slice(0,10);
  const days=(t,end=Date.now())=>Math.max(0,Math.floor((new Date(end)-new Date(t))/86400000));
  const date=t=>t?new Date(t).toLocaleString():'—';
  const cash=n=>'PKR '+Math.round(n).toLocaleString();
  const btn=(label,action,hot=false)=>`<button type="button" class="${hot?'hot':''}" onclick="hiring.${action}">${esc(label)}</button>`;
  const line=(...parts)=>`<div class="line">${parts.join(' ')}</div>`;
  const card=(label,body)=>`<article><h2>${esc(label)}</h2>${body||'<small>No records yet</small>'}</article>`;
  const tiles=items=>`<div class="tiles kpis">${items.map(([k,v])=>`<article><small>${esc(k)}</small><strong>${esc(v)}</strong></article>`).join('')}</div>`;
  const table=(titles,rows)=>rows.length?`<div class="scroll"><table><thead><tr>${titles.map(t=>'<th>'+esc(t)+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`:'<p>No matching records.</p>';
  const options=(items,value)=>items.map(item=>{
    const [id,name]=Array.isArray(item)?item:[item,item];
    return `<option value="${esc(id)}" ${id===value?'selected':''}>${esc(name)}</option>`;
  }).join('');
  const dropdown=(label,list,val,action)=>`<select aria-label="${label}" onchange="hiring.${action}">${options(list,val)}</select>`;
  const selectJobs=()=>data.jobs.map(j=>[j.id,j.title+' · '+j.client]);
  function error(e){
    const el=modal().open?$('hireError'):$('hireNotice');
    if(el)el.textContent=e.message;
    else showToast(e.message,'error');
  }
  async function request(body){
    const r=await fetch(url,body?{method:'POST',body}:{cache:'no-store'});
    const result=await r.json().catch(()=>({}));
    if(!r.ok||!result.user)throw Error(result.error||'Hiring unavailable. Refresh or sign in again.');
    return result;
  }
  async function refresh(){
    try{data=await request();if(visible())render();linkLabel();}
    catch(e){loadError=e.message;error(e);}
  }
  async function save(command,file){
    const form=new FormData();
    form.set('command',JSON.stringify({...command,owner,revision:data.revision}));
    if(file)form.set('file',file);
    const next=await request(form);
    data=next;return next.result;
  }
  function start(account,limited,staffRole){
    accountRole=staffRole;
    owner=account;restricted=limited;
    document.body.classList.toggle('restricted',limited);
    go(0);refresh();
  }
  function screen(){
    if(restricted)return false;
    root().hidden=true;document.body.classList.remove('hiring');
    $('hiringNav').querySelectorAll('button').forEach(b=>b.classList.remove('nav-active'));
    return true;
  }
  function go(i,id){
    page=i;if(id!==undefined)filter=id;
    if([1,8,10].includes(page))filter='';
    if(i!==7)client=recruiter=from=until='';
    term='';$('globalSearch').value='';$('searchResults').classList.add('hidden');
    root().hidden=false;document.body.classList.add('hiring');toggleSidebar(false);
    document.querySelectorAll('.sidebar nav>button').forEach(b=>b.classList.remove('nav-active'));
    chosen.clear();render();
  }
  function rows(){
    return data.applications.filter(a=>{
      const p=person(a),j=job(a.job);
      return (!filter||a.job===filter)&&(!client||client===j.client)&&(!recruiter||j.team?.includes(recruiter))&&
        (!from||a.created.slice(0,10)>=from)&&(!until||a.created.slice(0,10)<=until)&&
        (!term||[p.name,p.email,p.phone,p.skills,p.position,p.experience,p.location,p.education,j.title,a.stage,j.client].join(' ').toLowerCase().includes(term));
    });
  }
  const candidate=a=>btn(person(a).name,"profile('"+a.id+"')");
  const timeline=events=>events.map(e=>`<p>${esc(e.action)}<small>${esc(e.by)} · ${date(e.time)}</small></p>`).join('');
  const bar=(k,n,max)=>`<div>${esc(k)} · ${n}</div><div class="meter"><i style="width:${100*n/Math.max(max,1)}%"></i></div>`;
  const interviews=list=>list.flatMap(a=>(a.interviews||[]).map(i=>({i,a}))).sort((x,y)=>x.i.date.localeCompare(y.i.date));
  function dashboard(list){
    const active=data.jobs.filter(j=>j.status==='Open'&&(!filter||j.id===filter)),meet=interviews(list);
    const grouped=new Map();
    for(const a of list)grouped.set(a.stage,(grouped.get(a.stage)||0)+1);
    const tasks=list.flatMap(a=>(a.notes||[]).filter(n=>n.due&&!n.done).map(n=>({a,n}))).sort((x,y)=>x.n.due.localeCompare(y.n.due));
    return tiles([['Open jobs',active.length],['Applications',list.length],['Awaiting review',list.filter(a=>['Applied','Recruiter review'].includes(a.stage)).length],
      ['Interviews today',meet.filter(({i})=>i.date.startsWith(today())).length],['Pending offers',list.filter(a=>['Sent','Pending approval'].includes(a.offer?.status)).length],['Hired',list.filter(a=>a.stage==='Hired').length]])+
      `<div class="tiles">${card('Pipeline by stage',[...grouped].map(([k,n])=>bar(k,n,list.length)).join(''))}
      ${card('Upcoming interviews',meet.filter(({i})=>i.date>=today()&&i.attendance==='Scheduled').slice(0,6).map(({i,a})=>line(candidate(a),esc(i.date.replace('T',' ')))).join(''))}
      ${card('Tasks & deadlines',tasks.slice(0,5).map(({a,n})=>line(candidate(a),esc(n.due+' · '+n.note))).join('')+
        active.filter(j=>j.deadline).sort((x,y)=>x.deadline.localeCompare(y.deadline)).slice(0,5).map(j=>line(esc(j.title),esc(j.deadline))).join(''))}</div>`+
      card('Recent activity',timeline(data.events.slice(0,6)));
  }
  function jobs(){
    return card('Requisitions',table(['Opening','Client','Status','Deadline','Vacancies','Actions'],data.jobs.filter(j=>(!filter||j.id===filter)&&[j.title,j.client].join(' ').toLowerCase().includes(term)).map(j=>[
      `<b>${esc(j.title)}</b><small>REQ-${j.id.slice(0,8)} · ${esc(j.department)}</small>`,esc(j.client),esc(j.status),esc(j.deadline),esc(j.vacancies),
      btn('Pipeline',"go(3,'"+j.id+"')")+(write()?btn('Screen',"link('"+j.id+"')"):'')+
      (manage()?btn('Edit',"edit('"+j.id+"')")+btn('Duplicate',"edit('"+j.id+"',true)"):'')+
      (data.publicEnabled&&j.status==='Open'?btn('Apply link',"applyLink('"+j.id+"')"):'')
    ])));
  }
  function applicants(list,pool=false){
    if(pool)list=list.filter((a,i)=>person(a).pool&&list.findIndex(b=>b.person===a.person)===i);
    return card(pool?'Available for future roles':'Applications',table(['Applicant','Position','Stage','Score','Source','Received',''],list.map(a=>[
      candidate(a),esc(job(a.job).title),esc(a.stage),esc(a.score??'—'),esc(a.source),a.created.slice(0,10),
      pool&&write()?btn('Add to job',"editApp('"+a.id+"','reuse')"):''
    ])));
  }
  function pipeline(list){
    const j=job(filter);if(!j)return '<p>Choose a job to open its pipeline.</p>';
    return (write()?line(btn('Upload CVs',"link('"+j.id+"')",true),btn('Screen selected','bulkScreen()'),dropdown('Move selected',[['','Move selected…'],...j.stages],'',"move('',this.value)")):'')+
     `<div class="board">${j.stages.map((s,k)=>{
       const group=list.filter(a=>a.stage===s);
       return `<div class="lane" ondragover="event.preventDefault()" ondrop="hiring.drop(event,${k})"><b>${esc(s)} · ${group.length}</b>${group.map(a=>`<article draggable="${write()}" ondragstart="event.dataTransfer.setData('text/plain','${a.id}')">
       ${write()?`<input type="checkbox" aria-label="Select applicant" onchange="hiring.choose('${a.id}',this.checked)" ${chosen.has(a.id)?'checked':''}>`:''}
       ${candidate(a)}<p>${esc(person(a).position)}</p><small>Fit ${a.score??'—'} · ${days(a.entered||a.created)}d in stage</small>
       <small>${esc(j.team?.join(', '))} ${esc(a.notes?.find(n=>n.due&&!n.done)?.note)}</small>
       ${write()?dropdown('Stage',j.stages,s,"move('"+a.id+"',this.value)"):''}</article>`).join('')}</div>`;
     }).join('')}</div>`;
  }
  let month=new Date().toISOString().slice(0,7);
  function monthGrid(list){
    const first=new Date(month+'-01T12:00:00'), count=new Date(first.getFullYear(),first.getMonth()+1,0).getDate();
    const events=interviews(list).filter(({i})=>i.date.startsWith(month)&&i.attendance!=='Cancelled');
    let html='<div class="scroll"><div class="month">'+['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(k=>'<b>'+k+'</b>').join('');
    html+='<span></span>'.repeat((first.getDay()+6)%7);
    for(let day=1;day<=count;day++){
      const items=events.filter(({i})=>Number(i.date.slice(8,10))===day);
      html+='<div class="'+(items.length?'booked':'')+'">'+day+items.map(({a,i})=>btn(i.date.slice(11,16)+' '+person(a).name,"profile('"+a.id+"')")).join('')+'</div>';
    }
    return card('Schedule',line('<input type="month" aria-label="Month" value="'+month+'" onchange="hiring.month(this.value)">',events.length+' interviews')+html+'</div></div>');
  }
  function calendar(list){
    return monthGrid(list)+'<br>'+card('All interviews',table(['Date & time','Candidate','Round','Interviewer','Location','Attendance',''],interviews(list).map(({a,i})=>[
      esc(i.date.replace('T',' ')),candidate(a),esc(i.round),esc(i.by),esc(i.place),esc(i.attendance),
      (i.by===data.user.name?btn('Feedback',"editApp('"+a.id+"','feedback','"+i.id+"')"):'')+
      (write()&&!i.feedback?btn('Reschedule',"editApp('"+a.id+"','interview','"+i.id+"')"):'')
    ])));
  }
  function offers(list){
    return card('Offers & handover',table(['Candidate','Monthly offer','Budget','Status','Expiry','Joining date','Joined'],list.filter(a=>a.offer).map(a=>[
      candidate(a),cash(+a.offer.salary),cash(+job(a.job).budget),esc(a.offer.status),esc(a.offer.expires),esc(a.offer.start),esc(a.offer.joined)
    ])));
  }
  function analytics(list){
    if(role()==='client')return card('Shared candidates',table(['Position','Shared','Shortlisted','Hired'],data.jobs.filter(j=>!filter||filter===j.id).map(j=>{
      const group=list.filter(a=>a.job===j.id);
      return [esc(j.title),group.length,group.filter(a=>a.stage==='Shortlisted').length,group.filter(a=>a.stage==='Hired').length];
    })));

    const mean=arr=>arr.length?(arr.reduce((a,b)=>a+b,0)/arr.length).toFixed(1)+'d':'—';
    const rate=(n,d)=>d?(100*n/d).toFixed(1)+'%':'—';
    const hires=list.filter(a=>a.hired),offered=list.filter(a=>['Sent','Accepted','Declined'].includes(a.offer?.status));
    const group=names=>{
      const m=new Map();names.forEach(k=>m.set(k,(m.get(k)||0)+1));
      return [...m].map(([k,n])=>bar(k,n,names.length)).join('');
    };
    const jobs=data.jobs.filter(j=>(!filter||j.id===filter)&&(!client||client===j.client)&&(!recruiter||j.team.includes(recruiter)));
    const ratio=(n,d)=>d?cash(n/d):'—';
    const sources=[...new Set(list.map(a=>a.source))];
    const reached=(a,stage)=>a.stage===stage||data.events.some(e=>e.app===a.id&&e.action.includes(' → '+stage+' '));
    const funnel=[['Applied',list.length],['Shortlisted',list.filter(a=>reached(a,'Shortlisted')).length],
      ['Interviewed',list.filter(a=>a.interviews.some(i=>i.attendance==='Attended')).length],['Offered',offered.length],['Hired',hires.length]];
    return tiles([['Time to hire',mean(hires.map(a=>days(a.created,a.hired)))],['Time to fill',mean(jobs.flatMap(j=>{
      const first=hires.filter(a=>a.job===j.id).map(a=>a.hired).sort()[0];return first?[days(j.created,first)]:[];
    }))],['Offer acceptance',rate(offered.filter(a=>a.offer.status==='Accepted').length,offered.length)],
    ['Interview to offer',rate(offered.filter(a=>a.interviews.length).length,list.filter(a=>a.interviews.length).length)],
    ['Application to hire',rate(hires.length,list.length)]])+
    `<div class="tiles">${card('Hiring milestones',funnel.map(([label,count])=>bar(label,count,list.length)).join(''))}
    ${card('Source to hire',sources.map(k=>line(esc(k),rate(hires.filter(a=>a.source===k).length,list.filter(a=>a.source===k).length))).join(''))}${card('Recruiter workload',group(list.flatMap(a=>job(a.job).team)))}${card('Client applications',group(list.map(a=>job(a.job).client)))}
    ${card('Average time in current stage',[...new Set(list.map(a=>a.stage))].map(s=>line(esc(s),mean(list.filter(a=>a.stage===s).map(a=>days(a.entered))))).join(''))}
    ${card('Rejection reasons',group(data.events.filter(e=>list.some(a=>a.id===e.app)&&e.action.includes(' → Rejected ')).map(e=>e.action.split(' → Rejected ')[1])))}</div>`+
    card('Engagement economics · PKR','<small>Full job costs against filtered applications. Vacancy loss uses days from opening to first hire or today.</small>'+table(['Opening','Fee','Direct costs','Contribution','Margin','Cost / applicant','Cost / shortlist','Cost / hire','Vacancy loss','Monthly budget variance','Annual employment cost','Break-even'],jobs.map(j=>{
      const cost=+j.labour+ +j.advertising+ +j.assessments+ +j.other;
      const apps=list.filter(a=>a.job===j.id),h=hires.filter(a=>a.job===j.id),salaries=h.reduce((n,a)=>n+Number(a.offer?.salary||0),0);
      const short=apps.filter(a=>data.events.some(e=>e.app===a.id&&e.action.includes(' → Shortlisted'))).length;
      return [esc(j.title),cash(+j.fee),cash(cost),cash(j.fee-cost),rate(j.fee-cost,+j.fee),ratio(cost,apps.length),ratio(cost,short),ratio(cost,h.length),
        cash(days(j.created,h.map(a=>a.hired).sort()[0])*j.loss),cash(h.length*j.budget-salaries),cash(12*(salaries+h.length*Number(j.benefits||0))),h.length*j.net>0?(cost/(h.length*j.net)).toFixed(1)+' months':'—'];
    })));
  }
  function reviewDate(a){
    const period=Number(job(a.job).retention);
    return period?new Date(+new Date(a.reviewed||a.created)+period*86400000):null;
  }
  function settings(){
    const status=card('Workspace',line(esc(data.user.name),esc(role()))+
      line('Public applications',data.publicEnabled?'Enabled':'Disabled')+
      line('Email delivery',data.mailEnabled?'Provider configured':'Local email app'));
    if(role()!=='admin')return status;
    const due=data.applications.filter(a=>reviewDate(a)&&reviewDate(a)<=new Date())
      .sort((a,b)=>reviewDate(a)-reviewDate(b));
    return status+card('Deployment settings',line('Hiring database','Connected')+
      Object.entries(data.checks||{}).map(([name,ok])=>line(esc(name),ok?'Configured':'Not configured')).join(''))+
      card('Retention reviews due · '+due.length,'<small>Open an application to extend retention or erase its documents. Records are never deleted automatically.</small>'+
      table(['Applicant','Opening','Review due'],due.map(a=>[candidate(a),esc(job(a.job).title),reviewDate(a).toLocaleDateString()])));
  }
  function render(){
    const permitted=role()==='client'?[2,3,7]:role()==='interviewer'?[4,2]:pages.map((_,i)=>i);
    if(!permitted.includes(page))page=permitted[0];
    $('hiringNav').innerHTML='<div class="eyebrow px-4 pt-2">Hiring · ATS</div>'+permitted.map(i=>`<button class="nav-item ${page===i?'nav-active':''}" onclick="hiring.go(${i})"><i data-lucide="${symbols[i]}"></i>${pages[i]}</button>`).join('');
    if(!data){
      root().innerHTML='<h1>'+pages[page]+'</h1><p id="hireNotice" role="alert">'+esc(loadError||'Connecting to hiring records…')+'</p>'+btn('Retry connection','refresh()');
      icons();
      return;
    }
    if(filter&&!job(filter))filter='';
    if(page===3&&!filter&&data.jobs.length===1)filter=data.jobs[0].id;
    const list=rows(), clients=[...new Set(data.jobs.map(j=>j.client))];
    const controls=[0,1,2,3,4,5,6,7,9].includes(page)?dropdown('Opening',[['','All openings'],...selectJobs()],filter,"set('job',this.value)"):'';
    const filters=page===7&&role()!=='client'?line(dropdown('Client',[['','All clients'],...clients],client,"set('client',this.value)"),
      dropdown('Recruiter',[['','All recruiters'],...new Set(data.jobs.flatMap(j=>j.team))],recruiter,"set('recruiter',this.value)"),
      ...['from','until'].map(k=>`<label>Applied ${k}<input type="date" value="${k==='from'?from:until}" onchange="hiring.set('${k}',this.value)"></label>`),btn('Export CSV','csv()')):'';
    const body=[dashboard,jobs,applicants,pipeline,calendar,offers,l=>applicants(l,true),analytics,
      ()=>card('Clients',table(['Client','Openings','Applications','Hires'],clients.map(c=>{
        const subset=data.applications.filter(a=>job(a.job).client===c);
        return [esc(c),data.jobs.filter(j=>j.client===c).length,subset.length,subset.filter(a=>a.hired).length];
      }))),()=>card('Review history',timeline(data.events.filter(e=>!filter||e.job===filter))),
      settings][page](list);
    root().innerHTML=line(`<div><small>${esc(data.user.client||'Recruitment')} / ${esc(role())}</small><h1>${pages[page]}</h1></div>`,
      `<div>${btn('Refresh','refresh()')} ${manage()?btn('New opening','edit()',true):''}</div>`)+
      line(controls,write()&&[0,1,2,3].includes(page)?btn('Add applicant',"editApp('','apply')"):'')+filters+
      '<div role="alert" id="hireNotice"></div>'+body;
    icons();
  }
  function set(k,v){
    if(k==='job'){filter=v;chosen.clear();}
    if(k==='client')client=v;
    if(k==='recruiter')recruiter=v;
    if(k==='from')from=v;
    if(k==='until')until=v;
    render();
  }
  function csv(){
    const quote=s=>'"'+String(s??'').replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"';
    const text=[['Job','Candidate','Stage','Source','Applied','Fit','Hired'],...rows().map(a=>[job(a.job).title,person(a).name,a.stage,a.source,a.created,a.score,a.hired])].map(r=>r.map(quote).join(',')).join('\r\n');
    const el=document.createElement('a');el.download='applications.csv';el.href=URL.createObjectURL(new Blob([text],{type:'text/csv'}));el.click();setTimeout(()=>URL.revokeObjectURL(el.href),1000);
  }
  function dialog(title,html){
    modal().innerHTML=line('<h2>'+esc(title)+'</h2>',btn('Close ×','close()'))+'<div id="hireError" role="alert"></div>'+html;
    if(!modal().open)modal().showModal();
    modal().scrollTop=0;
  }
  const field=(key,label,value='',type='text',required=false)=>{
    const attrs=`name="${key}" ${required?'required':''}`;
    const input=Array.isArray(type)?`<select ${attrs}>${options(type,value)}</select>`:type==='area'?`<textarea ${attrs}>${esc(value)}</textarea>`:
      `<input ${attrs} type="${type}" ${type==='number'?'min="0" step="any"':''} value="${esc(value)}">`;
    return `<label class="${type==='area'?'wide':''}">${label}${input}</label>`;
  };
  function form(title,command,html){
    dialog(title,'<form>'+html+'<footer><button class="hot">Save</button></footer></form>');
    modal().querySelector('form').onsubmit=async e=>{
      e.preventDefault();if(editing)return;
      const values=Object.fromEntries(new FormData(e.target)),file=values.file;delete values.file;
      editing=true;
      try{
        const result=await save({...command,...values},file?.size?file:null);linkLabel();
        if(command.action==='job')filter=result.job;
        modal().close();render();
        if(result.app&&app(result.app))profile(result.app);
      }catch(err){error(err);}finally{editing=false;}
    };
  }
  function edit(id,copy=false){
    const j=job(id)||{};
    const f=(k,label,type='text',def='',req=false)=>field(k,label,j[k]??def,type,req);
    form(copy?'Duplicate opening':id?'Edit opening':'New opening',{action:'job',job:copy?null:id},
      f('title','Position','text','',true)+f('client','Client','text',data.user.client,true)+f('department','Department')+
      f('contract','Employment type')+f('deadline','Application deadline','date')+f('vacancies','Vacancies','number',1)+
      f('team','Recruiter usernames, comma separated','text',data.user.name)+f('status','Status',['Open','Paused','Closed','Archived'])+
      f('jd','Job description','area','',true)+field('stages','Stages, comma separated',j.stages?.join(', ')||stages,'area',true)+
      '<h2 class="wide">Economics · PKR</h2>'+Object.entries({budget:'Monthly salary budget',benefits:'Monthly benefits per hire',net:'Monthly net contribution per hire',fee:'Client fee',labour:'Labour',advertising:'Advertising',assessments:'Assessments',other:'Other direct expenses',loss:'Daily vacancy loss',retention:'Review retention after (days)'}).map(([k,label])=>f(k,label,'number',k==='retention'?180:0)).join(''));
  }
  function editApp(id,action,sub){
    const a=app(id),p=a&&person(a),cmd={action,app:id,job:a?.job||filter,id:sub};
    const select=field('job','Opening',filter,[['','Select a job'],...selectJobs().filter(([id])=>action!=='reuse'||job(id).client===p.client)],true);
    if(action==='reuse')return form('Consider for another role',{action:'apply',person:p.id},select);
    const contact=v=>field('name','Full name',v?.name,'text',true)+field('email','Email',v?.email,'email')+field('phone','Phone',v?.phone)+field('position','Current position',v?.position)+field('location','Location',v?.location);
    const file=field('file','Document · up to 5 MB','','file',true);
    if(action==='apply')return form('New applicant',cmd,select+contact()+field('source','Source','Referral')+file);
    if(action==='file')return form('Add document',cmd,file);
    if(action==='profile')return form('Verify profile',cmd,contact(p)+field('skills','Skills',p.skills)+field('education','Education',p.education,'area')+field('experience','Experience',p.experience,'area'));
    if(action==='note')return form('Note or task',cmd,field('note','Note','','area',true)+field('due','Optional due date','','date'));
    const i=a.interviews.find(i=>i.id===sub)||{};
    if(action==='interview')return form('Schedule interview',cmd,field('round','Round',i.round||'Initial interview')+field('by','Interviewer username',i.by||data.user.name,'text',true)+field('date','Date and local time',i.date,'datetime-local',true)+field('place','Location or meeting link',i.place)+field('attendance','Attendance',i.attendance,['Scheduled','Attended','No show','Cancelled']));
    if(action==='feedback')return form('Interview scorecard',cmd,field('rating','Rating · 1 limited, 3 meets, 5 exceptional',i.rating,['1','2','3','4','5'])+field('attendance','Attendance',i.attendance,['Attended','No show'])+field('feedback','Supporting evidence',i.feedback,'area',true));
    const o=a.offer||{};
    if(action==='offer')return form('Offer & handover',cmd,field('salary','Monthly salary · PKR',o.salary,'number',true)+field('status','Status',o.status,manage()?['Draft','Pending approval','Approved','Sent','Accepted','Declined']:['Draft','Pending approval','Declined'])+field('expires','Expiry',o.expires,'date')+field('start','Joining date',o.start,'date')+field('terms','Terms and negotiation notes',o.terms,'area')+field('joined','Joined',o.joined,['Pending','Confirmed','Did not join'])+field('handover','Onboarding handover',o.handover,'area'));
  }
  function profile(id){
    const a=app(id),p=person(a),j=job(a.job);
    const act=(label,type)=>btn(label,"editApp('"+id+"','"+type+"')");
    const run=(label,type)=>btn(label,"action('"+id+"','"+type+"')");
    const base=line(esc(j.title),write()?dropdown('Stage',j.stages,a.stage,"move('"+id+"',this.value)"):esc(a.stage))+
      `<p>${esc([p.position,p.location,p.email,p.phone].filter(Boolean).join(' · '))}</p>`;
    if(role()==='client')return dialog(p.name,base+card('Screening score',esc(a.score??'Pending')));
    const meet=card('Interviews',a.interviews.map(i=>line(esc(i.round+' · '+i.by+' · '+i.date+' · '+i.place),
      i.by===data.user.name?btn('Feedback',"editApp('"+id+"','feedback','"+i.id+"')"):'',
      esc(i.rating?i.rating+'/5 · '+i.feedback:i.attendance))).join('')+(write()?act('Schedule','interview')+btn('Draft invitation',"mail('"+id+"',true)"):''));
    if(role()==='interviewer')return dialog(p.name,base+card('Role',esc(j.jd))+meet);
    const dup=data.people.filter(q=>q.client===p.client&&q.id!==p.id&&((p.phone&&p.phone.replace(/\D/g,'')===q.phone?.replace(/\D/g,''))||(p.email&&p.email===q.email)||(p.hash&&p.hash===q.hash)));
    dialog(p.name,base+(dup.length?card('Possible duplicates',dup.map(q=>esc(q.name)).join(', ')):'')+
      (write()?line(act('Edit profile','profile'),run(p.pool?'Leave pool':'Add to pool','pool'),manage()?run(a.shared?'Unshare':'Share with client','share'):'',btn('Draft rejection',"mail('"+id+"',false)")):'')+
      card('Experience & education',esc([p.skills,p.experience,p.education].filter(Boolean).join(' · ')))+
      card('Applications',data.applications.filter(b=>b.person===a.person).map(b=>btn(job(b.job).title,"profile('"+b.id+"')")).join(''))+
      card('Documents',a.files.map(f=>`<p><a class="underline" href="${url}?file=${f.id}">${esc(f.name)}</a></p>`).join('')+(write()?act('Upload document','file')+(a.files.length?btn('Open CV in screening',"link('"+j.id+"','"+id+"')"):''):''))+
      card('Screening · '+(a.score??'Pending'),esc(a.summary)+(a.dimensions||[]).map(v=>'<p>'+esc(v)+'</p>').join(''))+meet+
      card('Offer',esc(a.offer?[a.offer.status,cash(+a.offer.salary),a.offer.terms,a.offer.handover].join(' · '):'')+(write()?act('Manage offer','offer'):'')+(a.offer&&['Approved','Sent','Accepted'].includes(a.offer.status)?btn('Offer letter',"letter('"+id+"')") :''))+
      card('Notes & tasks',(write()?act('Add note','note'):'')+a.notes.map((n,k)=>line(esc(n.by+' · '+n.note+' '+n.due),n.done?'Complete':n.due&&write()?btn('Complete',"action('"+id+"','task',"+k+")"):'')).join(''))+
      card('Timeline',timeline(data.events.filter(e=>e.app===id)))+
      (role()==='admin'?line('Retention review · '+(reviewDate(a)?.toLocaleDateString()||'Unset'),j.retention?run('Extend retention','retain'):'',run('Erase application','erase')):''));
  }
  function letter(id){
    const a=app(id),p=person(a),j=job(a.job);
    const text=[j.client,'Offer of employment · '+j.title,'Dear '+p.name+',','We are pleased to offer you the position of '+j.title+' with a monthly salary of '+cash(+a.offer.salary)+'.','Start date · '+a.offer.start,'Please respond by '+a.offer.expires,'Regards,',j.client].join('\n\n');
    dialog('Offer letter',field('letter','Review before downloading',text,'area')+btn('Download letter','download()'));
  }
  function download(){
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([modal().querySelector('textarea').value],{type:'text/plain'}));a.download='offer.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
  function mail(id,invite){
    const a=app(id),p=person(a),j=job(a.job),i=a.interviews.at(-1);
    if(!p.email||invite&&!i)return error(Error('Check the email and interview schedule.'));
    const subject=j.title+' · '+(invite?'Interview invitation':'Application update');
    const body='Dear '+p.name+',\n\n'+(invite?'Please join us for '+i.round+' on '+i.date.replace('T',' ')+' at '+i.place+'. Please confirm your availability.':'Thank you for applying for '+j.title+'. We will not be progressing your application further for this position.')+'\n\nRegards,\n'+j.client;
    dialog('Review email',field('recipient','To',p.email,'email')+field('subject','Subject',subject)+field('body','Message',body,'area')+(data.mailEnabled?btn('Approve & send',"sendEmail('"+id+"')",true):btn('Approve & open email app','compose()',true)));
  }
  async function sendEmail(id){
    const get=k=>modal().querySelector('[name='+k+']').value;
    if(editing||!confirm('Send this email to '+get('recipient')+' now?'))return;
    editing=true;
    try{
      await save({action:'email',app:id,job:app(id).job,subject:get('subject'),recipient:get('recipient'),body:get('body'),confirmed:true});
      modal().close();render();showToast('Email accepted for delivery.','success');
    }catch(e){error(e);}finally{editing=false;}
  }
  function compose(){
    const value=k=>modal().querySelector('[name='+k+']').value;
    if(!/^[\w.+-]+@[\w.-]+$/.test(value('recipient')))return error(Error('Check recipient'));
    location.href='mailto:'+value('recipient')+'?subject='+encodeURIComponent(value('subject'))+'&body='+encodeURIComponent(value('body'));
  }
  async function action(id,type,index){
    if(type==='pool'&&!person(app(id)).pool&&!confirm('Has the candidate consented to future recruitment contact?'))return;
    const reason=type==='retain'?prompt('Why retain this application for another review period?')?.trim():'';
    if(type==='retain'&&!reason)return;
    if(type==='erase'&&!confirm('Permanently erase this application, its activity and documents? Separate screening copies remain.'))return;
    try{await save({action:type,reason,job:app(id).job,app:id,consent:true,index});render();if(app(id))profile(id);else modal().close();}
    catch(e){error(e);}
  }
  async function move(id,stage){
    const ids=id?[id]:rows().filter(a=>chosen.has(a.id)).map(a=>a.id),a=app(ids[0]);
    if(!a||!stage){render();return;}
    const reason=['Rejected','On hold','Withdrawn'].includes(stage)?prompt('Reason for '+stage):'';
    if(reason===null){render();if(modal().open)profile(id);return;}
    try{await save({action:'move',ids,app:a.id,job:a.job,stage,reason});chosen.clear();render();if(modal().open)profile(id);}
    catch(e){render();error(e);}
  }
  function removed(){
    for(const [id,[cv]] of pending)if(!state.uploadedCVs.includes(cv))pending.delete(id);
    linkLabel();
  }
  function linkLabel(){
    const el=$('linkedJob');if(!el||!data||!write())return;
    el.hidden=false;
    el.innerHTML=dropdown('Track uploads',[['','Select an opening to track uploads'],...selectJobs()],linked,'link(this.value)')+
      (pending.size?btn('Save queued CVs ('+pending.size+')','retry()'):'')+
      (linked?btn('Pipeline',"go(3,'"+linked+"')"):'')+'<span id="linkStatus"></span>';
  }
  let existing='';
  async function bulkScreen(){
    const targets=rows().filter(a=>chosen.has(a.id)&&a.files?.length);
    if(!targets.length)return error(Error('Select applicants with a CV first.'));
    if(state.uploadedCVs.length&&!confirm('Replace the current screening queue?'))return;
    clearAllCVs();pending.clear();
    await link(filter);
    let failures=0;
    for(const a of targets){
      if(linked!==a.job)break;
      const before=state.uploadedCVs.length;
      await loadDocument(a);
      if(state.uploadedCVs.length===before)failures++;
    }
    if(failures)$('linkStatus').textContent=failures+' duplicate or unreadable documents. Review the queue before screening.';
  }
  async function loadDocument(a){
    try{
      const f=a.files[0],r=await fetch(url+'?file='+f.id);
      if(!r.ok)throw Error('Could not open CV');
      const documentFile=new File([await r.blob()],f.name);
      existing=a.id;
      await handleCVFiles([documentFile]);
    }catch(e){showToast(e.message,'error');}finally{existing='';}
  }
  async function link(id,application){
    const j=job(id);
    if(state.uploadedCVs.length&&!(id&&!linked&&pending.size===state.uploadedCVs.length)&&(linked!==id||application)){
      if(!confirm('Clear the current screening queue before switching?')){linkLabel();return;}
      clearAllCVs();pending.clear();
    }
    linked=id;linkLabel();if(!j)return;
    modal().close();switchTab('intake');
    $('jobTitleInput').value=j.title;$('jdTextInput').value=state.jdText=j.jd;
    $('jdCharCount').textContent=j.jd.length+' chars';rbRefreshIntake();
    if(!application&&pending.size)await retry();
    if(application)await loadDocument(app(application));
  }
  async function imported(items){
    if(!data||!write()){showToast('Hiring storage unavailable. Files stay in this screening only.','warning');return;}
    for(const [cv,file] of items){
      if(existing){cv.application=existing;continue;}
      pending.set(cv.id,[cv,file]);
    }
    if(linked)await retry();
    else {
      linkLabel();
      $('linkStatus').textContent='Select a job to save these applicants.';
      if(pending.size&&data.jobs.length) dialog('Track uploaded CVs',
        '<p>Select the vacancy these CVs belong to. Selecting a vacancy loads its job description and saves the applicants.</p>'+
        dropdown('Opening',[['','Choose opening'],...selectJobs()],'','link(this.value)'));
      else if(pending.size) $('linkStatus').textContent='Create a job and select it to save these CVs. They remain in this tab until then.';
    }
  }
  async function retry(){
    if(!linked)return showToast('Choose an opening first.','warning');
    const target=linked;
    let message='';
    for(const [key,[cv,file]] of pending){
      if(target!==linked)break;
      if(!state.uploadedCVs.includes(cv)){pending.delete(key);continue;}
      try{
        const c=extractContact(cv.text);
        const roles=extractWorkHistory(cv.text);
        const result=await save({action:'apply',position:roles[0]?.roleTitle,education:extractEducation(cv.text).join(' · '),
          experience:roles.map(r=>[r.roleTitle,r.companyName,r.tenure].filter(Boolean).join(' · ')).join(' / '),job:target,name:cv.preview?.name||file.name,email:c.email,phone:c.phone,location:c.location},file);
        cv.application=result.app;pending.delete(key);
      }catch(e){message=e.message;break;}
    }
    linkLabel();$('linkStatus').textContent=message||(pending.size?'Some applicants still need saving.':'Queue saved');
  }
  async function scored(result){
    if(!linked||!data)return;
    const j=job(linked);
    if(!j||j.jd.trim()!==state.runJD.jd.trim()||j.title.trim()!==state.runJD.title.trim()){
      showToast('Job details changed. Results kept in screening only.','warning');return;
    }
    const results=result.candidates.map(c=>{
      const id=state.uploadedCVs.find(cv=>cv.id===c.id)?.application;
      const cv=state.uploadedCVs.find(cv=>cv.id===c.id);
      return {id,position:c.currentRoleTitle,skills:(c.coreCompetencies||[]).join(', '),
        education:extractEducation(cv?.text||'').join(' · '),experience:(c.demonstratedResponsibilities||[]).join(' · '),score:c.overallFitScore,summary:[c.currentRoleTitle,...(c.gaps||[])].join(' · '),
        dimensions:c.dims.map((d,i)=>DIMENSIONS[i].label+' · '+(d.score??'—'))};
    }).filter(s=>s.id);
    if(!results.length)return;
    try{await save({action:'screen',job:linked,app:results[0].id,results});}
    catch(e){showToast('Screening completed locally. '+e.message,'warning');}
  }
  return {start,removed,go,visible,screen,refresh,edit,editApp,profile,move,link,bulkScreen,imported,retry,scored,action,mail,sendEmail,compose,letter,download,csv,set,
    month(v){if(v){month=v;render();}},
    search(value){term=value.trim().toLowerCase();if(data){if(page===0&&term)page=2;render();}},
    choose(id,on){if(on)chosen.add(id);else chosen.delete(id);},
    drop(e,k){e.preventDefault();const id=e.dataTransfer.getData('text/plain');if(write()&&app(id)?.job===filter)move(id,job(filter).stages[k]);},
    applyLink(id){dialog('Application link',field('link','Public URL',location.origin+url+'?apply='+id));},
    close(){modal().close();}};
})();
