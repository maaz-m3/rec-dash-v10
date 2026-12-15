import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes } from 'node:crypto';
import { onRequest } from '../functions/_middleware.js';

test('password changes persist, isolate users and revoke sessions', async () => {
  const sql = new DatabaseSync(':memory:');
  const db = {prepare(query) {
    const statement = sql.prepare(query);
    let values = [];
    return {
      bind(...args) { values = args; return this; },
      first: () => statement.get(...values),
      run: () => ({meta:statement.run(...values)})
    };
  }};
  const hash = value => createHash('sha256').update(value).digest('hex');
  const initial = randomBytes(24).toString('hex'), other = randomBytes(24).toString('hex');
  const env = {ATS_USERS:JSON.stringify({maaz:hash(initial),ali:hash(other)}), ATS_SESSION_KEY:randomBytes(32).toString('hex')};
  const origin = 'https://ats.example';
  function call(path, cookie = '', body, from = origin) {
    const headers = {origin:from, cookie};
    if (typeof body === 'string') headers['Content-Type'] = 'application/json';
    return onRequest({env,request:new Request(origin + path,{method:body?'POST':'GET',headers,body})});
  }
  const login = (password,user='maaz') => call('/login','',new URLSearchParams({user,password}));
  const cookie = (await login(initial)).headers.get('Set-Cookie').split(';')[0];
  const me = () => call('/api/account',cookie);
  assert.deepEqual(await (await me()).json(),{username:'maaz',canChange:false});
  const path = '/api/account/password';
  const password = randomBytes(20).toString('hex');
  const body = JSON.stringify({current:initial,password});
  assert.equal((await call(path,cookie,body)).status,503);
  env.ATS_ACCOUNTS = db;
  assert.equal((await (await me()).json()).canChange,true);
  assert.equal((await call(path,'',body)).status,401);
  assert.equal((await call(path,cookie,body,'https://other.example')).status,403);
  assert.equal((await call(path,cookie,JSON.stringify({current:'incorrect',password}))).status,403);
  assert.equal((await call(path,cookie,body)).status,204);
  assert.equal((await me()).status,401);
  assert.equal((await login(initial)).status,401);
  assert.equal((await login(password)).status,303);
  assert.equal((await login(other,'ali')).status,303);
  env.ATS_USERS = JSON.stringify({maaz:hash(other)});
  assert.equal((await login(password)).status,401);
  assert.equal((await login(other)).status,303);
  sql.close();
});
