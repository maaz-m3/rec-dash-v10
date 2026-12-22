import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { randomBytes, createHash } from 'node:crypto';
import { onRequest } from '../functions/_middleware.js';

test('Pages protects assets and API, checks passwords and revokes access', async () => {
  const origin = 'https://ats.example';
  const password = randomBytes(24).toString('base64url');
  const hash = createHash('sha256').update(password).digest('hex');
  const env = { ATS_SESSION_KEY: randomBytes(32).toString('hex') };
  const call = (path, cookie = '', body) => onRequest({
    request: new Request(origin + path, { headers: {origin, cookie}, method: body ? 'POST' : 'GET', body }),
    env, next: async () => new Response('protected')
  });
  assert.equal((await call('/')).status, 503);
  env.ATS_USERS = JSON.stringify({test:hash});
  assert.equal((await call('/js/app.js')).headers.get('Location'), '/login');
  assert.equal((await call('/api/analyze')).status, 401);
  assert.equal((await call('/login')).status, 200);
  const login = password => call('/login', '', new URLSearchParams({user:'test', password}));
  assert.equal((await login('wrong')).status, 401);
  const cookie = (await login(password)).headers.get('Set-Cookie').split(';')[0];
  assert.equal(await (await call('/', cookie)).text(), 'protected');
  assert.equal((await call('/api/analyze', cookie.replace(/:\d+:/, ':9999999999:'))).status, 401);
  assert.match((await call('/logout', cookie, 'logout')).headers.get('Set-Cookie'), /Max-Age=0/);
  env.ATS_USERS = JSON.stringify({other:hash});
  assert.equal((await call('/api/analyze', cookie)).status, 401);
});

test('candidate estimates use the first completed bachelor’s and preserve stated age', () => {
  const context = vm.createContext({state:{}, headNorm:s=>s.toLowerCase(), cleanLine:s=>s,
    EXP_HEAD_RE:/^experience$/, END_HEAD_RE:/^skills$/, CERT_RE:/certified/, extractWorkHistory:()=>[]});
  for (const file of ['08-age-history-v2','11-cv-parser-v2'])
    vm.runInContext(readFileSync('js/'+file+'.js','utf8'), context);
  const age = lines => context.extractAge('Age: 40', {}, context.extractEducationRecords('Education\n'+lines, []));
  for (const degree of ['BBA 2016','BA 2016','BSc 2012–2016','LLB\n2016','MBA 2020\nBA 2016','BA 2020\nBBA 2016']) {
    assert.equal(age(degree).presumed?.age, 32, degree);
    assert.equal(age(degree).age, 40);
  }
  for (const degree of ['MBA 2016','BBA','BBA expected 2027','BA 2023–Present'])
    assert.equal(age(degree).presumed, undefined, degree);
  const source = context.extractAgeSources('', context.extractEducationRecords('Education\nBBA 2016', []));
  assert.equal(context.deriveAge(source, 25, new Date('2030-01-01')).presumed.age, 32);
});

test('workspace brand is validated and client sessions are isolated', async () => {
  const origin = 'https://client.example';
  const password = randomBytes(24).toString('hex');
  const hash = createHash('sha256').update(password).digest('hex');
  const env = {ATS_CLIENT_ID:'east', ATS_BRAND:'East Board',
    ATS_USERS:JSON.stringify({test:hash}),ATS_SESSION_KEY:randomBytes(32).toString('hex')};
  const data = {};
  const call = (path, cookie='', body) => onRequest({env,data,
    request:new Request(origin+path,{headers:{origin,cookie},method:body?'POST':'GET',body}),
    next:async()=>new Response('ok')});
  assert.match(await (await call('/login')).text(),/East Board/);
  const login = await call('/login','',new URLSearchParams({user:'test',password}));
  const cookie = login.headers.get('Set-Cookie').split(';')[0];
  assert.equal((await (await call('/api/account',cookie)).json()).owner,'east:test');
  await call('/api/screening',cookie);
  assert.equal(data.recruiter,'east:test');
  env.ATS_CLIENT_ID='west';
  assert.equal((await call('/api/screening',cookie)).status,401);
  env.ATS_BRAND='<script>';
  assert.equal((await call('/login')).status,503);
});
