import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { authMiddleware } from './middleware/auth';
import { handleSend } from './routes/send';
import { handleGetJob } from './routes/jobs';
import { handleGetMe, handleUpdateMe } from './routes/me';
import { handleOnboardingProbe, handleResendWebhookRoute } from './routes/onboarding';
import { handleQueueBatch } from './queue/consumer';
import type { Env, Variables } from './types';

const app = new Hono<{ Bindings: Env; Variables: Variables }>();

app.use(
  '*',
  cors({
    origin: (origin) => {
      if (!origin) return '*';
      if (origin.startsWith('chrome-extension://')) return origin;
      if (origin.startsWith('http://localhost')) return origin;
      return null;
    },
    allowMethods: ['GET', 'POST', 'PUT', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  }),
);

app.use('*', logger());

// Resend webhook — no user-auth needed
app.post('/webhooks/resend', async (c) => {
  // Set dummy variables so the handler can use c.get('db')
  // Webhook doesn't go through authMiddleware, so wire db manually
  const { makeDb } = await import('./db/client');
  const db = makeDb(c.env.HYPERDRIVE.connectionString);
  c.set('db', db);
  c.set('userId', '');
  return handleResendWebhookRoute(c);
});

// Authenticated routes
app.use('/v1/*', authMiddleware);
app.post('/v1/send', handleSend);
app.get('/v1/jobs/:id', handleGetJob);
app.get('/v1/me', handleGetMe);
app.put('/v1/me', handleUpdateMe);
app.post('/v1/onboarding/probe', handleOnboardingProbe);

app.get('/', (c) => c.json({ service: 'A Quiet Place API', version: '0.1.0' }));

export default {
  fetch: app.fetch,
  queue: handleQueueBatch,
} satisfies ExportedHandler<Env>;
