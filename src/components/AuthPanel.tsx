import { useState, type FormEvent } from 'react';
import { rememberSession, signIn, signUp, type Account } from '../lib/auth';

interface Props {
  user: Account | null;
  onAuthenticated: (account: Account | null) => void;
  onGuest: () => void;
  onSignOut: () => void;
}

export default function AuthPanel({ user, onAuthenticated, onGuest, onSignOut }: Props) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      const account = mode === 'signin' ? await signIn(name, password) : await signUp(name, password);
      rememberSession(account.id);
      setPassword('');
      onAuthenticated(account);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  if (user) {
    return (
      <main className="page auth-page">
        <div className="auth-card">
          <h1>Signed in</h1>
          <p className="page-sub">{user.name}</p>
          <div className="auth-actions">
            <button className="primary-btn" onClick={onGuest}>
              Back to the timer
            </button>
            <button className="mini-btn" onClick={onSignOut}>
              Sign out
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="page auth-page">
      <div className="auth-card">
        <h1>{mode === 'signin' ? 'Sign in' : 'Create an account'}</h1>
        <p className="page-sub">
          {mode === 'signin'
            ? 'Your sessions and solves load as soon as you sign in.'
            : 'Each account keeps its own sessions, solves and settings.'}
        </p>

        <form className="auth-form" onSubmit={submit}>
          <label className="field">
            <span>Name</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="username"
              placeholder="e.g. Ethan"
              required
            />
          </label>

          <label className="field">
            <span>Password</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              placeholder="At least 4 characters"
              required
            />
          </label>

          {error && <p className="auth-error">{error}</p>}

          <button className="primary-btn" type="submit" disabled={busy}>
            {busy ? 'Working…' : mode === 'signin' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <div className="auth-actions">
          <button
            className="link-btn"
            onClick={() => {
              setMode(mode === 'signin' ? 'signup' : 'signin');
              setError(null);
            }}
          >
            {mode === 'signin' ? 'Create an account instead' : 'I already have an account'}
          </button>
          <button className="link-btn" onClick={onGuest}>
            Continue as guest
          </button>
        </div>

        <p className="panel-note">
          Accounts are stored in this browser only — no server, and anyone with this device can read them.
        </p>
      </div>
    </main>
  );
}
