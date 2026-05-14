import type { ComposeCoverRequest } from '@aqp/shared';

export interface CoverResult {
  png: Uint8Array;
  fromCache: boolean;
}

export async function composeCover(
  req: ComposeCoverRequest,
  sidecarUrl: string,
  r2Bucket: R2Bucket,
): Promise<CoverResult> {
  const cacheKey = await makeCacheKey(req);
  const r2Key = `covers/${cacheKey}.png`;

  const cached = await r2Bucket.get(r2Key);
  if (cached) {
    const buf = await cached.arrayBuffer();
    return { png: new Uint8Array(buf), fromCache: true };
  }

  const res = await fetch(`${sidecarUrl}/compose-cover`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });

  if (!res.ok) {
    throw new Error(`Cover sidecar returned ${res.status}: ${await res.text()}`);
  }

  const buf = await res.arrayBuffer();
  const png = new Uint8Array(buf);

  await r2Bucket.put(r2Key, png, {
    httpMetadata: { contentType: 'image/png' },
    customMetadata: { cacheKey, expiresAt: expiryTs() },
  });

  return { png, fromCache: false };
}

async function makeCacheKey(req: ComposeCoverRequest): Promise<string> {
  const raw = `${req.coverImageUrl ?? ''}|${req.title}|${req.publicationName}`;
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  return Array.from(new Uint8Array(buf))
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function expiryTs(): string {
  const d = new Date();
  d.setDate(d.getDate() + 7);
  return d.toISOString();
}
