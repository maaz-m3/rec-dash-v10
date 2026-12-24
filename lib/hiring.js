export const uuid=()=>crypto.randomUUID();
const now=()=>new Date().toISOString();
export const check=(ok,message='Access denied',status=403)=>{
  if(!ok) throw Object.assign(new Error(message),{status});
};
const clean=(value,n=150)=>String(value??'').trim().slice(0,n);
const fields=(x,names)=>Object.fromEntries(names.split(' ').map(k=>[k,clean(x[k],k==='jd'?30000:500)]));
export const manages=u=>['admin','manager'].includes(u.role);
export const works=(u,j)=>!!j && (u.role==='admin'||(u.role==='manager' && (!u.client||u.client===j.client))||
  (u.role==='recruiter' && j.team.includes(u.name) && (!u.client||u.client===j.client)));
export const openJob=j=>j?.status==='Open' && (!j.deadline||j.deadline>=now().slice(0,10));
const invited=(u,a)=>a.interviews.some(i=>i.by===u.name);
export function view(db,u){
  const jobs=db.jobs.filter(j=>works(u,j)||u.role==='viewer'&&(!u.client||u.client===j.client)||
    u.role==='client'&&j.client===u.client||u.role==='interviewer'&&db.applications.some(a=>a.job===j.id&&invited(u,a)));
  const full=j=>works(u,j)||u.role==='viewer';
  const applications=[],ids=new Set(),privateIds=new Set();
  for(const a of db.applications){
    const j=jobs.find(j=>j.id===a.job);
    if(!j) continue;
    if(full(j)){applications.push(a);privateIds.add(a.person);}
    else if(u.role==='client'&&a.shared) applications.push({id:a.id,job:a.job,person:a.person,stage:a.stage,score:a.score,created:a.created});
    else if(u.role==='interviewer'&&invited(u,a)) applications.push({id:a.id,job:a.job,person:a.person,stage:a.stage,created:a.created,interviews:a.interviews.filter(i=>i.by===u.name)});
    else continue;
    ids.add(a.person);
  }
  return {user:u,jobs:jobs.map(j=>full(j)?j:{id:j.id,title:j.title,client:j.client,stages:j.stages,status:j.status,jd:j.jd}),
    applications,people:db.people.filter(p=>ids.has(p.id)).map(p=>privateIds.has(p.id)?p:{id:p.id,name:p.name,position:p.position}),
    events:db.events.filter(e=>jobs.some(j=>j.id===e.job&&full(j)))};
}
export function change(db,u,x,file){
  let j=db.jobs.find(o=>o.id===x.job),a=db.applications.find(o=>o.id===x.app);
  const deleted=[],time=now(),log=(action,app=a)=>db.events.unshift({time,by:u.name,job:j.id,app:app?.id,action});
  const required=(v,msg)=>check(v,msg,400);
  const action=x.action;
  if(action==='job'){
    check(manages(u)&&(!j||works(u,j)));
    const info=fields(x,'title client department contract deadline status jd vacancies budget fee labour advertising assessments other loss benefits net retention');
    required(info.title&&info.client&&info.jd&&['Open','Paused','Closed','Archived'].includes(info.status),'Complete job details');
    check(!u.client||u.client===info.client);
    required(!j||info.client===j.client,'Client cannot change');
    for(const k of 'budget fee labour advertising assessments other loss benefits net retention vacancies'.split(' ')){
      required(Number.isFinite(+info[k])&&+info[k]>=0&&+info[k]<=1e13,'Check numeric values');
    }
    required(Number.isInteger(+info.vacancies)&&+info.vacancies>0,'Specify the number of vacancies');
    required(!info.retention||(Number.isInteger(+info.retention)&&+info.retention>=1&&+info.retention<=36500),'Set a retention period of 1 to 36500 days');
    const stages=[...new Set(clean(x.stages,900).split(',').map(s=>s.trim()).filter(Boolean))];
    required(stages.length>=2&&stages[0]==='Applied'&&stages.includes('Hired'),'Start with Applied and include Hired');
    if(j) required(db.applications.every(b=>b.job!==j.id||stages.includes(b.stage)),'Move applicants before removing a stage');
    if(!j){j={id:uuid(),created:time};db.jobs.unshift(j);}
    Object.assign(j,info,{stages,team:clean(x.team,600).split(',').map(s=>s.trim()).filter(Boolean)});
    log('Job saved · '+j.status);
  } else if(action==='apply'){
    check(j&&(u.role==='public'?openJob(j):works(u,j)));
    let p;
    if(x.person&&u.role!=='public'){
      p=view(db,u).people.find(o=>o.id===x.person);
      check(p&&p.client===j.client&&p.pool);
    } else {
      const info=fields(x,'name email phone position location');
      info.email=info.email.toLowerCase();
      required(info.name&&(!info.email||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(info.email)),'Check name and email');
      if(u.role==='public') required(file&&info.email&&x.consent,'CV and consent required');
      // Never let an unauthenticated submission attach documents to a verified profile.
      if(u.role!=='public') p=db.people.find(o=>o.client===j.client&&!o.external&&
        db.applications.some(b=>b.person===o.id&&works(u,db.jobs.find(k=>k.id===b.job)))&&
        ((info.email&&o.email===info.email)||(file&&o.hash===file.hash)));
      if(!p){
        if(u.role!=='public') Object.assign(info,fields(x,'experience education skills'));
        p={...info,id:uuid(),client:j.client,external:u.role==='public',hash:file?.hash};
        db.people.push(p);
      }
    }
    a=db.applications.find(o=>o.person===p.id&&o.job===j.id);
    if(!a){
      a={id:uuid(),person:p.id,job:j.id,created:time,entered:time,stage:'Applied',notes:[],interviews:[],files:[],
        source:u.role==='public'?'Careers page':clean(x.source)||'Recruiter',consent:!!x.consent};
      db.applications.unshift(a);
    }
    if(file)a.files.push(file);
    log('Application received · '+a.source);
  } else {
    check(a&&j&&a.job===j.id);
    const p=db.people.find(o=>o.id===a.person);
    if(action==='feedback'){
      const i=a.interviews.find(i=>i.id===x.id);
      check(i&&i.by===u.name&&['interviewer','recruiter','manager','admin'].includes(u.role));
      required(x.rating>=1&&x.rating<=5&&clean(x.feedback),'Rate and provide evidence');
      Object.assign(i,fields(x,'rating feedback attendance'));
      log('Interview feedback recorded');
    }else{
      check(works(u,j));
      switch(action){
        case 'move':
          required(j.stages.includes(x.stage),'Unknown stage');
          required(!['Rejected','On hold','Withdrawn'].includes(x.stage)||clean(x.reason),'Enter a reason');
          for(const b of db.applications.filter(b=>b.job===j.id&&(x.ids||[a.id]).includes(b.id))){
            log(b.stage+' → '+x.stage+' '+clean(x.reason,500),b);
            b.stage=x.stage;b.entered=time;
            if(b.stage==='Hired') b.hired=time;else delete b.hired;
          }break;
        case 'task':required(a.notes[x.index],'Task missing');a.notes[x.index].done=true;log('Task completed');break;
        case 'note':
          required(clean(x.note),'Enter a note');
          a.notes.unshift({time,by:u.name,...fields(x,'note due')});log('Note added');break;
        case 'interview':{
          required(clean(x.by)&&clean(x.date),'Choose interviewer and date');
          const i=a.interviews.find(o=>o.id===x.id)||{id:uuid()};
          if(!a.interviews.includes(i))a.interviews.push(i);
          required(!i.feedback,'Completed interview is locked');
          Object.assign(i,fields(x,'by date round place attendance'));log('Interview · '+i.date);break;
        }
        case 'offer':
          required(['Draft','Pending approval','Approved','Sent','Accepted','Declined'].includes(x.status)&&Number.isFinite(+x.salary)&&+x.salary>0,'Check offer amount and status');
          if(['Approved','Sent','Accepted'].includes(x.status)||['Approved','Sent','Accepted'].includes(a.offer?.status))check(manages(u));
          a.offer=fields(x,'salary status expires start terms joined handover');
          log('Offer · '+a.offer.status+' · PKR '+a.offer.salary+' · '+a.offer.terms);break;
        case 'profile':
          Object.assign(p,fields(x,'name email position phone location skills education experience'));
          required(p.name,'Enter name');p.external=false;log('Profile verified');break;
        case 'pool':
          required(p.pool||x.consent,'Confirm retention consent');p.pool=!p.pool;log(p.pool?'Talent pool consent recorded':'Removed from pool');break;
        case 'share':check(manages(u));a.shared=!a.shared;log(a.shared?'Shared with client':'Client access withdrawn');break;
        case 'file':required(file,'Choose a document');a.files.push(file);log('Document added');break;
        case 'screen':
          for(const s of x.results){
            const b=db.applications.find(b=>b.job===j.id&&b.id===s.id);
            if(!b)continue;
            const profile=db.people.find(o=>o.id===b.person);
            for(const key of ['position','skills','education','experience']) if(!profile[key])profile[key]=clean(s[key],500);
            b.score=Number.isFinite(s.score)?s.score:null;
            b.summary=clean(s.summary,1500);
            b.dimensions=s.dimensions.slice(0,8).map(v=>clean(v));
            log('Screening updated',b);
          }break;
        case 'email':
          required(a.person&&x.recipient===p.email&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email),'Check the applicant email');
          required(clean(x.subject)&&clean(x.body)&&x.body.length<=5000,'Check the message');
          log('Email approved · '+clean(x.subject));break;
        case 'retain': {
          check(u.role==='admin');
          required(clean(x.reason)&&j.retention,'Set a job retention period and enter a reason');
          a.reviewed=time;
          log('Retention extended · '+clean(x.reason,500));
          break;
        }
        case 'erase':
          check(u.role==='admin');
          deleted.push(...a.files.map(f=>f.id));
          db.applications=db.applications.filter(b=>b!==a);
          if(!db.applications.some(b=>b.person===p.id))db.people=db.people.filter(o=>o!==p);
          db.events=db.events.filter(e=>e.app!==a.id);log('Application erased',null);break;
        default:required(false,'Unsupported action');
      }
    }
  }
  return {deleted,app:a?.id,job:j.id};
}
