import type { Context } from 'hono';
import { jobs, articles } from '../db/schema';
import { eq, and } from 'drizzle-orm';
import type { Env, Variables } from '../types';

export async function handleGetJob(c: Context<{ Bindings: Env; Variables: Variables }>) {
  const id = c.req.param('id') ?? '';
  const userId = c.get('userId');
  const db = c.get('db');

  if (!id) return c.json({ error: 'Missing job id' }, 400);

  const job = await db.query.jobs.findFirst({
    where: and(eq(jobs.id, id), eq(jobs.userId, userId)),
  });

  if (!job) return c.json({ error: 'Not found' }, 404);

  const article = job.articleId
    ? await db.query.articles.findFirst({ where: eq(articles.id, job.articleId) })
    : null;

  return c.json({
    jobId: job.id,
    status: job.status,
    error: job.error ?? undefined,
    articleTitle: article?.title ?? undefined,
    finishedAt: job.finishedAt?.toISOString() ?? undefined,
  });
}
