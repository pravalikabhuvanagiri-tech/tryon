import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { PRODUCTS } from '@/lib/catalog';

// ikawn photo try-on. The API key never leaves the server.
const BASE = 'https://platform.ikawn.com/v1/images/try-on';
const auth = () => ({ Authorization: `Bearer ${process.env.TRYON_API_KEY}` });
const bad = (error, status) => Response.json({ error }, { status });
const MAX_B64 = 1.5 * 1024 * 1024 * 1.37; // ~1.5 MiB of image data once base64-encoded

function friendly(status, text) {
  if (status === 429) return 'The try-on service is busy right now. Please try again in a few seconds.';
  if (status === 503) return 'The try-on service is temporarily unavailable. Please try again soon.';
  if (status === 401 || status === 403) return 'The try-on API key was rejected. Check the TRYON_API_KEY value.';
  return `Try-on failed (${status}). ${String(text).slice(0, 200)}`;
}

// Start a job: { personImage: <base64 jpeg>, productId }
export async function POST(req) {
  if (!process.env.TRYON_API_KEY) return bad('TRYON_API_KEY is not set. Add it to .env.local (local) or to the service Variables (hosting).', 500);
  const { personImage, productId } = await req.json().catch(() => ({}));
  const product = PRODUCTS.find((p) => p.id === productId && p.file);
  if (!product) return bad('This item has no try-on photo.', 400);
  if (typeof personImage !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(personImage) || personImage.length > MAX_B64) {
    return bad('Your photo is missing or too large. Please try again.', 400);
  }
  // only files from our own catalogue are ever sent as the garment
  const garment = (await readFile(path.join(process.cwd(), 'public', 'products', product.file))).toString('base64');

  const r = await fetch(BASE, {
    method: 'POST',
    headers: { ...auth(), 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
    body: JSON.stringify({ person_image: personImage, product_image: garment, category: 'clothing', resolution: '720p',
      prompt: "Keep the person from person_image exactly as they are: the same face, hair, skin tone, body shape, pose, camera framing and background. Change only their clothing so they wear the garment shown in product_image. Do not use any face, body or pose from the product image." }),
  });
  const text = await r.text();
  if (!r.ok) return bad(friendly(r.status, text), r.status === 429 ? 429 : 502);
  let job; try { job = JSON.parse(text); } catch { return bad('Unexpected reply from the try-on service.', 502); }
  const id = job.id ?? job.job?.id;
  if (!id) return bad('Unexpected reply from the try-on service.', 502);
  return Response.json({ id });
}

// Poll a job: ?id=...   Download the result image: ?id=...&image=1
export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id') || '';
  if (!/^[A-Za-z0-9._:-]{1,128}$/.test(id)) return bad('Bad job id', 400);
  const url = `${BASE}/${encodeURIComponent(id)}`;

  if (searchParams.get('image')) {
    const r = await fetch(`${url}/image`, { headers: auth() });
    if (!r.ok) return bad(friendly(r.status, await r.text()), 502);
    return new Response(r.body, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' } });
  }
  const r = await fetch(url, { headers: auth() });
  const text = await r.text();
  if (!r.ok) return bad(friendly(r.status, text), 502);
  let job; try { job = JSON.parse(text); } catch { return bad('Unexpected reply from the try-on service.', 502); }
  const j = job.job ?? job;
  return Response.json({ status: j.status, error: j.error ? String(j.error.message ?? j.error) : undefined });
}
