import { useState, useEffect, CSSProperties } from 'react';
import { socket } from '../socket';
import { QueueState, WaitingPatient } from '../types';

const styles: Record<string, CSSProperties> = {
  container: {
    minHeight: '100vh',
    backgroundColor: '#0f172a',
    color: '#f8fafc',
    display: 'flex',
    flexDirection: 'column',
    fontFamily: "'Segoe UI', Roboto, sans-serif",
  },
  header: {
    backgroundColor: '#1e3a8a',
    padding: '24px 48px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottom: '4px solid #3b82f6',
  },
  headerTitle: {
    fontSize: '2rem',
    fontWeight: 700,
    letterSpacing: '0.05em',
    color: '#bfdbfe',
  },
  waitingBadge: {
    backgroundColor: '#1d4ed8',
    borderRadius: '12px',
    padding: '12px 28px',
    textAlign: 'center',
  },
  waitingLabel: {
    fontSize: '0.9rem',
    color: '#93c5fd',
    textTransform: 'uppercase',
    letterSpacing: '0.1em',
  },
  waitingCount: {
    fontSize: '2.5rem',
    fontWeight: 800,
    color: '#ffffff',
    lineHeight: 1.1,
  },
  main: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    padding: '48px 32px',
    gap: '48px',
  },
  nowServingCard: {
    backgroundColor: '#1e3a8a',
    border: '3px solid #3b82f6',
    borderRadius: '20px',
    padding: '40px 80px',
    textAlign: 'center',
    width: '100%',
    maxWidth: '600px',
    boxShadow: '0 8px 32px rgba(59, 130, 246, 0.3)',
  },
  nowServingLabel: {
    fontSize: '1.4rem',
    fontWeight: 600,
    color: '#93c5fd',
    textTransform: 'uppercase',
    letterSpacing: '0.15em',
    marginBottom: '16px',
  },
  tokenNumber: {
    fontSize: '8rem',
    fontWeight: 900,
    color: '#ffffff',
    lineHeight: 1,
    textShadow: '0 0 40px rgba(59, 130, 246, 0.8)',
  },
  queueSection: {
    width: '100%',
    maxWidth: '900px',
  },
  queueTitle: {
    fontSize: '1.5rem',
    fontWeight: 700,
    color: '#94a3b8',
    textTransform: 'uppercase',
    letterSpacing: '0.1em',
    marginBottom: '20px',
    textAlign: 'center',
  },
  emptyMessage: {
    textAlign: 'center',
    fontSize: '1.5rem',
    color: '#64748b',
    padding: '48px',
    backgroundColor: '#1e293b',
    borderRadius: '12px',
    border: '1px solid #334155',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    backgroundColor: '#1e293b',
    borderRadius: '12px',
    overflow: 'hidden',
  },
  th: {
    backgroundColor: '#0f172a',
    color: '#94a3b8',
    fontSize: '1rem',
    fontWeight: 600,
    textTransform: 'uppercase',
    letterSpacing: '0.08em',
    padding: '16px 24px',
    textAlign: 'left',
    borderBottom: '2px solid #334155',
  },
  td: {
    padding: '18px 24px',
    fontSize: '1.3rem',
    color: '#e2e8f0',
    borderBottom: '1px solid #334155',
  },
  tokenCell: {
    fontWeight: 800,
    fontSize: '1.6rem',
    color: '#60a5fa',
  },
  waitCell: {
    color: '#34d399',
    fontWeight: 600,
  },
};

export default function DisplayScreen() {
  const [queueState, setQueueState] = useState<QueueState | null>(null);

  useEffect(() => {
    const handleQueueState = (state: QueueState) => setQueueState(state);
    const handleQueueUpdate = (state: QueueState) => setQueueState(state);

    socket.on('queue:state', handleQueueState);
    socket.on('queue:update', handleQueueUpdate);

    return () => {
      socket.off('queue:state', handleQueueState);
      socket.off('queue:update', handleQueueUpdate);
    };
  }, []);

  const currentToken = queueState?.currentToken ?? null;
  const waitingCount = queueState?.waitingCount ?? 0;
  const waitingPatients: WaitingPatient[] = queueState?.waitingPatients ?? [];

  return (
    <div style={styles.container}>
      <header style={styles.header}>
        <span style={styles.headerTitle}>Hospital Queue Display</span>
        <div style={styles.waitingBadge}>
          <div style={styles.waitingLabel}>Waiting</div>
          <div style={styles.waitingCount}>{waitingCount}</div>
        </div>
      </header>

      <main style={styles.main}>
        <div style={styles.nowServingCard}>
          <div style={styles.nowServingLabel}>Now Serving</div>
          <div style={styles.tokenNumber}>
            {currentToken !== null ? currentToken : '—'}
          </div>
        </div>

        <div style={styles.queueSection}>
          <div style={styles.queueTitle}>Waiting Queue</div>
          {waitingPatients.length === 0 ? (
            <div style={styles.emptyMessage}>No patients currently waiting</div>
          ) : (
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Token</th>
                  <th style={styles.th}>Patient Name</th>
                  <th style={styles.th}>Est. Wait</th>
                </tr>
              </thead>
              <tbody>
                {waitingPatients.map((patient) => (
                  <tr key={patient.tokenNumber}>
                    <td style={{ ...styles.td, ...styles.tokenCell }}>
                      #{patient.tokenNumber}
                    </td>
                    <td style={styles.td}>{patient.name}</td>
                    <td style={{ ...styles.td, ...styles.waitCell }}>
                      {patient.estimatedWaitMinutes} min
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </main>
    </div>
  );
}
