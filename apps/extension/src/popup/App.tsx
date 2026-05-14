import { useState, useEffect, useCallback } from 'react';
import browser from 'webextension-polyfill';
import { getKindleEmail, getApiToken } from '../lib/storage';
import { sendArticle, pollJob } from '../lib/api';
import type { JobStatus } from '@aqp/shared';

type State =
  | { phase: 'loading' }
  | { phase: 'no-config' }
  | { phase: 'ready'; url: string }
  | { phase: 'sending'; jobId: string; url: string }
  | { phase: 'done'; title?: string }
  | { phase: 'error'; code: string; message: string; diagnostics: string };

export function App() {
  const [state, setState] = useState<State>({ phase: 'loading' });

  useEffect(() => {
    (async () => {
      const [email, token] = await Promise.all([getKindleEmail(), getApiToken()]);
      if (!email || !token) {
        setState({ phase: 'no-config' });
        return;
      }
      const tabs = await browser.tabs.query({ active: true, currentWindow: true });
      const url = tabs[0]?.url ?? '';
      setState({ phase: 'ready', url });
    })();
  }, []);

  const handleSend = useCallback(async (url: string) => {
    setState({ phase: 'sending', jobId: '', url });
    try {
      const { jobId } = await sendArticle(url);
      setState({ phase: 'sending', jobId, url });

      // Poll every 2s for up to 90s
      let attempts = 0;
      const poll = setInterval(async () => {
        attempts++;
        if (attempts > 45) {
          clearInterval(poll);
          setState({ phase: 'error', code: 'TIMEOUT', message: 'Timed out waiting for delivery.', diagnostics: JSON.stringify({ jobId, url }) });
          return;
        }
        try {
          const job = await pollJob(jobId);
          if (job.status === 'sent') {
            clearInterval(poll);
            setState({ phase: 'done', title: job.articleTitle });
          } else if (job.status === 'failed' || job.status === 'bounced') {
            clearInterval(poll);
            setState({
              phase: 'error',
              code: job.error ?? job.status,
              message: friendlyError(job.error ?? job.status),
              diagnostics: JSON.stringify({ jobId, url, error: job.error }),
            });
          }
        } catch {
          // Transient poll error — keep going
        }
      }, 2_000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setState({ phase: 'error', code: msg, message: friendlyError(msg), diagnostics: JSON.stringify({ url, error: msg }) });
    }
  }, []);

  return (
    <div style={styles.container}>
      <header style={styles.header}>
        <span style={styles.logo}>A Quiet Place</span>
      </header>
      <main style={styles.main}>
        {state.phase === 'loading' && <p style={styles.muted}>Loading…</p>}

        {state.phase === 'no-config' && (
          <>
            <p style={styles.muted}>Set up your Kindle email to get started.</p>
            <button style={styles.btn} onClick={() => browser.runtime.openOptionsPage()}>
              Open Settings
            </button>
          </>
        )}

        {state.phase === 'ready' && (
          <>
            <p style={styles.urlLabel}>Ready to send to your Kindle:</p>
            <p style={styles.urlText}>{truncate(state.url, 60)}</p>
            <button style={styles.btn} onClick={() => handleSend(state.url)}>
              Send to Kindle
            </button>
          </>
        )}

        {state.phase === 'sending' && (
          <>
            <p style={styles.sending}>Sending… this usually takes 20–40 seconds.</p>
            <div style={styles.spinner} />
          </>
        )}

        {state.phase === 'done' && (
          <p style={styles.success}>
            ✓ Delivered to your Kindle.
            {state.title ? ` "${state.title}"` : ''} It will appear within ~1 minute.
          </p>
        )}

        {state.phase === 'error' && (
          <>
            <p style={styles.error}>{state.message}</p>
            {state.code === 'E_BOUNCED_SENDER_NOT_APPROVED' && (
              <button
                style={styles.btnSecondary}
                onClick={() => browser.runtime.openOptionsPage()}
              >
                Fix sender setup →
              </button>
            )}
            <button
              style={styles.btnSecondary}
              onClick={() => {
                void navigator.clipboard.writeText(state.diagnostics);
              }}
            >
              Copy diagnostics
            </button>
          </>
        )}
      </main>
    </div>
  );
}

function friendlyError(code: string): string {
  const MAP: Record<string, string> = {
    E_PAYWALLED: 'This post is behind a paywall — only free articles are supported in Phase 1.',
    E_BOUNCED_SENDER_NOT_APPROVED: 'Your Kindle hasn\'t approved our sender yet. Open Settings to complete setup.',
    E_EPUB_TOO_LARGE: 'This article is too large to send. Try a shorter post.',
    E_EXTRACTION_FAILED: 'Couldn\'t extract this article. It may not be a supported URL.',
    E_RATE_LIMITED: 'Too many requests. Please wait a moment and try again.',
    E_INVALID_KINDLE_EMAIL: 'Invalid Kindle email. Check your settings.',
    TIMEOUT: 'Timed out. Check your Kindle — the article may still arrive.',
  };
  return MAP[code] ?? `Something went wrong (${code}). Try again.`;
}

function truncate(s: string, max: number): string {
  return s.length <= max ? s : s.slice(0, max) + '…';
}

const styles = {
  container: { display: 'flex', flexDirection: 'column' as const, height: '100%' },
  header: { padding: '12px 16px', borderBottom: '1px solid #e5e5e5', display: 'flex', alignItems: 'center', gap: 8 },
  logo: { fontWeight: 600, fontSize: 14, letterSpacing: '-0.01em' },
  main: { padding: 16, display: 'flex', flexDirection: 'column' as const, gap: 10 },
  btn: { padding: '10px 16px', background: '#1a1a1a', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer', fontSize: 14, fontWeight: 600 },
  btnSecondary: { padding: '8px 16px', background: 'transparent', color: '#555', border: '1px solid #ddd', borderRadius: 8, cursor: 'pointer', fontSize: 13 },
  muted: { color: '#888', fontSize: 13 },
  urlLabel: { fontSize: 12, color: '#888' },
  urlText: { fontSize: 12, color: '#444', wordBreak: 'break-all' as const },
  sending: { color: '#555', fontSize: 13 },
  success: { color: '#166534', fontSize: 13, fontWeight: 500 },
  error: { color: '#991b1b', fontSize: 13 },
  spinner: { width: 20, height: 20, border: '2px solid #ddd', borderTopColor: '#1a1a1a', borderRadius: '50%', animation: 'spin 0.8s linear infinite' },
} as const;
