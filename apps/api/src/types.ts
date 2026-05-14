import type { Db } from './db/client';

export interface Env {
  // Cloudflare bindings
  EPUB_BUCKET: R2Bucket;
  PIPELINE_QUEUE: Queue;
  HYPERDRIVE: Hyperdrive;

  // Secrets (wrangler secret put)
  RESEND_API_KEY: string;
  API_TOKEN: string;

  // Vars (wrangler.toml)
  COVER_SIDECAR_URL: string;
  SENDER_ADDRESS: string;
}

// Hono context variables set by middleware
export type Variables = {
  db: Db;
  userId: string;
};
