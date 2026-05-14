import type { Context } from 'hono';
import { buildEpub } from '../pipeline/epub';
import { deliver, handleResendWebhook } from '../pipeline/deliver';
import { jobs, users, sendEvents } from '../db/schema';
import { eq } from 'drizzle-orm';
import type { Env, Variables } from '../types';

export async function handleOnboardingProbe(c: Context<{ Bindings: Env; Variables: Variables }>) {
  const db = c.get('db');
  const userId = c.get('userId');

  const user = await db.query.users.findFirst({ where: eq(users.id, userId) });
  if (!user?.kindleEmail) {
    return c.json({ error: 'E_INVALID_KINDLE_EMAIL', message: 'Set your Kindle email first.' }, 422);
  }

  // Minimal 1x1 transparent PNG as placeholder cover
  const TINY_PNG = new Uint8Array([
    137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82,
    0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0, 144, 119, 83, 222, 0,
    0, 0, 12, 73, 68, 65, 84, 8, 215, 99, 248, 207, 192, 0, 0, 0,
    2, 0, 1, 226, 33, 188, 51, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
  ]);

  const epub = await buildEpub({
    title: 'Hello from A Quiet Place',
    author: 'A Quiet Place',
    publicationName: 'A Quiet Place',
    publishedAt: new Date().toISOString(),
    canonicalUrl: 'https://aquietplace.app',
    bodyHtml:
      '<h1>Welcome!</h1><p>Your Kindle is now connected to <strong>A Quiet Place</strong>. Tap any Substack article and it will appear here as a real book.</p>',
    coverPng: TINY_PNG,
    titleSlug: 'hello-from-a-quiet-place',
  });

  const [job] = await db
    .insert(jobs)
    .values({ userId, status: 'running' })
    .returning({ id: jobs.id });
  if (!job) return c.json({ error: 'Internal error' }, 500);

  await deliver({
    kindleEmail: user.kindleEmail,
    epub,
    filename: 'hello-from-a-quiet-place.epub',
    canonicalUrl: 'https://aquietplace.app',
    jobId: job.id,
    resendApiKey: c.env.RESEND_API_KEY,
    senderAddress: c.env.SENDER_ADDRESS,
    db,
  });

  await db.update(jobs).set({ status: 'sent', finishedAt: new Date() }).where(eq(jobs.id, job.id));

  return c.json({ ok: true, jobId: job.id });
}

export async function handleResendWebhookRoute(c: Context<{ Bindings: Env; Variables: Variables }>) {
  const db = c.get('db');
  const payload = (await c.req.json()) as Record<string, unknown>;

  // If bounce indicates sender not approved, clear senderApprovedAt
  const type = payload['type'] as string | undefined;
  if (type === 'email.bounced') {
    const bounceReason = JSON.stringify(payload).toLowerCase();
    if (
      bounceReason.includes('approval') ||
      bounceReason.includes('not approved') ||
      bounceReason.includes('approved senders')
    ) {
      const emailId = (payload['data'] as Record<string, unknown> | undefined)?.['email_id'] as
        | string
        | undefined;
      if (emailId) {
        const event = await db.query.sendEvents.findFirst({
          where: eq(sendEvents.providerId, emailId),
        });
        if (event) {
          const job = await db.query.jobs.findFirst({
            where: eq(jobs.id, event.jobId),
          });
          if (job) {
            await db
              .update(users)
              .set({ senderApprovedAt: null })
              .where(eq(users.id, job.userId));
          }
        }
      }
    }
  }

  await handleResendWebhook(payload, db);
  return c.json({ ok: true });
}
