import { extract, scanBodyForHeroImage } from '../pipeline/extract';
import { normalize } from '../pipeline/normalize';
import { composeCover } from '../pipeline/cover';
import { buildEpub, titleToSlug } from '../pipeline/epub';
import { deliver } from '../pipeline/deliver';
import { makeDb } from '../db/client';
import { jobs, articles, users } from '../db/schema';
import { eq } from 'drizzle-orm';
import type { Env } from '../types';

interface QueueMessage {
  jobId: string;
  userId: string;
  url: string;
  substackSessionCookie?: string;
}

export async function handleQueueBatch(
  batch: MessageBatch<unknown>,
  env: Env,
): Promise<void> {
  const db = makeDb(env.HYPERDRIVE.connectionString);

  for (const msg of batch.messages) {
    const { jobId, userId, url, substackSessionCookie } = msg.body as QueueMessage;
    const startAt = Date.now();

    try {
      await db.update(jobs).set({ status: 'running' }).where(eq(jobs.id, jobId));
      log(jobId, userId, 'extract', 0);

      // 1. Extract
      const extractInput: { url: string; substackSessionCookie?: string } = { url };
      if (substackSessionCookie) extractInput.substackSessionCookie = substackSessionCookie;
      const article = await extract(extractInput);

      // Fallback hero scan if cover_image was null
      const coverImageUrl = article.coverImageUrl ?? scanBodyForHeroImage(article.bodyHtml);

      log(jobId, userId, 'normalize', Date.now() - startAt);

      // 2. Normalize
      const { bodyHtml } = normalize(article.bodyHtml);

      log(jobId, userId, 'cover', Date.now() - startAt);

      // 3. Cover
      const coverInput: Parameters<typeof composeCover>[0] = {
        title: article.title,
        author: article.byline,
        publicationName: article.publicationName,
        publishedAt: article.publishedAt,
      };
      if (article.subtitle) coverInput.subtitle = article.subtitle;
      if (coverImageUrl) coverInput.coverImageUrl = coverImageUrl;

      const coverResult = await composeCover(coverInput, env.COVER_SIDECAR_URL, env.EPUB_BUCKET);

      log(jobId, userId, 'epub', Date.now() - startAt);

      // 4. Build EPUB
      const slug = titleToSlug(article.title);
      const epub = await buildEpub({
        title: article.title,
        author: article.byline,
        publicationName: article.publicationName,
        publishedAt: article.publishedAt,
        canonicalUrl: article.canonicalUrl,
        bodyHtml,
        coverPng: coverResult.png,
        titleSlug: slug,
      });

      // 5. Store in R2 (24h TTL via lifecycle rule)
      const r2Key = `epubs/${jobId}/${slug}.epub`;
      await env.EPUB_BUCKET.put(r2Key, epub, {
        httpMetadata: { contentType: 'application/epub+zip' },
      });

      // 6. Persist article record
      const user = await db.query.users.findFirst({ where: eq(users.id, userId) });
      if (!user?.kindleEmail) throw new Error('E_INVALID_KINDLE_EMAIL');

      const [articleRecord] = await db
        .insert(articles)
        .values({
          userId,
          canonicalUrl: article.canonicalUrl,
          title: article.title,
          publicationName: article.publicationName,
          author: article.byline,
          publishedAt: article.publishedAt ? new Date(article.publishedAt) : null,
          wordcount: article.wordcount != null ? String(article.wordcount) : null,
          epubR2Key: r2Key,
        })
        .returning({ id: articles.id });

      if (articleRecord) {
        await db.update(jobs).set({ articleId: articleRecord.id }).where(eq(jobs.id, jobId));
      }

      log(jobId, userId, 'deliver', Date.now() - startAt);

      // 7. Email
      await deliver({
        kindleEmail: user.kindleEmail,
        epub,
        filename: `${slug}.epub`,
        canonicalUrl: article.canonicalUrl,
        jobId,
        resendApiKey: env.RESEND_API_KEY,
        senderAddress: env.SENDER_ADDRESS,
        db,
      });

      await db
        .update(jobs)
        .set({ status: 'sent', finishedAt: new Date() })
        .where(eq(jobs.id, jobId));

      log(jobId, userId, 'done', Date.now() - startAt);
      msg.ack();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      console.error(JSON.stringify({ jobId, userId, step: 'error', error: errorMessage }));

      await db
        .update(jobs)
        .set({ status: 'failed', error: errorMessage, finishedAt: new Date() })
        .where(eq(jobs.id, jobId));

      msg.ack();
    }
  }
}

function log(jobId: string, userId: string, step: string, durationMs: number) {
  console.log(JSON.stringify({ jobId, userId, step, durationMs }));
}
