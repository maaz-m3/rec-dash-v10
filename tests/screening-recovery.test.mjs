import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequest} from '../functions/api/screening.js';

const site = 'https://ats.example';
const env = {SUPABASE_URL:'https://demo.supabase.co',SUPABASE_SECRET_KEY:'sb_secret_test'};
const snapshot = {version:1,result:{candidates:[{id:'C-123'}]}};
function call(method, recruiter, account = recruiter, origin = site, config = env) {
  return onRequest({data:{recruiter},env:config,request:new Request(site+'/api/screening',{
    method,headers:{Origin:origin,'X-TalentLens-Account':account,'Content-Type':'application/json'},
    body:method==='PUT'?JSON.stringify(snapshot):undefined
  })});
}
test('screening endpoint checks identity, origin and configuration',async()=>{
  assert.equal((await call('GET',null)).status,401);
  assert.equal((await call('GET','amy','bob')).status,409);
  assert.equal((await call('DELETE','amy','amy','https://other.example')).status,403);
  assert.deepEqual(await (await call('GET','amy','amy',site,{})).json(),{configured:false});
});
test('upsert, fetch and delete are scoped to the verified username',async t=>{
  const rows = new Map();
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(options.redirect,'manual');
    assert.equal(options.headers.apikey,env.SUPABASE_SECRET_KEY);
    if(options.method==='POST'){
      const row=JSON.parse(options.body);
      rows.set(row.recruiter,row);
      return new Response(null,{status:201});
    }
    const user=url.searchParams.get('recruiter').replace(/^eq\./,'');
    if(options.method==='DELETE') rows.delete(user);
    return Response.json(rows.has(user)?[rows.get(user)]:[]);
  });
  assert.equal((await call('PUT','amy')).status,200);
  assert.equal((await (await call('GET','bob')).json()).snapshot,null);
  await call('DELETE','bob');
  assert.deepEqual((await (await call('GET','amy')).json()).snapshot,snapshot);
  await call('DELETE','amy');
  assert.equal(rows.size,0);
});
