import {check} from './hiring.js';

export function capabilities(env,admin){
  const checks={
    'Public applications requested':env.ATS_PUBLIC_APPLY==='true',
    'Turnstile keys':Boolean(env.TURNSTILE_SITE_KEY&&env.TURNSTILE_SECRET_KEY),
    'CV scanner binding':typeof env.CV_SCANNER?.fetch==='function',
    'Privacy notice':/^https:\/\/[^\s]+$/.test(env.ATS_PRIVACY_URL||'')
  };
  return {
    publicEnabled:Object.values(checks).every(Boolean),
    mailEnabled:Boolean(env.RESEND_API_KEY&&env.ATS_FROM),
    ...(admin?{checks:{...checks,'Team roles':Boolean(env.ATS_TEAM)}}:{})
  };
}

export async function verifyApplicant(request,form,env,job){
  check(capabilities(env,false).publicEnabled,'Applications temporarily unavailable.',503);
  const token=form.get('cf-turnstile-response');
  check(typeof token==='string'&&token.length>0&&token.length<=2048,'Complete the verification and retry.',400);
  const body=new URLSearchParams({secret:env.TURNSTILE_SECRET_KEY,response:token});
  const ip=request.headers.get('CF-Connecting-IP');
  if(ip)body.set('remoteip',ip);
  const response=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{
    method:'POST',body,redirect:'manual',signal:AbortSignal.timeout(8000)
  });
  const result=response.ok&&await response.json();
  check(result.success===true&&result.hostname===new URL(request.url).hostname&&
    result.action==='apply'&&result.cdata===job.id,'Verification expired or invalid. Reload the application.',403);
}

export async function scan(bytes,env){
  const response=await env.CV_SCANNER.fetch('https://scanner.internal/scan',{
    method:'POST',body:bytes,headers:{'Content-Type':'application/octet-stream'},
    redirect:'manual',signal:AbortSignal.timeout(15000)
  });
  check(response.ok,'Document scanning unavailable. Try again later.',503);
  const result=await response.json();
  check(result?.clean===true,'Document did not pass the safety check.',422);
}
