import type { Context } from 'hono';
import { UpdateMeSchema } from '@aqp/shared';
import { users } from '../db/schema';
import { eq } from 'drizzle-orm';
import type { Env, Variables } from '../types';

export async function handleGetMe(c: Context<{ Bindings: Env; Variables: Variables }>) {
  const db = c.get('db');
  const userId = c.get('userId');

  const user = await db.query.users.findFirst({ where: eq(users.id, userId) });
  if (!user) return c.json({ error: 'Not found' }, 404);

  return c.json({
    id: user.id,
    kindleEmail: user.kindleEmail ?? null,
    senderApprovedAt: user.senderApprovedAt?.toISOString() ?? null,
  });
}

export async function handleUpdateMe(c: Context<{ Bindings: Env; Variables: Variables }>) {
  const body = await c.req.json().catch(() => null);
  const parsed = UpdateMeSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'E_INVALID_KINDLE_EMAIL', details: parsed.error.flatten() }, 400);
  }

  const db = c.get('db');
  const userId = c.get('userId');

  await db
    .update(users)
    .set({ kindleEmail: parsed.data.kindleEmail })
    .where(eq(users.id, userId));

  return c.json({ ok: true });
}
