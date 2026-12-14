const bytes = s => new TextEncoder().encode(s);
const cookie = '__Host-talentlens';
const lifetime = 8 * 3600;

function reply(body, status, headers = {}) {
  return new Response(body, { status, headers: {
    'Cache-Control': 'private, no-store',
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    ...headers
  } });
}

function login(failed = false) {
  return reply(`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sign in · TalentLens</title>
<style>
*{box-sizing:border-box}body{margin:0;display:grid;place-items:center;min-height:100svh;background:#f5f4f1;color:#202c24;font:16px system-ui}
form{width:min(92vw,400px);background:white;padding:clamp(24px,6vw,42px);border-radius:22px;box-shadow:0 12px 50px #23392812}
b{color:#426b4d}h1{margin:32px 0 6px}p{margin:0;color:#626a64;font-size:14px}
label{display:block;margin-top:22px;font-weight:600;font-size:14px}
input,button{width:100%;font:inherit;padding:13px;border:1px solid #ccd4ce;border-radius:9px;margin-top:7px}
button{background:#31583e;color:white;font-weight:bold;cursor:pointer;margin-top:24px}
button:hover{background:#23452e}[role=alert]{color:#ab311b;margin-top:16px}
</style>
<form method="post" action="/login"><b>TalentLens</b><h1>Sign in</h1>
<p>Recruiter workspace · Invited users only</p>
${failed ? '<p role="alert">Incorrect username or password.</p>' : ''}
<label>Username<input name="user" autocomplete="username" required maxlength="64"></label>
<label>Password<input type="password" name="password" autocomplete="current-password" required></label>
<button>Sign in</button></form></html>`, failed ? 401 : 200);
}

function redirect(location, token = '') {
  return reply(null, 303, { Location: location,
    'Set-Cookie': `${cookie}=${token}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${token ? lifetime : 0}` });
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
    return redirect('/', [name, expiry, btoa(String.fromCharCode(...new Uint8Array(mac)))].join(':'));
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
