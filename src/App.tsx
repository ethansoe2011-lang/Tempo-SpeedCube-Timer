import { useCallback, useEffect, useRef, useState } from 'react';
import Sidebar from './components/Sidebar';
import StatsRail from './components/StatsRail';
import TimerStage from './components/TimerStage';
import StatsPage from './components/StatsPage';
import SettingsPage from './components/SettingsPage';
import AuthPanel from './components/AuthPanel';
import EventMenu from './components/EventMenu';
import ReconstructionModal from './components/ReconstructionModal';
import { CubeIcon, GearIcon, ListIcon } from './components/Icons';
import { generateScramble } from './lib/scramble';
import { activateEvent, dbKeyFor, loadDB, newSession, saveDB, uid } from './lib/store';
import { currentUser, forgetSession, type Account } from './lib/auth';
import { DEFAULT_ACCENT, hexToRgba, isValidAccent, themeVars } from './lib/theme';
import type { DB, EventId, Penalty, Settings, Solve } from './lib/types';

type View = 'timer' | 'stats' | 'settings' | 'auth';

export default function App() {
  const [user, setUser] = useState<Account | null>(() => currentUser());
  const [db, setDb] = useState<DB>(() => loadDB(dbKeyFor(currentUser()?.id ?? null)));
  const [view, setView] = useState<View>('timer');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [reconstructing, setReconstructing] = useState<Solve | null>(null);

  const dbKey = dbKeyFor(user?.id ?? null);
  const active = db.sessions.find((session) => session.id === db.activeId) ?? db.sessions[0];
  const [scramble, setScramble] = useState(() => generateScramble(active.event));

  useEffect(() => {
    saveDB(db, dbKey);
  }, [db, dbKey]);

  useEffect(() => {
    const accent = isValidAccent(db.settings.accent) ? db.settings.accent : DEFAULT_ACCENT;
    const tint = Number.isFinite(db.settings.bgTint) ? db.settings.bgTint : 40;
    const root = document.documentElement.style;

    root.setProperty('--accent', accent);
    root.setProperty('--accent-soft', hexToRgba(accent, 0.12));
    root.setProperty('--accent-glow', hexToRgba(accent, 0.05 + (tint / 100) * 0.16));
    root.setProperty('--accent-ring', hexToRgba(accent, 0.45));

    for (const [name, value] of Object.entries(themeVars(accent, tint))) {
      root.setProperty(name, value);
    }
  }, [db.settings.accent, db.settings.bgTint]);

  const scrambleKey = useRef(`${active.id}:${active.event}`);
  useEffect(() => {
    const key = `${active.id}:${active.event}`;
    if (scrambleKey.current !== key) {
      scrambleKey.current = key;
      setScramble(generateScramble(active.event));
    }
  }, [active.id, active.event]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const addSolve = useCallback(
    (time: number, penalty: Penalty) => {
      const solve: Solve = {
        id: uid(),
        time: Math.max(0, Math.round(time)),
        penalty,
        scramble,
        event: active.event,
        date: Date.now(),
      };

      setDb((prev) => ({
        ...prev,
        sessions: prev.sessions.map((session) =>
          session.id === prev.activeId ? { ...session, solves: [...session.solves, solve] } : session,
        ),
      }));
      setScramble(generateScramble(active.event));
    },
    [active.event, scramble],
  );

  const patchSolves = useCallback((fn: (solves: Solve[]) => Solve[]) => {
    setDb((prev) => ({
      ...prev,
      sessions: prev.sessions.map((session) =>
        session.id === prev.activeId ? { ...session, solves: fn(session.solves) } : session,
      ),
    }));
  }, []);

  const addSession = () =>
    setDb((prev) => {
      const created = newSession(`Session ${prev.sessions.length + 1}`, active.event);
      return { ...prev, sessions: [...prev.sessions, created], activeId: created.id };
    });

  const renameSession = (id: string, name: string) =>
    setDb((prev) => ({
      ...prev,
      sessions: prev.sessions.map((session) => (session.id === id ? { ...session, name } : session)),
    }));

  const deleteSession = (id: string) => {
    if (db.sessions.length < 2) return;
    if (!window.confirm('Delete this session and all of its solves?')) return;

    setDb((prev) => {
      const sessions = prev.sessions.filter((session) => session.id !== id);
      return { ...prev, sessions, activeId: prev.activeId === id ? sessions[0].id : prev.activeId };
    });
  };

  const setEvent = (event: EventId) => setDb((prev) => activateEvent(prev, event));

  const clearSession = () => {
    if (active.solves.length === 0) return;
    if (!window.confirm(`Clear all ${active.solves.length} solves in "${active.name}"?`)) return;
    patchSolves(() => []);
  };

  const updateSettings = (patch: Partial<Settings>) =>
    setDb((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));

  /** Loads the database that belongs to this account (or the guest one). */
  const switchAccount = (account: Account | null) => {
    setDb(loadDB(dbKeyFor(account?.id ?? null)));
    setUser(account);
    setView('timer');
  };

  const handleSignOut = () => {
    forgetSession();
    switchAccount(null);
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">
            <CubeIcon size={19} />
          </span>
          <span className="brand-name">Tempo</span>
          <span className="brand-sep" />
          <span className="brand-tag">speedcubing timer</span>
        </div>

        <div className="topbar-right">
          <nav className="view-nav" aria-label="Views">
            <button aria-pressed={view === 'timer'} onClick={() => setView('timer')}>
              Timer
            </button>
            <button aria-pressed={view === 'stats'} onClick={() => setView('stats')}>
              Stats
            </button>
          </nav>

          <EventMenu eventId={active.event} onSelect={setEvent} />

          <button
            className="account-btn"
            onClick={() => setView(user ? 'settings' : 'auth')}
            title={user ? `Signed in as ${user.name}` : 'Sign in'}
          >
            {user ? user.name : 'Sign in'}
          </button>

          <button
            className="icon-btn mobile-only"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open solves"
            title="Solves"
          >
            <ListIcon />
          </button>
          <button
            className="icon-btn"
            onClick={() => setView('settings')}
            aria-label="Settings"
            title="Settings"
          >
            <GearIcon />
          </button>
        </div>
      </header>

      {view === 'timer' && (
        <div className="workspace">
          {drawerOpen && <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)} />}
          <Sidebar
            sessions={db.sessions}
            active={active}
            open={drawerOpen}
            onClose={() => setDrawerOpen(false)}
            onSelectSession={(id) => {
              setDb((prev) => ({ ...prev, activeId: id }));
              setDrawerOpen(false);
            }}
            onNewSession={addSession}
            onRenameSession={renameSession}
            onDeleteSession={deleteSession}
            onPenalty={(id, penalty) =>
              patchSolves((solves) => solves.map((solve) => (solve.id === id ? { ...solve, penalty } : solve)))
            }
            onDeleteSolve={(id) => patchSolves((solves) => solves.filter((solve) => solve.id !== id))}
            onClear={clearSession}
            onReconstruct={setReconstructing}
          />
          <TimerStage
            eventId={active.event}
            scramble={scramble}
            solves={active.solves}
            settings={db.settings}
            enabled={!reconstructing}
            onSolve={addSolve}
            onNewScramble={() => setScramble(generateScramble(active.event))}
          />
          <StatsRail solves={active.solves} eventId={active.event} />
        </div>
      )}

      {view === 'stats' && <StatsPage session={active} />}

      {view === 'settings' && (
        <SettingsPage
          settings={db.settings}
          user={user}
          onChange={updateSettings}
          onSignIn={() => setView('auth')}
          onSignOut={handleSignOut}
        />
      )}

      {view === 'auth' && (
        <AuthPanel
          user={user}
          onAuthenticated={switchAccount}
          onGuest={() => setView('timer')}
          onSignOut={handleSignOut}
        />
      )}

      {reconstructing && (
        <ReconstructionModal
          solve={reconstructing}
          onClose={() => setReconstructing(null)}
          onSave={(reconstruction) => {
            const id = reconstructing.id;
            patchSolves((solves) =>
              solves.map((solve) => (solve.id === id ? { ...solve, reconstruction } : solve)),
            );
          }}
        />
      )}
    </div>
  );
}
