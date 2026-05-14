import type { MiddlewareHandler } from 'hono';
import { makeDb } from '../db/client';
import { users } from '../db/schema';
import { eq } from 'drizzle-orm';
import type { Env, Variables } from '../types';

// Phase-1 single-user auth: Bearer token stored in wrangler secret API_TOKEN.
// The token maps to a hardcoded user row seeded on first boot.
// Swap in Clerk middleware here when Phase 3 begins.
export const authMiddleware: MiddlewareHandler<{ Bindings: Env; Variables: Variables }> = async (
  c,
  next,
) => {
  const authHeader = c.req.header('Authorization') ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';

  if (!token || token !== c.env.API_TOKEN) {
    return c.json({ error: 'E_UNAUTHORIZED' }, 401);
  }

  const db = makeDb(c.env.HYPERDRIVE.connectionString);
  c.set('db', db);

  // Ensure a user row exists for this token; create it on first boot
  let user = await db.query.users.findFirst({
    where: eq(users.email, 'paolo@aqp'),
  });
  if (!user) {
    const [created] = await db
      .insert(users)
      .values({ email: 'paolo@aqp' })
      .returning({ id: users.id });
    user = created ? { id: created.id, email: 'paolo@aqp', kindleEmail: null, senderApprovedAt: null, createdAt: new Date() } : undefined;
  }

  if (!user) return c.json({ error: 'E_UNAUTHORIZED' }, 401);

  c.set('userId', user.id);
  await next();
};
