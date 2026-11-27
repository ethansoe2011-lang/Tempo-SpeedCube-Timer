import { useState, type FormEvent } from 'react';
import { rememberSession, signIn, signUp, type Account } from '../lib/auth';

interface Props {
  user: Account | null;
  onAuthenticated: (account: Account | null) => void;
  onGuest: () => void;
  onSignOut: () => void;
}

type Mode = 'signin' | 'signup';

export default function AuthPanel({ user, onAuthenticated, onGuest, onSignOut }: Props) {
  const [mode, setMode] = useState<Mode>('signin');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const changeMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setConfirm('');
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (mode === 'signup' && password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }

    setBusy(true);

    try {
      const account = mode === 'signin' ? await signIn(name, password) : await signUp(name, password);
      rememberSession(account.id);
      setPassword('');
      setConfirm('');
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

  const signingUp = mode === 'signup';

  return (
    <main className="page auth-page">
      <div className="auth-card">
        <div className="auth-mode" role="tablist" aria-label="Account">
          <button
            type="button"
            role="tab"
            aria-selected={!signingUp}
            className={!signingUp ? 'active' : ''}
            onClick={() => changeMode('signin')}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={signingUp}
            className={signingUp ? 'active' : ''}
            onClick={() => changeMode('signup')}
          >
            Sign up
          </button>
        </div>

        <h1>{signingUp ? 'Create your account' : 'Welcome back'}</h1>
        <p className="page-sub">
          {signingUp
            ? 'Signing up gives you your own sessions, solves and settings on this device.'
            : 'Sign in to load your sessions and solves.'}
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
              autoComplete={signingUp ? 'new-password' : 'current-password'}
              placeholder="At least 4 characters"
              required
            />
          </label>

          {signingUp && (
            <label className="field">
              <span>Confirm password</span>
              <input
                type="password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                autoComplete="new-password"
                placeholder="Type it again"
                required
              />
            </label>
          )}

          {error && <p className="auth-error">{error}</p>}

          <button className="primary-btn" type="submit" disabled={busy}>
            {busy ? 'Working…' : signingUp ? 'Create account' : 'Sign in'}
          </button>
        </form>

        {signingUp && (
          <p className="auth-note">
            There is no password reset, and the account is only stored in this browser — pick something you
            will remember.
          </p>
        )}

        <div className="auth-actions">
          <button className="link-btn" onClick={onGuest}>
            Continue as guest
          </button>
          <button
            className="link-btn"
            onClick={() => changeMode(signingUp ? 'signin' : 'signup')}
          >
            {signingUp ? 'I already have an account' : 'Need an account? Sign up'}
          </button>
        </div>

        <p className="panel-note">
          Accounts are stored in this browser only — no server, and anyone with this device can read them.
        </p>
      </div>
    </main>
  );
}
