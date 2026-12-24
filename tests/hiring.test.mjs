import test from 'node:test';
import assert from 'node:assert/strict';
import {view,change,openJob} from '../lib/hiring.js';
import {onRequest} from '../functions/api/hiring.js';
const admin={name:'owner',role:'admin'}, recruiter={role:'recruiter',name:'sam'};
const opening={action:'job',title:'Chair',client:'East',team:'sam',vacancies:'1',status:'Open',jd:'Oversee the education board',stages:'Applied, Shortlisted, Hired, Rejected'};
function setup(){
  const db={jobs:[],people:[],applications:[],events:[]};
  const {job}=change(db,admin,opening);
  const apply={job,action:'apply',name:'Sample',email:'test@example.org'};
  const {app}=change(db,recruiter,apply,{id:crypto.randomUUID(),hash:'example'});
  return {db,apply,cmd:{job,app}};
}
test('client, interviewer and unrelated recruiter see only assigned records and permitted fields',()=>{
  const {db,cmd}=setup();
  const client={role:'client',name:'account',client:'East'};
  assert.equal(view(db,client).applications.length,0);
  change(db,admin,{...cmd,action:'share'});
  change(db,recruiter,{...cmd,action:'note',note:'private'});
  change(db,recruiter,{...cmd,action:'interview',by:'panel',date:'2027-04-01T10:30'});
  const user={name:'panel',role:'interviewer'};
  for(const u of [client,user]){
    const result=view(db,u);
    assert.equal(result.applications.length,1);
    assert.equal(result.people[0].email,undefined);
    assert.equal(result.applications[0].files,undefined);
    assert.equal(result.events.length,0);
    assert.throws(()=>change(db,u,{...cmd,action:'move',stage:'Hired'}));
  }
  assert.equal(view(db,{...client,client:'Other'}).people.length,0);
  assert.equal(view(db,{...recruiter,name:'other'}).jobs.length,0);
  const id=db.applications[0].interviews[0].id;
  change(db,user,{...cmd,id,action:'feedback',rating:4,feedback:'Example'});
  assert.throws(()=>change(db,{...user,name:'other'},{...cmd,id,action:'feedback',rating:1,feedback:'spoof'}));
});
test('applications reuse verified profiles, keep clients separate and preserve active pipeline stages',()=>{
  const {db,apply,cmd}=setup();
  change(db,recruiter,apply);
  assert.equal(db.applications.length,1);
  const second=change(db,admin,{...opening,title:'Director'});
  change(db,recruiter,{...apply,job:second.job});
  assert.equal(db.people.length,1);
  const other=change(db,admin,{...opening,client:'West'});
  change(db,recruiter,{...apply,job:other.job});
  assert.equal(db.people.length,2);
  assert.throws(()=>change(db,recruiter,{...cmd,action:'move',stage:'Rejected'}));
  change(db,recruiter,{...cmd,action:'move',stage:'Shortlisted'});
  assert.throws(()=>change(db,admin,{...opening,job:cmd.job,stages:'Applied,Hired'}));
  assert.throws(()=>change(db,recruiter,{...cmd,action:'offer',status:'Approved',salary:50000}));
  change(db,admin,{...cmd,action:'offer',status:'Accepted',salary:50000});
  change(db,recruiter,{...cmd,action:'move',stage:'Hired'});
  assert.ok(db.applications.find(a=>a.id===cmd.app).hired);
  assert.equal(change(db,admin,{...cmd,action:'erase'}).deleted.length,1);
  assert.equal(db.people.length,2);
});
test('public intake requires an open job and consent, cannot change existing applicant',()=>{
  const {db,apply}=setup();
  const user={role:'public',name:'Applicant'};
  assert.throws(()=>change(db,user,apply,{id:'file'}));
  change(db,user,{...apply,consent:true},{id:'file'});
  assert.equal(db.people.length,2);
  db.jobs[0].status='Closed';
  assert.equal(openJob(db.jobs[0]),false);
  assert.throws(()=>change(db,user,{...apply,consent:true},{id:'file'}));
});
test('public form escapes job content, rejects cross-origin writes and hides staff files',async t=>{
  const {db,cmd}=setup();
  db.jobs[0].jd='<script>danger()</script>';
  const env={SUPABASE_URL:'https://demo.supabase.co',SUPABASE_SECRET_KEY:'sb_secret_demo',ATS_PUBLIC_APPLY:'true',TURNSTILE_SITE_KEY:'test',TURNSTILE_SECRET_KEY:'private',ATS_PRIVACY_URL:'https://example.org/privacy',CV_SCANNER:{fetch:async()=>Response.json({clean:true})}};
  t.mock.method(globalThis,'fetch',async()=>Response.json([{payload:db,revision:1}]));
  const get=(params,data,opts)=>onRequest({env,data,request:new Request('https://ats.example/api/hiring?'+params,opts)});
  const html=await (await get('apply='+cmd.job,{publicApply:true})).text();
  assert.match(html,/cf-turnstile/);assert.doesNotMatch(html,/private/);
  assert.doesNotMatch(html,/<script>|test@example.org/);
  assert.equal((await get('apply='+cmd.job,{publicApply:true},{method:'POST',headers:{origin:'https://other.example'}})).status,403);
  assert.equal((await get('file='+db.applications[0].files[0].id,{staff:{role:'client',client:'East'}})).status,403);
  assert.equal((await get('',{})).status,401);
});

