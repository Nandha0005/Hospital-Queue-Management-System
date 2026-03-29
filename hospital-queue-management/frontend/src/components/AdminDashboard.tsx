import { useState, useEffect, useCallback, CSSProperties } from 'react';
import { socket } from '../socket';
import type { QueueState, WaitingPatient } from '../types';

interface AdminDashboardProps {
  token: string;
  onLogout: () => void;
}

export default function AdminDashboard({ token, onLogout }: AdminDashboardProps) {
  const [queueState, setQueueState] = useState<QueueState | null>(null);
  const [loadingNext, setLoadingNext] = useState(false);
  const [loadingReset, setLoadingReset] = useState(false);
  const [skippingToken, setSkippingToken] = useState<number | null>(null);
  const [message, setMessage] = useState<{ text: string; type: 'info' | 'error' } | null>(null);

  const handleResponse = useCallback(async (res: Response) => {
    if (res.status === 401) { onLogout(); return null; }
    return res.json();
  }, [onLogout]);

  function showMessage(text: string, type: 'info' | 'error' = 'info') {
    setMessage({ text, type });
    setTimeout(() => setMessage(null), 4000);
  }

  useEffect(() => {
    const onState = (s: QueueState) => setQueueState(s);
    socket.on('queue:state', onState);
    socket.on('queue:update', onState);
    return () => { socket.off('queue:state', onState); socket.off('queue:update', onState); };
  }, []);

  async function callNext() {
    setLoadingNext(true);
    try {
      const res = await fetch('/api/queue/call-next', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
      const data = await handleResponse(res);
      if (!data) return;
      if (data.message) showMessage(data.message, 'info');
    } catch { showMessage('Network error', 'error'); }
    finally { setLoadingNext(false); }
  }

  async function skipPatient(tokenNumber: number) {
    setSkippingToken(tokenNumber);
    try {
      const res = await fetch(`/api/queue/skip/${tokenNumber}`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
      const data = await handleResponse(res);
      if (!data) return;
      if (!res.ok) showMessage(data.error ?? 'Skip failed', 'error');
    } catch { showMessage('Network error', 'error'); }
    finally { setSkippingToken(null); }
  }

  async function resetQueue() {
    if (!window.confirm('Reset the queue? All current patients will be archived.')) return;
    setLoadingReset(true);
    try {
      const res = await fetch('/api/queue/reset', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
      const data = await handleResponse(res);
      if (!data) return;
      if (!res.ok) showMessage(data.error ?? 'Reset failed', 'error');
      else showMessage('Queue has been reset', 'info');
    } catch { showMessage('Network error', 'error'); }
    finally { setLoadingReset(false); }
  }

  return (
    <div style={styles.page}>
      <header style={styles.header}>
        <h1 style={styles.headerTitle}>Admin Dashboard</h1>
        <button style={styles.logoutBtn} onClick={onLogout}>Logout</button>
      </header>
      <main style={styles.main}>
        <section style={styles.card}>
          <h2 style={styles.sectionTitle}>Now Serving</h2>
          <div style={styles.currentToken}>
            {queueState?.currentToken != null
              ? <span style={styles.tokenNumber}>#{queueState.currentToken}</span>
              : <span style={styles.none}>None</span>}
          </div>
        </section>

        <section style={styles.card}>
          <h2 style={styles.sectionTitle}>Queue Actions</h2>
          <div style={styles.actions}>
            <button style={{ ...styles.btn, ...styles.btnPrimary, opacity: loadingNext ? 0.7 : 1 }} onClick={callNext} disabled={loadingNext || loadingReset}>
              {loadingNext ? 'Calling…' : 'Call Next Patient'}
            </button>
            <button style={{ ...styles.btn, ...styles.btnDanger, opacity: loadingReset ? 0.7 : 1 }} onClick={resetQueue} disabled={loadingNext || loadingReset}>
              {loadingReset ? 'Resetting…' : 'Reset Queue'}
            </button>
          </div>
          {message && <p style={{ ...styles.message, ...(message.type === 'error' ? styles.messageError : styles.messageInfo) }}>{message.text}</p>}
        </section>

        <section style={styles.card}>
          <h2 style={styles.sectionTitle}>
            Waiting Patients
            {queueState && <span style={styles.badge}>{queueState.waitingCount}</span>}
          </h2>
          {!queueState || queueState.waitingPatients.length === 0
            ? <p style={styles.empty}>No patients currently waiting</p>
            : (
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>Token</th>
                    <th style={styles.th}>Name</th>
                    <th style={styles.th}>Est. Wait</th>
                    <th style={styles.th}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {queueState.waitingPatients.map((p: WaitingPatient) => (
                    <tr key={p.tokenNumber} style={styles.tr}>
                      <td style={styles.td}><span style={styles.tokenBadge}>#{p.tokenNumber}</span></td>
                      <td style={styles.td}>{p.name}</td>
                      <td style={styles.td}>{p.estimatedWaitMinutes} min</td>
                      <td style={styles.td}>
                        <button
                          style={{ ...styles.btn, ...styles.btnSmall, ...styles.btnWarning, opacity: skippingToken === p.tokenNumber ? 0.7 : 1 }}
                          onClick={() => skipPatient(p.tokenNumber)}
                          disabled={skippingToken !== null || loadingNext || loadingReset}
                        >
                          {skippingToken === p.tokenNumber ? 'Skipping…' : 'Skip'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
        </section>
      </main>
    </div>
  );
}

const styles: Record<string, CSSProperties> = {
  page: { minHeight: '100vh', background: 'var(--color-bg)', display: 'flex', flexDirection: 'column' },
  header: { background: 'var(--color-surface)', borderBottom: '1px solid var(--color-border)', padding: '1rem 1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  headerTitle: { fontSize: '1.25rem', fontWeight: 700, color: 'var(--color-text)' },
  logoutBtn: { padding: '0.375rem 0.875rem', background: 'transparent', border: '1px solid var(--color-border)', borderRadius: 'var(--radius)', fontSize: '0.875rem', cursor: 'pointer', color: 'var(--color-text-muted)' },
  main: { padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem', maxWidth: 800, width: '100%', margin: '0 auto' },
  card: { background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius)', boxShadow: 'var(--shadow)', padding: '1.25rem 1.5rem' },
  sectionTitle: { fontSize: '1rem', fontWeight: 600, color: 'var(--color-text)', marginBottom: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.5rem' },
  badge: { background: 'var(--color-primary)', color: '#fff', borderRadius: 999, fontSize: '0.75rem', padding: '0.125rem 0.5rem', fontWeight: 600 },
  currentToken: { display: 'flex', alignItems: 'center', gap: '1rem' },
  tokenNumber: { fontSize: '2.5rem', fontWeight: 800, color: 'var(--color-primary)' },
  none: { fontSize: '1.5rem', color: 'var(--color-text-muted)' },
  actions: { display: 'flex', gap: '0.75rem', flexWrap: 'wrap' },
  btn: { padding: '0.5rem 1rem', border: 'none', borderRadius: 'var(--radius)', fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer' },
  btnSmall: { padding: '0.3rem 0.7rem', fontSize: '0.8rem' },
  btnPrimary: { background: 'var(--color-primary)', color: '#fff' },
  btnDanger: { background: 'var(--color-danger)', color: '#fff' },
  btnWarning: { background: '#d97706', color: '#fff' },
  message: { marginTop: '0.75rem', padding: '0.5rem 0.75rem', borderRadius: 'var(--radius)', fontSize: '0.875rem' },
  messageInfo: { background: '#ecfdf5', border: '1px solid #6ee7b7', color: 'var(--color-success)' },
  messageError: { background: '#fef2f2', border: '1px solid #fecaca', color: 'var(--color-danger)' },
  table: { width: '100%', borderCollapse: 'collapse' },
  th: { textAlign: 'left', fontSize: '0.8rem', fontWeight: 600, color: 'var(--color-text-muted)', padding: '0.5rem 0.75rem', borderBottom: '1px solid var(--color-border)', textTransform: 'uppercase', letterSpacing: '0.05em' },
  tr: { borderBottom: '1px solid var(--color-border)' },
  td: { padding: '0.625rem 0.75rem', fontSize: '0.9rem', color: 'var(--color-text)' },
  tokenBadge: { fontWeight: 700, color: 'var(--color-primary)' },
  empty: { color: 'var(--color-text-muted)', fontSize: '0.9rem' },
};
