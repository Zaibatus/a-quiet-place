import { Resend } from 'resend';
import type { Db } from '../db/client';
import { jobs, sendEvents } from '../db/schema';
import { eq } from 'drizzle-orm';

const MAX_EPUB_BYTES = 30 * 1024 * 1024; // 30 MB — well under Resend's 40 MB encoded cap

export async function deliver(opts: {
  kindleEmail: string;
  epub: Uint8Array;
  filename: string;
  canonicalUrl: string;
  jobId: string;
  resendApiKey: string;
  senderAddress: string;
  db: Db;
}): Promise<{ resendId: string }> {
  if (opts.epub.byteLength > MAX_EPUB_BYTES) {
    throw new Error('E_EPUB_TOO_LARGE');
  }

  const resend = new Resend(opts.resendApiKey);

  const base64 = uint8ToBase64(opts.epub);

  const { data, error } = await resend.emails.send({
    from: `A Quiet Place <${opts.senderAddress}>`,
    to: opts.kindleEmail,
    subject: '',
    text: `Sent by A Quiet Place — ${opts.canonicalUrl}`,
    attachments: [
      {
        filename: opts.filename,
        content: base64,
        contentType: 'application/epub+zip',
      },
    ],
  });

  if (error || !data) {
    throw new Error(`Resend error: ${error?.message ?? 'unknown'}`);
  }

  await opts.db.insert(sendEvents).values({
    jobId: opts.jobId,
    kind: 'sent',
    providerId: data.id,
    raw: JSON.stringify(data),
  });

  return { resendId: data.id };
}

// Handle Resend webhook events
export async function handleResendWebhook(
  payload: Record<string, unknown>,
  db: Db,
): Promise<void> {
  const type = payload['type'] as string | undefined;
  const emailId = (payload['data'] as Record<string, unknown> | undefined)?.['email_id'] as string | undefined;
  if (!emailId) return;

  const existingEvent = await db.query.sendEvents.findFirst({
    where: (t, { eq }) => eq(t.providerId, emailId),
  });
  if (!existingEvent) return;

  const kind = webhookTypeToKind(type);
  if (!kind) return;

  await db.insert(sendEvents).values({
    jobId: existingEvent.jobId,
    kind,
    providerId: emailId,
    raw: JSON.stringify(payload),
  });

  if (kind === 'bounced') {
    await db
      .update(jobs)
      .set({ status: 'bounced', finishedAt: new Date() })
      .where(eq(jobs.id, existingEvent.jobId));
  } else if (kind === 'delivered') {
    await db
      .update(jobs)
      .set({ status: 'sent', finishedAt: new Date() })
      .where(eq(jobs.id, existingEvent.jobId));
  }
}

function webhookTypeToKind(
  type: string | undefined,
): 'delivered' | 'bounced' | 'complained' | null {
  switch (type) {
    case 'email.delivered': return 'delivered';
    case 'email.bounced': return 'bounced';
    case 'email.complained': return 'complained';
    default: return null;
  }
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}
