import type { RemoteUser } from '../lib/remote';
import { displayName } from '../lib/remote';
import type { DB, Settings } from '../lib/types';
import { exportCounts, exportSolves } from '../lib/export';
import { ACCENT_PRESETS, DEFAULT_ACCENT, isValidAccent } from '../lib/theme';

interface Props {
  settings: Settings;
  /** The whole database, so an export covers every session and event, not just the open one. */
  db: DB;
  user: RemoteUser | null;
  onChange: (patch: Partial<Settings>) => void;
  onSignIn: () => void;
}

export default function SettingsPage({ settings, db, user, onChange, onSignIn }: Props) {
  const accent = isValidAccent(settings.accent) ? settings.accent : DEFAULT_ACCENT;
  const counts = exportCounts(db);
  const nothingToExport = counts.solves === 0;

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <p className="page-sub">{user ? `Signed in as ${displayName(user)}` : 'Browsing as a guest'}</p>
        </div>
      </div>

      <section className="panel">
        <h2>Page colour</h2>
        <p className="panel-note">
          The colour drives the background and panels as well as times, buttons and highlights.
        </p>

        <div className="swatches">
          {ACCENT_PRESETS.map((preset) => {
            const active = accent.toLowerCase() === preset.value.toLowerCase();
            return (
              <button
                key={preset.value}
                type="button"
                className={`swatch${active ? ' active' : ''}`}
                style={{ background: preset.value }}
                title={preset.name}
                aria-label={preset.name}
                aria-pressed={active}
                onClick={() => onChange({ accent: preset.value })}
              />
            );
          })}
        </div>

        <div className="setting">
          <div>
            <div className="label">Custom colour</div>
            <div className="sub">Any colour you like — the glow and outlines follow it.</div>
          </div>
          <input
            className="color-input"
            type="color"
            value={accent}
            onChange={(event) => onChange({ accent: event.target.value })}
            aria-label="Custom accent colour"
          />
        </div>

        <div className="setting">
          <div>
            <div className="label">Background tint</div>
            <div className="sub">How much of the colour washes through the page and cards.</div>
          </div>
          <div className="slider-wrap">
            <input
              className="range-slider"
              type="range"
              min={0}
              max={100}
              step={2}
              value={settings.bgTint}
              onChange={(event) => onChange({ bgTint: Number(event.target.value) })}
              aria-label="Background tint"
            />
            <span className="slider-value">{settings.bgTint}%</span>
          </div>
        </div>

        <div className="setting">
          <div>
            <div className="label">Current colour</div>
            <div className="sub">{accent.toUpperCase()}</div>
          </div>
          <button
            className="mini-btn"
            onClick={() => onChange({ accent: DEFAULT_ACCENT, bgTint: 40 })}
          >
            Reset
          </button>
        </div>
      </section>

      <section className="panel">
        <h2>Timer</h2>

        <div className="setting">
          <div>
            <div className="label">WCA inspection</div>
            <div className="sub">15 seconds. +2 from 12s, DNF from 15s.</div>
          </div>
          <button
            className="switch"
            role="switch"
            aria-checked={settings.inspection}
            aria-label="WCA inspection"
            onClick={() => onChange({ inspection: !settings.inspection })}
          />
        </div>

        <div className="setting">
          <div>
            <div className="label">Hold to start</div>
            <div className="sub">How long the start key must be held.</div>
          </div>
          <div className="segmented">
            {[150, 300, 500].map((ms) => (
              <button
                key={ms}
                aria-pressed={settings.holdMs === ms}
                onClick={() => onChange({ holdMs: ms })}
              >
                {ms}ms
              </button>
            ))}
          </div>
        </div>

        <div className="setting">
          <div>
            <div className="label">Hide time while solving</div>
            <div className="sub">Keep the big display blank until you stop.</div>
          </div>
          <button
            className="switch"
            role="switch"
            aria-checked={settings.hideWhileSolving}
            aria-label="Hide time while solving"
            onClick={() => onChange({ hideWhileSolving: !settings.hideWhileSolving })}
          />
        </div>
      </section>

      <section className="panel">
        <h2>Your data</h2>

        <div className="setting">
          <div>
            <div className="label">Export solves</div>
            <div className="sub">
              {nothingToExport
                ? 'No solves recorded yet, so there is nothing to export.'
                : `${counts.solves} ${counts.solves === 1 ? 'solve' : 'solves'} in ${counts.sessions} ${
                    counts.sessions === 1 ? 'session' : 'sessions'
                  }, across every event.`}
            </div>
          </div>
          <div className="export-actions">
            <button className="mini-btn" onClick={() => exportSolves(db, 'json')} disabled={nothingToExport}>
              Download JSON
            </button>
            <button className="mini-btn" onClick={() => exportSolves(db, 'csv')} disabled={nothingToExport}>
              Download CSV
            </button>
          </div>
        </div>

        <p className="panel-note">
          JSON is a complete backup: every session and solve with its scramble and reconstruction, plus settings and learned
          cases. CSV is one row per solve for spreadsheets. Both are written on this device, so they work offline and without
          the account.
        </p>
      </section>

      <section className="panel">
        <h2>Account</h2>

        <div className="setting">
          <div>
            <div className="label">{user ? displayName(user) : 'Guest'}</div>
            <div className="sub">
              {user
                ? user.email
                  ? `${user.email} · solves sync to this account`
                  : 'Solves sync to this account on every device you sign in on.'
                : 'Sign in with Freebuff to sync your sessions across devices.'}
            </div>
          </div>
          {user ? (
            <form method="post" action="/auth/freebuff/signout" className="inline-form">
              <input type="hidden" name="returnTo" value="/" />
              <button className="mini-btn" type="submit">
                Sign out
              </button>
            </form>
          ) : (
            <button className="mini-btn" onClick={onSignIn}>
              Sign in
            </button>
          )}
        </div>

        <p className="panel-note">
          {user
            ? 'Your account is a Freebuff account. Sessions are stored server-side under your account, not in this browser.'
            : 'Guests keep their sessions in this browser. Sign in to store them on your account instead.'}
        </p>
      </section>
    </main>
  );
}
