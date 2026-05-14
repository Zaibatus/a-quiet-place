import type { Context } from 'hono';
import { SendRequestSchema } from '@aqp/shared';
import { jobs, users } from '../db/schema';
import { eq } from 'drizzle-orm';
import type { Env, Variables } from '../types';

export async function handleSend(c: Context<{ Bindings: Env; Variables: Variables }>) {
  const body = await c.req.json().catch(() => null);
  const parsed = SendRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.flatten() }, 400);
  }

  const db = c.get('db');
  const userId = c.get('userId');

  const user = await db.query.users.findFirst({ where: eq(users.id, userId) });
  if (!user?.kindleEmail) {
    return c.json(
      { error: 'E_INVALID_KINDLE_EMAIL', message: 'Set your Kindle email in the extension Options page first.' },
      422,
    );
  }

  const [job] = await db
    .insert(jobs)
    .values({ userId, status: 'queued' })
    .returning({ id: jobs.id });

  if (!job) return c.json({ error: 'Failed to create job' }, 500);

  const queueMsg: { jobId: string; userId: string; url: string; substackSessionCookie?: string } = {
    jobId: job.id,
    userId,
    url: parsed.data.url,
  };
  if (parsed.data.substackSessionCookie) {
    queueMsg.substackSessionCookie = parsed.data.substackSessionCookie;
  }

  await c.env.PIPELINE_QUEUE.send(queueMsg);

  return c.json({ jobId: job.id }, 202);
}
