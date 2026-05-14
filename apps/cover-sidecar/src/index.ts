import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { ComposeCoverRequestSchema } from '@aqp/shared';
import { composeCover } from './compose';

const app = new Hono();

app.get('/', (c) => c.json({ service: 'AQP Cover Sidecar', version: '0.1.0' }));

app.post('/compose-cover', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = ComposeCoverRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.flatten() }, 400);
  }

  try {
    const png = await composeCover(parsed.data);
    return new Response(png.buffer as ArrayBuffer, {
      headers: {
        'Content-Type': 'image/png',
        'Content-Length': String(png.byteLength),
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('compose-cover error:', msg);
    return c.json({ error: msg }, 500);
  }
});

const port = parseInt(process.env['PORT'] ?? '3001', 10);
serve({ fetch: app.fetch, port }, () => {
  console.log(`Cover sidecar listening on :${port}`);
});
