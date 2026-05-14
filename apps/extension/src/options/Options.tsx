import { createRoot } from 'react-dom/client';
import { useState, useEffect } from 'react';
import { getKindleEmail, getApiToken, setKindleEmail, setApiToken } from '../lib/storage';
import { updateMe, sendProbe, getMe } from '../lib/api';

function OptionsApp() {
  const [kindleEmail, setEmailLocal] = useState('');
  const [apiToken, setTokenLocal] = useState('');
  const [emailError, setEmailError] = useState('');
  const [saveStatus, setSaveStatus] = useState('');
  const [probeStatus, setProbeStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [probeError, setProbeError] = useState('');
  const [senderApproved, setSenderApproved] = useState<boolean | null>(null);
  const [accordionOpen, setAccordionOpen] = useState(false);

  useEffect(() => {
    (async () => {
      const [email, token] = await Promise.all([getKindleEmail(), getApiToken()]);
      if (email) setEmailLocal(email);
      if (token) setTokenLocal(token);
      try {
        const me = await getMe();
        setSenderApproved(me.senderApprovedAt !== null);
      } catch {
        /* not yet configured */
      }
    })();
  }, []);

  const kindleEmailPattern = /^[A-Za-z0-9._%+-]+@(free\.)?kindle\.com$/;

  async function handleSave() {
    if (!kindleEmailPattern.test(kindleEmail)) {
      setEmailError('Enter a valid @kindle.com address (e.g. yourname@kindle.com)');
      return;
    }
    setEmailError('');
    await setKindleEmail(kindleEmail);
    await setApiToken(apiToken);
    try {
      await updateMe(kindleEmail);
      setSaveStatus('Saved!');
    } catch (err) {
      setSaveStatus(`Error: ${err instanceof Error ? err.message : String(err)}`);
    }
    setTimeout(() => setSaveStatus(''), 3000);
  }

  async function handleSendProbe() {
    setProbeStatus('sending');
    setProbeError('');
    try {
      await sendProbe();
      setProbeStatus('sent');
      // Poll /me for senderApprovedAt for 60s
      let attempts = 0;
      const poll = setInterval(async () => {
        attempts++;
        if (attempts > 12) { clearInterval(poll); return; }
        try {
          const me = await getMe();
          if (me.senderApprovedAt) {
            setSenderApproved(true);
            clearInterval(poll);
          }
        } catch { /* ignore */ }
      }, 5_000);
    } catch (err) {
      setProbeStatus('error');
      setProbeError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div>
      <h1 style={s.h1}>A Quiet Place — Settings</h1>

      <section style={s.section}>
        <h2 style={s.h2}>API Token</h2>
        <p style={s.hint}>Your personal API token (from <code>.env.example</code>, field <code>API_TOKEN</code>).</p>
        <input
          style={s.input}
          type="password"
          value={apiToken}
          onChange={(e) => setTokenLocal(e.target.value)}
          placeholder="aqp_dev_…"
        />
      </section>

      <section style={s.section}>
        <h2 style={s.h2}>Kindle Email</h2>
        <p style={s.hint}>
          Find it at <strong>amazon.com → Account → Manage Your Content and Devices → Preferences → Personal Document Settings</strong>.
        </p>
        <input
          style={s.input}
          type="email"
          value={kindleEmail}
          onChange={(e) => setEmailLocal(e.target.value)}
          placeholder="yourname@kindle.com"
        />
        {emailError && <p style={s.errorText}>{emailError}</p>}
      </section>

      <button style={s.btn} onClick={handleSave}>Save Settings</button>
      {saveStatus && <p style={s.saveStatus}>{saveStatus}</p>}

      <section style={{ ...s.section, marginTop: 32 }}>
        <h2 style={s.h2}>
          Sender Setup
          {senderApproved === true && <span style={s.approvedBadge}>✓ Approved</span>}
          {senderApproved === false && <span style={s.pendingBadge}>Not yet approved</span>}
        </h2>

        <button style={s.accordionBtn} onClick={() => setAccordionOpen(!accordionOpen)}>
          {accordionOpen ? '▲' : '▼'} How to add our sender to Amazon
        </button>

        {accordionOpen && (
          <div style={s.accordion}>
            <ol style={s.ol}>
              <li>Go to <strong>amazon.com</strong> and sign in.</li>
              <li>Click <strong>Account &amp; Lists → Manage Your Content and Devices</strong>.</li>
              <li>Go to the <strong>Preferences</strong> tab.</li>
              <li>Scroll to <strong>Personal Document Settings</strong>.</li>
              <li>Under <strong>Approved Personal Document E-mail List</strong>, click <strong>Add a new approved e-mail address</strong>.</li>
              <li>Enter: <code style={s.code}>kindle@send.aquietplace.app</code></li>
              <li>Click <strong>Add Address</strong>.</li>
              <li>Come back here and click <strong>Send Test Email</strong> below.</li>
            </ol>
            <p style={{ ...s.hint, marginTop: 12 }}>
              Note: Your Kindle home-grid cover thumbnail may not appear until you open the book once. That's normal — tap it and the cover will stick.
            </p>
          </div>
        )}

        <button
          style={{ ...s.btn, marginTop: 12, background: '#2563eb' }}
          onClick={handleSendProbe}
          disabled={probeStatus === 'sending'}
        >
          {probeStatus === 'sending' ? 'Sending…' : 'Send Test Email'}
        </button>

        {probeStatus === 'sent' && (
          <p style={s.successText}>
            Test email sent! It should appear on your Kindle within ~1 minute.
            Waiting for delivery confirmation…
          </p>
        )}
        {probeStatus === 'error' && <p style={s.errorText}>Error: {probeError}</p>}
      </section>
    </div>
  );
}

const s = {
  h1: { fontSize: 22, fontWeight: 700, marginBottom: 32 },
  h2: { fontSize: 16, fontWeight: 600, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8 },
  section: { marginBottom: 24 },
  hint: { fontSize: 13, color: '#666', marginBottom: 8 },
  input: { width: '100%', padding: '10px 12px', border: '1px solid #ddd', borderRadius: 8, fontSize: 14, outline: 'none' },
  btn: { padding: '10px 20px', background: '#1a1a1a', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer', fontSize: 14, fontWeight: 600 },
  accordionBtn: { padding: '8px 0', background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 14, color: '#2563eb' },
  accordion: { background: '#f5f5f5', borderRadius: 8, padding: 16, marginTop: 8 },
  ol: { paddingLeft: 20, display: 'flex', flexDirection: 'column' as const, gap: 6, fontSize: 13 },
  code: { background: '#e8e8e8', padding: '2px 6px', borderRadius: 4, fontFamily: 'monospace', fontSize: 13 },
  errorText: { color: '#991b1b', fontSize: 13, marginTop: 6 },
  successText: { color: '#166534', fontSize: 13, marginTop: 6 },
  saveStatus: { color: '#166534', fontSize: 13, marginTop: 8 },
  approvedBadge: { fontSize: 12, background: '#dcfce7', color: '#166534', padding: '2px 8px', borderRadius: 12, fontWeight: 500 },
  pendingBadge: { fontSize: 12, background: '#fef9c3', color: '#713f12', padding: '2px 8px', borderRadius: 12, fontWeight: 500 },
} as const;

const root = document.getElementById('root')!;
createRoot(root).render(<OptionsApp />);