test('only admins can extend a retention period and must record a reason',()=>{
  const {db,cmd}=setup();
  db.jobs[0].retention='180';
  const x={...cmd,action:'retain',reason:'Open appeal'};
  assert.throws(()=>change(db,recruiter,x));
  assert.throws(()=>change(db,admin,{...x,reason:''}));
  change(db,admin,x);
  assert.ok(db.applications[0].reviewed);
  assert.match(db.events[0].action,/Open appeal/);
});

test('public applications require job-specific verification and a clean scan before storage',async t=>{
  const {db,cmd}=setup();
  const env={SUPABASE_URL:'https://demo.supabase.co',SUPABASE_SECRET_KEY:'sb_secret_demo',ATS_PUBLIC_APPLY:'true',
    TURNSTILE_SITE_KEY:'site',TURNSTILE_SECRET_KEY:'secret',ATS_PRIVACY_URL:'https://example.org/privacy'};
  const origin='https://ats.example';
  let clean=false,verifiedJob='wrong',writes=0;
  t.mock.method(globalThis,'fetch',async url=>{
    if(url.includes('siteverify'))return Response.json({success:true,hostname:'ats.example',action:'apply',cdata:verifiedJob});
    if(url.includes('tl_commit')){writes++;return Response.json(true);}
    return Response.json([{payload:db,revision:1}]);
  });
  const submit=()=>{
    const body=new FormData();
    body.set('name','Test');body.set('email','test@example.org');body.set('consent','on');
    body.set('cf-turnstile-response','token');body.set('file',new Blob(['%PDF-1.5']),'resume.pdf');
    return onRequest({env,data:{publicApply:true},request:new Request(origin+'/api/hiring?apply='+cmd.job,{method:'POST',headers:{origin},body})});
  };
  assert.equal((await submit()).status,503);
  env.CV_SCANNER={fetch:async()=>Response.json({clean})};
  assert.equal((await submit()).status,403);
  verifiedJob=cmd.job;
  assert.equal((await submit()).status,422);
  assert.equal(writes,0);
  clean=true;
  assert.equal((await submit()).status,200);
  assert.equal(writes,1);
});

test('Cloudflare storage requests refuse redirects without forwarding credentials',async t=>{
  const env={SUPABASE_URL:'https://demo.supabase.co',SUPABASE_SECRET_KEY:'sb_secret_demo'};
  const staff={name:'test',role:'admin'};
  const request=new Request('https://ats.example/api/hiring');
  const calls=t.mock.method(globalThis,'fetch',async()=>Response.redirect('https://other.example'));
  const result=await onRequest({env,data:{staff},request});
  assert.equal(calls.mock.callCount(),1);
  assert.equal(calls.mock.calls[0].arguments[1].redirect,'manual');
  assert.equal(result.status,502);
  assert.match((await result.json()).error,/redirect/);
});
