// Supabase credentials never reach the client. Middleware authenticates the
// cookie and supplies the username on the request context.
const reply = (body, status = 200) => Response.json(body, {
  status, headers: { 'Cache-Control': 'private, no-store' }
});

export async function onRequest({ request, env, data }) {
  const owner = data?.recruiter;
  if (!owner) return reply({error:'Sign in again.'}, 401);
  if (request.headers.get('X-TalentLens-Account') !== owner) return reply({error:'Account changed.'}, 409);
  const method = request.method;
  if (!['GET','PUT','DELETE'].includes(method)) return reply({error:'Method not allowed.'}, 405);
  if (method !== 'GET' && request.headers.get('Origin') !== new URL(request.url).origin)
    return reply({error:'Unexpected origin.'}, 403);
  const key = env.SUPABASE_SECRET_KEY?.trim();
  const base = env.SUPABASE_URL?.trim().replace(/\/$/, '');
  if (!key && !base) return reply({configured:false});
  if (!key || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(base)) return reply({error:'Check Supabase settings.'}, 503);
  const url = new URL(base + '/rest/v1/talentlens_screenings');
  const headers = {apikey:key, 'Content-Type':'application/json'};
  if (!key.startsWith('sb_secret_')) headers.Authorization = 'Bearer ' + key;
  let body;
  if (method === 'PUT') {
    if (!request.headers.get('Content-Type')?.startsWith('application/json')) return reply({error:'JSON required.'},415);
    const max = 8 * 1024 * 1024;
    if (Number(request.headers.get('Content-Length')) > max) return reply({error:'Screening exceeds 8 MiB.'},413);
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength > max) return reply({error:'Screening exceeds 8 MiB.'},413);
    let snapshot;
    try { snapshot = JSON.parse(new TextDecoder().decode(bytes)); } catch {}
    if (snapshot?.version !== 1 || !Array.isArray(snapshot.result?.candidates) ||
        !snapshot.result.candidates.length || !snapshot.result.candidates.every(c=>/^C-[A-Za-z0-9]+$/.test(c?.id)))
      return reply({error:'Invalid screening.'},400);
    headers.Prefer = 'resolution=merge-duplicates,return=minimal';
    body = JSON.stringify({recruiter:owner, snapshot, saved_at:new Date().toISOString()});
  } else {
    url.searchParams.set('recruiter', 'eq.' + owner);
    if (method === 'GET') url.searchParams.set('select', 'snapshot');
  }
  try {
    const response = await fetch(url, {method:method === 'PUT' ? 'POST' : method, headers, body,
      redirect:'manual', signal:AbortSignal.timeout(12000)});
    if (!response.ok) throw Error();
    return reply({configured:true, snapshot:method === 'GET' ? (await response.json())[0]?.snapshot ?? null : null});
  } catch { return reply({error:'Supabase unavailable.'},502); }
}
