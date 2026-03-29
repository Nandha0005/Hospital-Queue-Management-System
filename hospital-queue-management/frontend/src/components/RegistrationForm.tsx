import { useState, type ChangeEvent, type FormEvent, type CSSProperties } from 'react';

interface RegistrationSuccess {
  tokenNumber: number;
  position: number;
  estimatedWaitMinutes: number;
}

interface FormState {
  name: string;
  age: string;
  problemDescription: string;
  phone: string;
}

const initialForm: FormState = { name: '', age: '', problemDescription: '', phone: '' };

export default function RegistrationForm() {
  const [form, setForm] = useState<FormState>(initialForm);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<RegistrationSuccess | null>(null);

  function handleChange(e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/patients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name,
          age: parseInt(form.age, 10),
          problemDescription: form.problemDescription,
          phone: form.phone || undefined,
        }),
      });
      const data = await res.json();
      if (res.status === 201) {
        setSuccess({ tokenNumber: data.tokenNumber, position: data.position, estimatedWaitMinutes: data.estimatedWaitMinutes });
      } else {
        setError(data.error || data.message || 'Registration failed. Please try again.');
      }
    } catch {
      setError('Unable to connect to the server. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function handleReset() {
    setForm(initialForm);
    setSuccess(null);
    setError(null);
  }

  if (success) {
    return (
      <div style={styles.page}>
        <div style={styles.card}>
          <div style={styles.successIcon}>✓</div>
          <h2 style={styles.successTitle}>Registration Successful</h2>
          <div style={styles.tokenBadge}>
            <span style={styles.tokenLabel}>Your Token Number</span>
            <span style={styles.tokenNumber}>{success.tokenNumber}</span>
          </div>
          <div style={styles.infoRow}>
            <span style={styles.infoLabel}>Queue Position</span>
            <span style={styles.infoValue}>{success.position}</span>
          </div>
          <div style={styles.infoRow}>
            <span style={styles.infoLabel}>Estimated Wait</span>
            <span style={styles.infoValue}>{success.estimatedWaitMinutes === 0 ? 'You are next!' : `${success.estimatedWaitMinutes} min`}</span>
          </div>
          <p style={styles.hint}>Please wait until your token number is called.</p>
          <button style={styles.secondaryBtn} onClick={handleReset}>Register Another Patient</button>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.page}>
      <div style={styles.card}>
        <h1 style={styles.title}>Patient Registration</h1>
        <p style={styles.subtitle}>Please fill in your details to join the queue.</p>
        {error && <div style={styles.errorBox}>{error}</div>}
        <form onSubmit={handleSubmit} noValidate>
          <div style={styles.field}>
            <label style={styles.label} htmlFor="name">Full Name <span style={styles.required}>*</span></label>
            <input id="name" name="name" type="text" value={form.name} onChange={handleChange} placeholder="e.g. John Smith" style={styles.input} disabled={loading} required />
          </div>
          <div style={styles.field}>
            <label style={styles.label} htmlFor="age">Age <span style={styles.required}>*</span></label>
            <input id="age" name="age" type="number" value={form.age} onChange={handleChange} placeholder="e.g. 35" style={styles.input} disabled={loading} min={1} max={150} required />
          </div>
          <div style={styles.field}>
            <label style={styles.label} htmlFor="problemDescription">Problem Description <span style={styles.required}>*</span></label>
            <textarea id="problemDescription" name="problemDescription" value={form.problemDescription} onChange={handleChange} placeholder="Briefly describe your symptoms or reason for visit" style={{ ...styles.input, ...styles.textarea }} disabled={loading} required />
          </div>
          <div style={styles.field}>
            <label style={styles.label} htmlFor="phone">Phone Number <span style={styles.optional}>(optional)</span></label>
            <input id="phone" name="phone" type="tel" value={form.phone} onChange={handleChange} placeholder="e.g. +1 555 000 1234" style={styles.input} disabled={loading} />
          </div>
          <button type="submit" style={loading ? { ...styles.submitBtn, ...styles.submitBtnDisabled } : styles.submitBtn} disabled={loading}>
            {loading ? 'Registering…' : 'Register & Get Token'}
          </button>
        </form>
      </div>
    </div>
  );
}

const styles: Record<string, CSSProperties> = {
  page: { minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px 16px', backgroundColor: 'var(--color-bg)' },
  card: { backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius)', boxShadow: 'var(--shadow)', padding: '32px', width: '100%', maxWidth: '480px' },
  title: { fontSize: '1.5rem', fontWeight: 700, color: 'var(--color-text)', marginBottom: '4px' },
  subtitle: { fontSize: '0.9rem', color: 'var(--color-text-muted)', marginBottom: '24px' },
  field: { marginBottom: '16px' },
  label: { display: 'block', fontSize: '0.875rem', fontWeight: 600, color: 'var(--color-text)', marginBottom: '6px' },
  required: { color: 'var(--color-danger)' },
  optional: { fontWeight: 400, color: 'var(--color-text-muted)', fontSize: '0.8rem' },
  input: { width: '100%', padding: '10px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius)', fontSize: '0.95rem', color: 'var(--color-text)', backgroundColor: 'var(--color-surface)', outline: 'none', boxSizing: 'border-box' },
  textarea: { resize: 'vertical', minHeight: '80px', fontFamily: 'inherit' },
  submitBtn: { marginTop: '8px', width: '100%', padding: '12px', backgroundColor: 'var(--color-primary)', color: '#fff', border: 'none', borderRadius: 'var(--radius)', fontSize: '1rem', fontWeight: 600, cursor: 'pointer' },
  submitBtnDisabled: { opacity: 0.6, cursor: 'not-allowed' },
  errorBox: { backgroundColor: '#fef2f2', border: '1px solid #fca5a5', borderRadius: 'var(--radius)', color: 'var(--color-danger)', padding: '12px 16px', fontSize: '0.9rem', marginBottom: '20px' },
  successIcon: { width: '56px', height: '56px', borderRadius: '50%', backgroundColor: '#d1fae5', color: 'var(--color-success)', fontSize: '1.75rem', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' },
  successTitle: { textAlign: 'center', fontSize: '1.25rem', fontWeight: 700, color: 'var(--color-success)', marginBottom: '24px' },
  tokenBadge: { display: 'flex', flexDirection: 'column', alignItems: 'center', backgroundColor: '#eff6ff', border: '2px solid var(--color-primary)', borderRadius: 'var(--radius)', padding: '16px', marginBottom: '16px' },
  tokenLabel: { fontSize: '0.8rem', fontWeight: 600, color: 'var(--color-primary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' },
  tokenNumber: { fontSize: '3rem', fontWeight: 800, color: 'var(--color-primary)', lineHeight: 1 },
  infoRow: { display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--color-border)' },
  infoLabel: { fontSize: '0.9rem', color: 'var(--color-text-muted)' },
  infoValue: { fontSize: '0.9rem', fontWeight: 600, color: 'var(--color-text)' },
  hint: { textAlign: 'center', fontSize: '0.85rem', color: 'var(--color-text-muted)', margin: '16px 0' },
  secondaryBtn: { width: '100%', padding: '10px', backgroundColor: 'transparent', color: 'var(--color-primary)', border: '1px solid var(--color-primary)', borderRadius: 'var(--radius)', fontSize: '0.95rem', fontWeight: 600, cursor: 'pointer' },
};
