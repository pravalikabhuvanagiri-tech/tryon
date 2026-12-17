import { randomUUID } from 'node:crypto';

// Creates an ikawn live try-on session. The API key stays on the server; the
// browser SDK receives the session response unchanged (it reads the credentials itself).
const API = 'https://api.ikawn.com/v1/sessions';

// Tiny per-IP limiter so one visitor cannot drain your credits.
// In production use a shared store (Redis/Upstash) because serverless instances don't share memory.
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 6;
}

const err = (status, code, message, extra = {}) =>
  Response.json({ error: { code, message } }, { status, headers: { 'Cache-Control': 'no-store', ...extra } });

export async function POST(req) {
  if (!process.env.TRYON_API_KEY) return err(500, 'not_configured', 'TRYON_API_KEY is not set. Add it to .env.local (local) or to the service Variables (hosting).');
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local';
  if (limited(ip)) return err(429, 'rate_limited', 'Too many try-on starts. Please wait a minute.', { 'Retry-After': '60' });

  const body = await req.json().catch(() => ({}));
  const idem = req.headers.get('idempotency-key');
  const key = idem && /^[A-Za-z0-9_-]{8,128}$/.test(idem) ? idem : randomUUID();

  const r = await fetch(API, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.TRYON_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': key },
    // only the documented, safe fields are forwarded
    body: JSON.stringify({ capability: 'tryon', queue: body.queue !== false }),
    cache: 'no-store',
  });
  const text = await r.text();
  let json; try { json = JSON.parse(text); } catch { return err(502, 'bad_gateway', 'Unexpected reply from the try-on service.'); }
  if (!r.ok) {
    const code = json?.error?.code;
    const msg =
      r.status === 402 ? 'The try-on service is out of credits. Please top up your ikawn account.' :
      r.status === 401 ? 'The try-on API key was rejected. Check the TRYON_API_KEY value.' :
      r.status === 429 ? 'The try-on service is busy. Please try again shortly.' :
      json?.error?.message || `Try-on service error (${r.status}).`;
    return err(r.status, code || 'upstream_error', msg, r.headers.get('retry-after') ? { 'Retry-After': r.headers.get('retry-after') } : {});
  }
  return Response.json(json, { status: r.status, headers: { 'Cache-Control': 'no-store' } });
}
