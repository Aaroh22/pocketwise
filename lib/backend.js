export function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}
export async function body(req) {
  if (req.body) {
    const v = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    if (JSON.stringify(v).length > 12000) throw Error('Request too large.');
    return v;
  }
  let s = '';
  for await (const c of req) {
    s += c;
    if (s.length > 12000) throw Error('Request too large.');
  }
  return JSON.parse(s || '{}');
}
export function configured() {
  const { SUPABASE_URL: url, SUPABASE_ANON_KEY: key } = process.env;
  if (!url || !key || key.startsWith('sb_secret_')) return false;
  // Legacy Supabase JWTs can contain a privileged server role.
  try {
    if (key.startsWith('eyJ') && JSON.parse(Buffer.from(key.split('.')[1], 'base64url')).role !== 'anon')
      return false;
    const origin = new URL(url);
    return (
      (origin.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(origin.hostname)) &&
      !origin.username &&
      !origin.password
    );
  } catch {
    return false;
  }
}
export async function auth(req) {
  if (!configured())
    throw Object.assign(Error('Cloud storage is not configured. Use demo mode or follow README setup.'), {
      status: 503,
    });
  const token = req.headers.authorization;
  if (!token?.startsWith('Bearer '))
    throw Object.assign(Error('Sign in to continue.'), {
      status: 401,
    });
  const r = await fetch(`${process.env.SUPABASE_URL.replace(/\/+$/, '')}/auth/v1/user`, {
    headers: {
      apikey: process.env.SUPABASE_ANON_KEY,
      Authorization: token,
    },
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok)
    throw Object.assign(Error('Session expired. Please sign in again.'), {
      status: 401,
    });
  return {
    user: await r.json(),
    token,
  };
}
export async function db(path, token, method = 'GET', data) {
  const r = await fetch(`${process.env.SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: process.env.SUPABASE_ANON_KEY,
      Authorization: token,
      'Content-Type': 'application/json',
      Prefer: 'return=representation,resolution=merge-duplicates',
    },
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok)
    throw Object.assign(Error('Database request failed. Check the SQL setup and try again.'), {
      status: 502,
    });
  return r.status === 204 ? null : r.json();
}
export function fail(res, e) {
  send(res, e.status || 400, {
    error: e.message || 'Request failed.',
  });
}
