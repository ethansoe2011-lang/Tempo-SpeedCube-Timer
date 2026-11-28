import type { RemoteUser } from '../lib/remote';
import { displayName, signInHref } from '../lib/remote';

interface Props {
  user: RemoteUser | null;
  onGuest: () => void;
}

export default function AuthPanel({ user, onGuest }: Props) {
  return (
    <main className="page auth-page">
      <div className="auth-card">
        <h1>{user ? 'Signed in' : 'Sign in to Tempo'}</h1>

        {user ? (
          <>
            <p className="page-sub">You are signed in as {displayName(user)}.</p>
            <div className="auth-actions">
              <button className="primary-btn" onClick={onGuest}>
                Back to the timer
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="page-sub">
              Sessions, solves, settings and the cases you have learned follow you to any device you sign in
              on. New here? Signing in creates your account with Google, GitHub or Apple in one step — there
              is no form to fill in.
            </p>

            <a className="primary-btn auth-signin" href={signInHref('/')}>
              Sign in with Freebuff
            </a>

            <div className="auth-actions">
              <button className="link-btn" onClick={onGuest}>
                Continue as guest
              </button>
            </div>

            <p className="panel-note">
              Guest solves are stored in this browser only. Signing in moves the sessions you already have
              onto the account.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
