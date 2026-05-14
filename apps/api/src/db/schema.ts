import { pgTable, uuid, text, timestamp, pgEnum, index } from 'drizzle-orm/pg-core';

export const jobStatusEnum = pgEnum('job_status', [
  'queued',
  'running',
  'sent',
  'bounced',
  'failed',
]);

export const sendEventKindEnum = pgEnum('send_event_kind', [
  'sent',
  'delivered',
  'bounced',
  'complained',
]);

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  kindleEmail: text('kindle_email'),
  senderApprovedAt: timestamp('sender_approved_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const articles = pgTable(
  'articles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    canonicalUrl: text('canonical_url').notNull(),
    title: text('title').notNull(),
    publicationName: text('publication_name').notNull(),
    author: text('author').notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    wordcount: text('wordcount'),
    coverPath: text('cover_path'),
    epubR2Key: text('epub_r2_key'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('articles_user_created_idx').on(t.userId, t.createdAt)],
);

export const jobs = pgTable(
  'jobs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    articleId: uuid('article_id').references(() => articles.id),
    status: jobStatusEnum('status').notNull().default('queued'),
    error: text('error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (t) => [index('jobs_user_created_idx').on(t.userId, t.createdAt)],
);

export const sendEvents = pgTable('send_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  jobId: uuid('job_id')
    .notNull()
    .references(() => jobs.id),
  kind: sendEventKindEnum('kind').notNull(),
  providerId: text('provider_id'),
  raw: text('raw'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
