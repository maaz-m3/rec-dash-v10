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

function login(failed = false) {
  const nonce = crypto.randomUUID();
  return reply(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sign in · PwC TalentLens</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#f7f7f8;color:#19191c;font:16px/1.5 "Segoe UI",Arial,sans-serif;min-height:100svh;display:grid;grid-template-rows:auto 1fr;isolation:isolate}
header{display:flex;align-items:center;gap:18px;margin:32px 4%;font-size:26px;font-weight:700;letter-spacing:-1.1px}
header span{border-left:1px solid #cdcdcf;padding-left:18px;line-height:32px}
main{display:grid;place-items:center;padding:20px 20px max(9vh,60px);min-width:0}
body::before,body::after{content:"";position:fixed;z-index:-1;right:-6vw;bottom:0;width:36vw;height:10vw;background:#fd5108;transform:skewX(-31deg);pointer-events:none}
body::after{bottom:10.5vw;right:23vw;background:#ffd2bc;width:23vw;height:6vw}
@media(min-width:900px){body::after{right:-3vw;bottom:10.5vw;width:26vw;height:7vw;background:#ffb600}}
@media(max-width:650px){body::before{width:48vw}body::after{right:37vw;bottom:0;background:#ffb600;height:5vw}}
@keyframes arrive{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@keyframes reveal{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0)}}
@media(prefers-reduced-motion:no-preference){
 form{animation:arrive .45s ease-out both}
 body::before,body::after{animation:reveal .65s .1s ease-out both}
 body::after{animation-delay:.24s}
 .submit,.submit svg,.box{transition:transform .18s,background-color .18s,box-shadow .18s,border-color .18s}
}
form{background:white;border:1px solid #e3e3e6;border-radius:12px;width:min(100%,490px);padding:46px 48px 48px;min-width:0;box-shadow:0 18px 50px -24px #24222621,0 3px 8px #24222604}
h1{font-size:40px;line-height:1.17;letter-spacing:-1.65px;margin:0 0 10px}
p{margin:0;color:#62626a}
.fields{margin:34px 0 18px;display:grid;gap:20px}
label,summary{font-size:14px;font-weight:600}
.box{display:flex;align-items:center;border:1px solid #ceced3;border-radius:9px;margin-top:7px;padding-left:15px;color:#777780}
.box:focus-within{border-color:#d94700;box-shadow:0 0 0 3px #fd510820}
input,button{font:inherit;color:inherit}
input:not([type=checkbox]){border:0;outline:none;background:transparent;color:#19191c;height:52px;flex:1;min-width:0;padding:0 12px;border-radius:9px}
input::placeholder{color:#797981;font-size:15px}
button,summary{cursor:pointer}
button{border:0;display:flex;align-items:center;justify-content:center}
#show{background:none;width:48px;height:48px}
#show:hover{color:#19191c}
#show[aria-pressed=true] svg{opacity:.55}
.options{display:flex;align-items:baseline;justify-content:space-between;gap:10px;flex-wrap:wrap}
.options label{display:flex;align-items:center;font-weight:400;gap:8px;cursor:pointer}
input[type=checkbox]{width:16px;height:16px;accent-color:#202023;margin:0}
summary{color:#b63800;list-style:none}
summary::-webkit-details-marker{display:none}
summary:hover{text-decoration:underline}
details[open]{width:100%}
details p,[role=alert]{font-size:14px;padding:12px;background:#fff4ed;margin-top:10px;border-radius:8px;color:#803000}
.submit{width:100%;height:54px;gap:12px;margin:32px 0 0;background:#fd5108;color:#111;border-radius:6px;font-weight:700;box-shadow:0 4px 0 #b93900}
.submit:hover{background:#ff692b;transform:translateY(-2px);box-shadow:0 6px 0 #b93900,0 12px 18px #9e330018}
.submit:hover svg{transform:translateX(5px)}
.submit:active{transform:translateY(3px);box-shadow:0 1px 0 #b93900}
:focus-visible{outline:3px solid #2d2d2d;outline-offset:4px}
.box:focus-within input{outline:none}


@media(max-width:550px){
header{margin:24px;font-size:22px;gap:14px}header svg{width:64px}header span{padding-left:14px}
main{padding:10px 14px 32px}form{padding:32px 22px 26px}h1{font-size:33px}
.options label,summary{font-size:13px}.fields{margin-top:26px}
}
</style>
</head>
<body>
<header>
<svg role="img" aria-label="PwC" width="80" height="40" viewBox="50 301 980 478">
<path fill="#fd5108" d="M521 424l38-61h217l-37 61zM778 361l36-60h216l-36 60z"/>
<path fill-rule="evenodd" d="M50 506l80-26h19v31q37-29 69-29c48 0 77 44 77 100 0 67-44 105-120 105l-26-1v68l34 7v18H54v-18l29-7V524H50ZM150 526v139c51 5 77-23 77-76 0-54-30-76-77-63ZM304 504l71-19h29v132l82-132h47v155l51-69v-79c21-22 63-12 63 24 0 19-12 35-36 65l-84 107h-56V565l-78 123h-49V526l-40-3ZM846 632v35c-26 16-56 25-88 25-66 0-109-37-109-103 0-67 51-108 119-108 42 0 78 19 78 49 0 36-35 45-69 27v-55c-35 4-54 28-54 72 0 78 54 103 123 58Z"/>
</svg><span>TalentLens</span>
</header>
<main>
<form method="post" action="/login">
<h1>Sign in</h1>

${failed ? '<p role="alert">Incorrect username or password. Please try again.</p>' : ''}
<div class="fields">
<div><label for="user">Username</label>
<div class="box">
<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 6 0 0 1 16 0v2"/></svg>
<input id="user" name="user" autofocus autocomplete="username" autocapitalize="none" spellcheck="false" required maxlength="64" placeholder="Enter your username">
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
<label><input type="checkbox" name="remember">Remember me for 8 hours</label>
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
    'Content-Security-Policy': `${policy}; script-src 'nonce-${nonce}'`
  });
}

function redirect(location, token = '', remember = false) {
  return reply(null, 303, { Location: location,
    'Set-Cookie': `${cookie}=${token}; Path=/; Secure; HttpOnly; SameSite=Lax${token && !remember ? '' : '; Max-Age=' + (token ? lifetime : 0)}` });
}

export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  const post = request.method === 'POST';
  if (url.pathname === '/login' || url.pathname === '/logout') {
    if (post && request.headers.get('Origin') !== url.origin) return reply('Forbidden', 403);
    if (url.pathname === '/logout') return post ? redirect('/login') : reply('POST required', 405);
    if (!post) return login();
  }

  let users;
  try { users = JSON.parse(env.ATS_USERS); } catch {}
  if (!users || typeof users !== 'object' || Array.isArray(users) || !Object.keys(users).length ||
      !Object.entries(users).every(([name, hash]) => /^[\w.-]{1,64}$/.test(name) && typeof hash === 'string' && /^[a-f0-9]{64}$/.test(hash)) ||
      !(env.ATS_SESSION_KEY?.length >= 32)) return reply('Sign-in is not configured.', 503);

  const now = Math.floor(Date.now() / 1000);
  const key = await crypto.subtle.importKey('raw', bytes(env.ATS_SESSION_KEY), {name:'HMAC', hash:'SHA-256'}, false, ['sign','verify']);
  // Bind sessions to the current credential so rotation invalidates old cookies.
  const payload = (name, expiry) => bytes(JSON.stringify([name, expiry, users[name]]));
  if (url.pathname === '/login') {
    if (!request.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded') ||
        Number(request.headers.get('Content-Length')) > 2048) return reply('Invalid form', 400);
    const form = new URLSearchParams(await request.text());
    const name = form.get('user'), password = form.get('password');
    if (!name || !password || !Object.hasOwn(users, name)) return login(true);
    // Only use random 192-bit passwords from scripts/create-user.mjs.
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes(password)));
    const expected = users[name].match(/../g);
    if (digest.reduce((diff, b, i) => diff | (b ^ parseInt(expected[i],16)), 0)) return login(true);
    const expiry = String(now + lifetime);
    const mac = await crypto.subtle.sign('HMAC', key, payload(name, expiry));
    return redirect('/', [name, expiry, btoa(String.fromCharCode(...new Uint8Array(mac)))].join(':'), form.has('remember'));
  }

  const match = request.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-talentlens=([\w.-]{1,64}):(\d{10}):([A-Za-z0-9+/]{43}=)(?:;|$)/);
  if (match) {
    const [, name, expiry, signature] = match;
    if (Number(expiry) > now && Object.hasOwn(users, name) &&
        await crypto.subtle.verify('HMAC', key, Uint8Array.from(atob(signature), c => c.charCodeAt(0)), payload(name, expiry))) {
      const upstream = await next();
      const response = new Response(upstream.body, upstream);
      response.headers.set('Cache-Control', 'private, no-store');
      return response;
    }
  }
  if (url.pathname.startsWith('/api/')) return reply('Authentication required', 401);
  return redirect('/login');
}
