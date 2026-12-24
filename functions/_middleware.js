const policy = "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'";
const bytes = s => new TextEncoder().encode(s);
const cookie = '__Host-talentlens';
const lifetime = 8 * 3600;

function reply(body, status, headers = {}) {
  return new Response(body, { status, headers: {
    'Cache-Control': 'private, no-store',
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': policy,
    ...headers
  } });
}

function login(failed = false, brand = '') {
  const nonce = crypto.randomUUID();
  return reply(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" type="image/svg+xml" sizes="any" href="/favicon.svg">
<title>Sign in · ${brand || 'PwC TalentLens'}</title>
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;min-height:100svh;display:grid;place-items:center;
  color:#22201f;background:radial-gradient(ellipse at 76% 50%,#ffe3cf,transparent 48%),linear-gradient(120deg,#faf9f7,#fff8f0 62%,#ffd6b9);
  font:14px/1.45 "Segoe UI",Arial,sans-serif;isolation:isolate}
.art{position:fixed;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none}
main{display:grid;grid-template-columns:minmax(0,1fr) minmax(350px,386px);align-items:center;
  width:min(90%,1080px);padding:48px 0;gap:clamp(42px,8vw,128px)}
header{display:flex;align-items:center;justify-content:center;gap:.44em;
  font-size:clamp(34px,4.15vw,60px);line-height:1.1;white-space:nowrap}
header svg{width:2.34em;height:auto;flex:none}
.word{position:relative;padding-left:.44em;border-left:1px solid #29231e42;font-weight:700;letter-spacing:-.059em}
.word b{font-weight:400;letter-spacing:-.062em;color:#bc3900}
.word::after{content:"";position:absolute;left:.5em;right:0;bottom:-.14em;height:3px;
  background:linear-gradient(90deg,#ffb600,#fd5108);transform:scaleX(0);transform-origin:left}
form{position:relative;min-width:0;padding:32px 32px 34px;border-radius:26px;
  border:1px solid #ffffffd9;background:linear-gradient(135deg,#ffffffed,#fffaf4db);
  box-shadow:inset 1px 1px 2px #fff,inset -1px -1px 2px #ffffffad,0 26px 70px -26px #873c1940,0 5px 12px #86350a09}
@supports ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){
  form{background:linear-gradient(130deg,#ffffffb8,#fffaf480 56%,#ffffffa8);
    -webkit-backdrop-filter:blur(26px) saturate(120%);backdrop-filter:blur(26px) saturate(120%)}
}
h1{font-size:25px;font-weight:650;line-height:1.25;letter-spacing:-.04em;margin:0}
.fields{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;margin:22px 0 16px}
label{font-size:13px;font-weight:600}
.box{display:flex;align-items:center;gap:9px;padding-left:13px;margin-top:6px;height:45px;
  border:1px solid #57362130;border-radius:10px;background:#ffffffba;color:#66615e}
.box:focus-within{background:#fffffff5;border-color:#d04a02;box-shadow:0 0 0 3px #fd51081a;color:#ae3500}
.box svg{width:17px;height:17px;flex:none}
input,button{color:inherit;font:inherit}
input:not([type=checkbox]){min-width:0;flex:1;height:100%;background:none;padding:0 8px 0 0;color:#211e1d;outline:none;border:none;border-radius:9px}
input::placeholder{color:#726c69}
button,summary,.options label,input[type=checkbox]{cursor:pointer}
button{border:0;display:flex;align-items:center;justify-content:center}
#show{width:42px;height:42px;background:none;border-radius:9px}
#show:hover,#show[aria-pressed=true]{color:#ac3500;background:#ffefe3}
.options{display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap;font-size:12px}
.options label{display:flex;align-items:center;gap:7px;font-size:inherit;font-weight:400}
input[type=checkbox]{margin:0;width:15px;height:15px;accent-color:#252322}
summary{list-style:none;color:#902c00;font-weight:600}
summary::-webkit-details-marker{display:none}
summary:hover{text-decoration:underline}
details[open]{width:100%}
details p,[role=alert]{padding:10px 12px;background:#fff9f4;border-radius:9px;color:#782900;margin:10px 0 0;font-size:13px}
.submit{width:100%;height:45px;gap:10px;margin-top:22px;border-radius:10px;font-weight:650;
  background:linear-gradient(#ff702c,#fd5108);color:#19120e;box-shadow:inset 0 1px 0 #ffffff55,0 2px 0 #bd3900,0 7px 16px #d54b0021}
.submit:hover{background:#ff702c;box-shadow:0 3px 0 #bd3900,0 9px 20px #d54b0030}
.submit:active{box-shadow:inset 0 2px 4px #a735003d}
:focus-visible{outline:2px solid #282421;outline-offset:3px}
@keyframes settle{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
@keyframes tide{from{transform:translate(0,1.8%)}to{transform:translate(-2.5%,-3%)}}
@media(prefers-reduced-motion:no-preference){
  header{animation:settle .55s ease-out backwards}
  form{animation:settle .56s .09s ease-out backwards}
  .art g{animation:tide 7s ease-in-out infinite alternate}
  header svg,.word,.word::after,.submit,.submit svg,.box{transition:transform .26s ease,box-shadow .2s,border-color .2s}
  header:hover svg{transform:translateX(-3px)}
  header:hover .word{transform:translateX(3px)}
  header:hover .word::after{transform:scaleX(1)}
  .submit:hover{transform:translateY(-1px)}
  .submit:hover svg{transform:translateX(4px)}
  .submit:active{transform:translateY(2px)}
}
@media(max-width:820px){
  main{grid-template-columns:minmax(0,386px);justify-content:center;gap:38px;padding:36px 0;width:calc(100% - 32px)}
  header{font-size:clamp(27px,8.6vw,39px)}
  form{padding:28px clamp(20px,6vw,32px) 30px;border-radius:22px}
  input:not([type=checkbox]){font-size:16px}
  input::placeholder{font-size:14px}
}
</style>
</head>
<body>
<svg class="art" aria-hidden="true" viewBox="0 0 1440 900" preserveAspectRatio="none">
<defs>
  <linearGradient id="amber" x1="0" y1="1" x2="1" y2="0">
    <stop stop-color="#ffbc66" stop-opacity=".18"/><stop offset=".56" stop-color="#ffba64"/>
    <stop offset=".85" stop-color="#ff6817"/><stop offset="1" stop-color="#ffd5b0"/>
  </linearGradient>
  <linearGradient id="flame" x1="0" y1=".3" x2=".62" y2="1">
    <stop stop-color="#fff6e6"/><stop offset=".42" stop-color="#ff8f42"/><stop offset=".72" stop-color="#fd5108"/><stop offset="1" stop-color="#cf3500"/>
  </linearGradient>
  <linearGradient id="light" x1="0" y1="0" x2=".35" y2="1">
    <stop stop-color="white" stop-opacity=".87"/><stop offset="1" stop-color="#ffb600" stop-opacity=".05"/>
  </linearGradient>
</defs>
<g>
  <path d="M-60 780 C360 540 690 1090 1110 520 S1450 180 1550 90 V980 H-60Z" fill="url(#amber)"/>
  <path d="M-60 740 C340 515 740 1130 1210 470 Q1400 210 1550 230 V980 H-60Z" fill="url(#light)" stroke="white" stroke-opacity=".75"/>
  <path d="M-60 860 C320 515 800 1150 1230 540 Q1420 285 1550 310 V980 H-60Z" fill="url(#flame)"/>
  <path d="M-60 905 C400 600 760 1160 1270 605 Q1430 425 1550 420 V980 H-60Z" fill="url(#light)" opacity=".52"/>
</g>
</svg>
<main>
<header>
${brand ? '<span class="word">'+brand+'</span>' : `<svg role="img" aria-label="PwC" width="80" height="40" viewBox="50 301 980 478">
<path fill="#fd5108" d="M521 424l38-61h217l-37 61zM778 361l36-60h216l-36 60z"/>
<path fill-rule="evenodd" d="M50 506l80-26h19v31q37-29 69-29c48 0 77 44 77 100 0 67-44 105-120 105l-26-1v68l34 7v18H54v-18l29-7V524H50ZM150 526v139c51 5 77-23 77-76 0-54-30-76-77-63ZM304 504l71-19h29v132l82-132h47v155l51-69v-79c21-22 63-12 63 24 0 19-12 35-36 65l-84 107h-56V565l-78 123h-49V526l-40-3ZM846 632v35c-26 16-56 25-88 25-66 0-109-37-109-103 0-67 51-108 119-108 42 0 78 19 78 49 0 36-35 45-69 27v-55c-35 4-54 28-54 72 0 78 54 103 123 58Z"/>
</svg><span class="word">Talent<b>Lens</b></span>
`}</header>
<form method="post" action="/login">
<h1>Sign in</h1>

${failed ? '<p role="alert">Incorrect username or password. Please try again.</p>' : ''}
<div class="fields">
<div><label for="user">Username</label>
<div class="box">
<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 6 0 0 1 16 0v2"/></svg>
<input id="user" name="user" autocomplete="username" autocapitalize="none" spellcheck="false" required maxlength="64" placeholder="Enter your username">
</div></div>
<div><label for="password">Password</label>
<div class="box">
<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="4" y="10" width="16" height="12" rx="3"/><path d="M7 10V7a5 5 0 0 1 10 0v3M12 14v4"/></svg>
<input id="password" type="password" name="password" autocomplete="current-password" required placeholder="Enter your password">
<button id="show" type="button" aria-label="Show password" aria-pressed="false">
<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M2 12Q12 -4 22 12Q12 28 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>
</button></div></div>
</div>
<div class="options">
<label><input type="checkbox" name="remember">Remember Me</label>
<details><summary>Forgot password?</summary><p>Contact your TalentLens administrator for a new password. Your old password will stop working after the reset.</p></details>
</div>
<button class="submit">Sign in <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg></button>

</form>
</main>

<script nonce="${nonce}">
// Invitation links carry only a username in the browser fragment.
const invited = new URLSearchParams(location.hash.slice(1)).get('user');
if (invited && /^[\\w.-]{1,64}$/.test(invited)) {
  document.getElementById('user').value = invited;
  document.getElementById('password').focus();
  history.replaceState(null, '', location.pathname);
}
const toggle = document.getElementById('show');
const password = document.getElementById('password');
toggle.onclick = () => {
  const show = password.type === 'password';
  password.type = show ? 'text' : 'password';
  toggle.setAttribute('aria-pressed', String(show));
};
</script>
</body></html>`, failed ? 401 : 200, {
    'Content-Security-Policy': `${policy}; img-src 'self'; script-src 'nonce-${nonce}'`
  });
}

function redirect(location, token = '', remember = false) {
  return reply(null, 303, { Location: location,
    'Set-Cookie': `${cookie}=${token}; Path=/; Secure; HttpOnly; SameSite=Lax${token && !remember ? '' : '; Max-Age=' + (token ? lifetime : 0)}` });
}

// Keep generated invite hashes in ATS_USERS. Rotating an invite resets that account.
const json = (data, status = 200) => reply(JSON.stringify(data), status, {
  'Content-Type': 'application/json; charset=utf-8'
});
const hex = data => Array.from(new Uint8Array(data), n => n.toString(16).padStart(2, '0')).join('');

async function credential(db, name, invite) {
  const initial = { hash: invite, salt: '', version: 0 };
  if (!db) return initial;
  const seed = hex(await crypto.subtle.digest('SHA-256', bytes(invite)));
  const select = () => db.prepare('SELECT seed, salt, hash, version FROM tl_passwords WHERE username = ?').bind(name).first();
  let row;
  try { row = await select(); }
  catch (error) {
    if (!/no such table: (?:main\.)?tl_passwords/i.test(error.message)) throw error;
    await db.prepare('CREATE TABLE IF NOT EXISTS tl_passwords (username TEXT PRIMARY KEY, seed TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL, version INTEGER NOT NULL)').run();
    row = await select();
  }
  return row && row.seed === seed ? row : { ...initial, seed, version: row?.version || 0 };
}

async function passwordDigest(password, salt) {
  if (!salt) return hex(await crypto.subtle.digest('SHA-256', bytes(password)));
  const material = await crypto.subtle.importKey('raw', bytes(password), 'PBKDF2', false, ['deriveBits']);
  // Each derivation stays within Workers' per-call PBKDF2 iteration limit.
  const parts = [];
  for (let i = 0; i < 6; i++) {
    parts.push(hex(await crypto.subtle.deriveBits({
      name: 'PBKDF2', salt: bytes(salt + ':' + i), iterations: 100000, hash: 'SHA-256'
    }, material, 256)));
  }
  return hex(await crypto.subtle.digest('SHA-256', bytes(parts.join(''))));
}

async function matches(password, record) {
  const actual = await passwordDigest(password, record.salt);
  let diff = actual.length ^ record.hash.length;
  for (let i = 0; i < actual.length; i++) diff |= actual.charCodeAt(i) ^ record.hash.charCodeAt(i);
  return diff === 0;
}

async function changePassword(request, db, name, record) {
  if (request.method !== 'POST') return json({ error: 'POST required.' }, 405);
  if (request.headers.get('Origin') !== new URL(request.url).origin) return json({ error: 'Forbidden.' }, 403);
  if (!db) return json({ error: 'Ask your administrator to enable password changes.' }, 503);
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json' ||
      Number(request.headers.get('Content-Length')) > 4096) return json({ error: 'Invalid request.' }, 400);
  const data = await request.json().catch(() => null);
  const current = data?.current, password = data?.password;
  if (typeof current !== 'string' || typeof password !== 'string' || password.trim().length < 15 ||
      password.length > 128 || password === current) {
    return json({ error: 'Choose a different password with 15 to 128 characters.' }, 400);
  }
  if (!await matches(current, record)) return json({ error: 'Current password is incorrect.' }, 403);
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await passwordDigest(password, salt);
  const saved = await db.prepare(`INSERT INTO tl_passwords (username, seed, salt, hash, version)
    VALUES (?, ?, ?, ?, 1) ON CONFLICT(username) DO UPDATE SET
    seed = excluded.seed, salt = excluded.salt, hash = excluded.hash, version = version + 1
    WHERE version = ?`).bind(name, record.seed, salt, hash, record.version).run();
  if (!saved.meta.changes) return json({ error: 'Account updated elsewhere. Sign in again.' }, 409);
  return reply(null, 204, { 'Set-Cookie': cookie + '=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0' });
}

export async function onRequest({ request, env, next, data }) {
  const url = new URL(request.url);
  const client = env.ATS_CLIENT_ID || '';
  const brand = env.ATS_BRAND || '';
  if ((client && !/^[a-zA-Z0-9_-]{1,40}$/.test(client)) ||
      (brand && !brand.trim()) || (brand && !/^[\p{L}\p{N} ._-]{1,32}$/u.test(brand))) return reply('Invalid workspace configuration',503);
  if (brand && url.pathname === '/favicon.svg') return reply(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7"/><text x="16" y="24" text-anchor="middle" fill="white" font-size="22">'+brand.trim()[0]+'</text></svg>',
    200,{'Content-Type':'image/svg+xml'});
  if (url.pathname === '/favicon.svg' && ['GET','HEAD'].includes(request.method)) return next();
  if (url.pathname === '/api/hiring' && url.searchParams.has('apply') && env.ATS_PUBLIC_APPLY === 'true') {
    data.publicApply = true;
    return next();
  }
  const post = request.method === 'POST';
  if (url.pathname === '/login' || url.pathname === '/logout') {
    if (post && request.headers.get('Origin') !== url.origin) return reply('Forbidden', 403);
    if (url.pathname === '/logout') return post ? redirect('/login') : reply('POST required', 405);
    if (!post) return login(false,brand);
  }

  let users;
  try { users = JSON.parse(env.ATS_USERS); } catch {}
  if (!users || typeof users !== 'object' || Array.isArray(users) || !Object.keys(users).length ||
      !Object.entries(users).every(([name, hash]) => /^[\w.-]{1,64}$/.test(name) && typeof hash === 'string' && /^[a-f0-9]{64}$/.test(hash)) ||
      !(env.ATS_SESSION_KEY?.length >= 32)) return reply('Sign-in is not configured.', 503);

  const now = Math.floor(Date.now() / 1000);
  const key = await crypto.subtle.importKey('raw', bytes(env.ATS_SESSION_KEY), {name:'HMAC', hash:'SHA-256'}, false, ['sign','verify']);
  // Bind sessions to the current credential so rotation invalidates old cookies.
  const db = env.ATS_ACCOUNTS;
  const payload = (name, expiry, record) => bytes(JSON.stringify([name, expiry, record.hash, ...(client ? [client] : []), ...(env.ATS_TEAM ? [env.ATS_TEAM] : [])]));
  if (url.pathname === '/login') {
    if (!request.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded') ||
        Number(request.headers.get('Content-Length')) > 2048) return reply('Invalid form', 400);
    const form = new URLSearchParams(await request.text());
    const name = form.get('user'), password = form.get('password');
    if (!name || !password || !Object.hasOwn(users, name)) return login(true,brand);
    const record = await credential(db, name, users[name]);
    if (!await matches(password, record)) return login(true,brand);
    const expiry = String(now + lifetime);
    const mac = await crypto.subtle.sign('HMAC', key, payload(name, expiry, record));
    return redirect('/', [name, expiry, btoa(String.fromCharCode(...new Uint8Array(mac)))].join(':'), form.has('remember'));
  }

  const match = request.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-talentlens=([\w.-]{1,64}):(\d{10}):([A-Za-z0-9+/]{43}=)(?:;|$)/);
  if (match) {
    const [, name, expiry, signature] = match;
    if (Number(expiry) > now && Object.hasOwn(users, name)) {
      const record = await credential(db, name, users[name]);
      if (!(
        await crypto.subtle.verify('HMAC', key, Uint8Array.from(atob(signature), c => c.charCodeAt(0)), payload(name, expiry, record)))) {
        return url.pathname.startsWith('/api/') ? json({error: 'Sign in again.'}, 401) : redirect('/login');
      }
      let member;
      try {
        const team = JSON.parse(env.ATS_TEAM || '{}');
        member = Object.hasOwn(team,name) ? team[name] : {role:Object.keys(users).length===1?'admin':'recruiter'};
        if (env.ATS_TEAM && !Object.hasOwn(team,name)) return reply('Account has no workspace assignment',403);
      } catch { return reply('Invalid ATS_TEAM',503); }
      if (!['admin','manager','recruiter','interviewer','client','viewer'].includes(member?.role) ||
          (member.role==='client'&&!member.client)) return reply('Invalid role',403);
      const staff = {name,role:member.role,client:member.client||''};
      if (data) data.staff=staff;
      const owner = client ? client + ':' + name : name;
      if (url.pathname === '/api/account') return json({username: name, canChange: !!db, ...(env.ATS_TEAM ? {staff} : {}),
        ...(client || brand ? {owner,brand} : {})});
      if (url.pathname === '/api/account/password') return changePassword(request, db, name, record);
      if (url.pathname.startsWith('/api/') && url.pathname!=='/api/hiring' &&
          ['viewer','client','interviewer'].includes(staff.role)) return reply('Forbidden',403);
      if (data) data.recruiter = owner;
      const upstream = await next();
      const response = new Response(upstream.body, upstream);
      response.headers.set('Cache-Control', 'private, no-store');
      return response;
    }
  }
  if (url.pathname.startsWith('/api/')) return reply('Authentication required', 401);
  return redirect('/login');
}
