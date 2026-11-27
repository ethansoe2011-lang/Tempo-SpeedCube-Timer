import type { Account } from '../lib/auth';
import type { Settings } from '../lib/types';
import { ACCENT_PRESETS, DEFAULT_ACCENT, isValidAccent } from '../lib/theme';

interface Props {
  settings: Settings;
  user: Account | null;
  onChange: (patch: Partial<Settings>) => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

export default function SettingsPage({ settings, user, onChange, onSignIn, onSignOut }: Props) {
  const accent = isValidAccent(settings.accent) ? settings.accent : DEFAULT_ACCENT;

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <p className="page-sub">{user ? `Signed in as ${user.name}` : 'Browsing as a guest'}</p>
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
        <h2>Account</h2>

        <div className="setting">
          <div>
            <div className="label">{user ? user.name : 'Guest'}</div>
            <div className="sub">
              {user
                ? 'Sessions, solves and these settings are kept for this account in this browser.'
                : 'Sign in to keep a separate set of sessions and solves on this device.'}
            </div>
          </div>
          {user ? (
            <button className="mini-btn" onClick={onSignOut}>
              Sign out
            </button>
          ) : (
            <button className="mini-btn" onClick={onSignIn}>
              Sign in
            </button>
          )}
        </div>

        <p className="panel-note">
          Accounts live in this browser only. They keep profiles apart; they are not a security boundary.
        </p>
      </section>
    </main>
  );
}
