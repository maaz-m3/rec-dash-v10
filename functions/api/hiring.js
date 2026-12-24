import {capabilities,verifyApplicant,scan} from '../../lib/intake.js';
import {uuid,check,view,change,openJob} from '../../lib/hiring.js';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const json=(data,status=200)=>Response.json(data,{status,headers});
const escape=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
function page(j,brand,done,env){
  return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(j.title)}</title>
  <style>body{margin:8vh auto;max-width:620px;padding:20px;background:linear-gradient(135deg,#f6f6f6,#ffede1);font:15px/1.6 system-ui}main{background:#ffffffca;border-radius:23px;padding:32px}h1{font:32px Georgia}input,button{box-sizing:border-box;padding:12px;border:1px solid #ddd;border-radius:12px;margin:5px 0 16px;width:100%}button{background:#202020;color:white;cursor:pointer}input[type=checkbox]{width:auto}pre{white-space:pre-wrap;font:inherit}</style>
  <main><b>${escape(brand||'PwC · TalentLens')}</b><h1>${escape(j.title)}</h1>
  ${done?'Application received. You can close this page.':`<p>${escape(j.client)} · ${escape(j.contract)} ${escape(j.deadline)}</p><pre>${escape(j.jd)}</pre>
  <form method="post" enctype="multipart/form-data"><label>Full name<input name="name" required></label><label>Email<input name="email" required type="email"></label><label>Phone<input name="phone"></label><label>CV · PDF or DOCX up to 5 MB<input type="file" name="file" accept=".pdf,.docx" required></label><label><input type="checkbox" name="consent" required> I consent to processing my application for this position.</label><p><a href="${escape(env.ATS_PRIVACY_URL)}" target="_blank" rel="noreferrer">Privacy notice</a></p>
  <div class="cf-turnstile" data-sitekey="${escape(env.TURNSTILE_SITE_KEY)}" data-action="apply" data-cdata="${escape(j.id)}"></div>
  <script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
  <button>Submit application</button></form>`}</main>`,{headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; frame-src https://challenges.cloudflare.com; script-src https://challenges.cloudflare.com; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'"}});
}
export async function onRequest({request,env,data}){
  try{
    const url=new URL(request.url),external=data.publicApply,u=data.staff;
    check(external||u, 'Sign in',401);
    if(request.method!=='GET'){
      check(request.method==='POST'&&request.headers.get('Origin')===url.origin);
      check(request.headers.get('Content-Type')?.startsWith('multipart/form-data;'),'Invalid form',415);
      if(external)check(capabilities(env,false).publicEnabled,'Applications temporarily unavailable.',503);
    }
    const base=env.SUPABASE_URL?.trim().replace(/\/$/,''), key=env.SUPABASE_SECRET_KEY?.trim();
    check(key&&/^https:\/\/[\w-]+\.supabase\.co$/.test(base),'Configure Supabase in Pages to enable hiring.',503);
    const workspace=env.ATS_CLIENT_ID||'default';
    async function db(path,body){
      // Workers supports manual redirects. Reject 3xx without forwarding credentials.
      let r;
      try { r=await fetch(base+'/rest/v1/'+path,{method:body?'POST':'GET',redirect:'manual',signal:AbortSignal.timeout(12000),
        headers:{apikey:key,...(key.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+key}),
        'Content-Type':'application/json',Prefer:'resolution=ignore-duplicates'},body:body&&JSON.stringify(body)});
      } catch {
        check(false,'Could not connect to Supabase. Check the project URL and retry.',502);
      }
      const message=external?'Application service temporarily unavailable.':
        r.status===401||r.status===403?'Supabase denied access. Check the server key and database permissions.':
        r.status===404?'Hiring storage not found. Check the Supabase project and migrations.':
        r.status>=300&&r.status<400?'Unexpected redirect. Check the Supabase project URL.':
        'Could not reach hiring storage.';
      check(r.ok,message,502);
      const text=await r.text();return text?JSON.parse(text):null;
    }
    const filter='?workspace=eq.'+workspace;
    let [row]=await db('tl_hiring'+filter);
    if(!row&&!external){await db('tl_hiring',{workspace});[row]=await db('tl_hiring'+filter);}
    check(row,'Job not available',404);
    const {revision,payload}=row;
    const job=payload.jobs.find(j=>j.id===url.searchParams.get('apply'));
    if(external) check(openJob(job)&&env.ATS_PUBLIC_APPLY==='true','Applications closed',404);
    if(request.method==='GET'){
      if(external){
        check(capabilities(env,false).publicEnabled,'Applications temporarily unavailable.',503);
        return page(job,env.ATS_BRAND,false,env);
      }
      const visible=view(payload,u);
      if(url.searchParams.has('file')){
        const f=visible.applications.flatMap(a=>a.files||[]).find(f=>f.id===url.searchParams.get('file'));
        check(f);
        const [doc]=await db('tl_documents'+filter+'&id=eq.'+f.id);
        return new Response(Uint8Array.from(atob(doc.content),c=>c.charCodeAt(0)),{headers:{...headers,
          'Content-Type':'application/octet-stream','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(f.name)}});
      }
      return json({...visible,revision,...capabilities(env,u.role==='admin')});
    }
    check(Number(request.headers.get('Content-Length'))<=5500000,'Maximum upload is 5 MB',413);
    // Bound chunked requests as well as uploads with a declared size.
    const reader=request.body?.getReader();
    check(reader,'Missing form',400);
    const chunks=[];
    let size=0;
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>5500000){await reader.cancel();check(false,'Maximum upload is 5 MB',413);}
      chunks.push(value);
    }
    const form=await new Response(new Blob(chunks),{headers:{'Content-Type':request.headers.get('Content-Type')}}).formData();
    const file=form.get('file');
    if(external)await verifyApplicant(request,form,env,job);
    const x=external?{...Object.fromEntries(form),action:'apply',job:job.id,person:null,app:null}:JSON.parse(form.get('command'));
    if(!external)check(x.owner===data.recruiter&&x.revision===revision,'Workspace changed. Refresh and retry.',409);
    let metadata,content;
    if(file?.size){
      check(['apply','file'].includes(x.action)&&file.size<=5242880,'Maximum upload is 5 MB',413);
      const bytes=new Uint8Array(await file.arrayBuffer());
      const head=String.fromCharCode(...bytes.slice(0,5));
      check(/\.pdf$/i.test(file.name)&&head==='%PDF-'||/\.docx$/i.test(file.name)&&head.startsWith('PK')||
        !external&&/\.(doc|txt|png|jpg|jpeg|webp)$/i.test(file.name),'Upload a valid PDF or DOCX',400);
      if(external||env.CV_SCANNER)await scan(bytes,env);
      let raw='';for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384));
      content=btoa(raw);
      metadata={name:file.name.slice(-180),id:uuid(),hash:btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))))};
    }
    const result=change(payload,external?{role:'public',name:'Applicant'}:u,x,metadata);
    if(x.action==='email')check(env.RESEND_API_KEY&&env.ATS_FROM&&x.confirmed===true,'Email delivery unavailable',503);
    const ok=await db('rpc/tl_commit',{p_workspace:workspace,p_revision:revision,p_payload:payload,p_file:metadata?.id||null,p_content:content||null,p_delete:result.deleted});
    check(ok,'Workspace changed. Refresh and retry.',409);
    if(x.action==='email'){
      const sent=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'manual',
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+env.RESEND_API_KEY,'Idempotency-Key':x.app+'-'+revision},
        body:JSON.stringify({from:env.ATS_FROM,to:[x.recipient],subject:x.subject,text:x.body})});
      check(sent.ok,'Email approval recorded but delivery failed. Refresh to retry.',502);
    }
    return external?page(job,env.ATS_BRAND,true):json({...view(payload,u),revision:revision+1,...capabilities(env,u.role==='admin'),result});
  }catch(e){return json({error:e.status?e.message:'Hiring service unavailable. Check configuration.'},e.status||500);}
}
