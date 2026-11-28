import { useCallback, useEffect, useRef, useState } from 'react';
import Sidebar from './components/Sidebar';
import StatsRail from './components/StatsRail';
import TimerStage from './components/TimerStage';
import StatsPage from './components/StatsPage';
import SettingsPage from './components/SettingsPage';
import AlgsPage from './components/AlgsPage';
import AuthPanel from './components/AuthPanel';
import EventMenu from './components/EventMenu';
import ReconstructionModal from './components/ReconstructionModal';
import { CubeIcon, GearIcon, ListIcon } from './components/Icons';
import { generateScramble, randomStateScramble } from './lib/scramble';
import {
  activateEvent,
  bootAccountDB,
  clearPendingSave,
  dbKeyFor,
  guestHasWork,
  loadDB,
  newSession,
  queuePendingSave,
  readPendingSave,
  saveAccountState,
  saveDB,
  uid,
} from './lib/store';
import { displayName, fetchState, fetchUser, saveState, type RemoteUser } from './lib/remote';
import { DEFAULT_ACCENT, hexToRgba, isValidAccent, themeVars } from './lib/theme';
import type { DB, EventId, Penalty, Settings, Solve } from './lib/types';

type View = 'timer' | 'stats' | 'algs' | 'settings' | 'auth';
type SyncState = 'idle' | 'saving' | 'saved' | 'error' | 'offline';
type Phase = 'idle' | 'inspecting' | 'holding' | 'ready' | 'running';

/**
 * How long the timer waits for a random-state scramble before standing in a random-move one.
 *
 * Generous on purpose: 4x4 random-state takes a second or more even on a desktop, and a cold 4x4 or
 * Square-1 generation on a phone can take a few seconds. Falling back sooner would badge a scramble
 * that is about to arrive as `random-move`; this is a guard against a generator that cannot load or
 * is genuinely stuck, not a budget for normal generation.
 */
const SCRAMBLE_FALLBACK_MS = 4000;

export default function App() {
  const [user, setUser] = useState<RemoteUser | null>(null);
  const [ready, setReady] = useState(false);
  const [sync, setSync] = useState<SyncState>('idle');
  const [db, setDb] = useState<DB>(() => loadDB(dbKeyFor(null)));
  const [view, setView] = useState<View>('timer');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [accountMenu, setAccountMenu] = useState(false);
  const accountWrapRef = useRef<HTMLDivElement | null>(null);
  const [reconstructing, setReconstructing] = useState<Solve | null>(null);
  /** Set while the signed-out database still holds work that this account has not received. */
  const guestWorkPending = useRef(false);

  const dbKey = dbKeyFor(user?.sub ?? null);
  const active = db.sessions.find((session) => session.id === db.activeId) ?? db.sessions[0];

  /**
   * A scramble is shown only once the random-state generator has produced it. The timer's phase
   * decides when it may appear, so a scramble never changes under someone already inspecting it.
   */
  const [scramble, setScramble] = useState('');
  const [scrambleLoading, setScrambleLoading] = useState(true);
  /** Where the shown scramble came from: never claim random-state for a fallback. */
  const [scrambleSource, setScrambleSource] = useState<'random-state' | 'random-move' | null>(null);
  const phaseRef = useRef<Phase>('idle');
  const scrambleRequest = useRef(0);
  const pendingScramble = useRef<string | null>(null);

  const showPendingScramble = useCallback(() => {
    if (phaseRef.current !== 'idle') return;
    const text = pendingScramble.current;
    if (!text) return;
    pendingScramble.current = null;
    setScramble(text);
    setScrambleSource('random-state');
    setScrambleLoading(false);
  }, []);

  const requestScramble = useCallback(
    (event: EventId) => {
      const request = scrambleRequest.current + 1;
      scrambleRequest.current = request;
      pendingScramble.current = null;
      setScramble('');
      setScrambleSource(null);
      setScrambleLoading(true);

      // Waiting on the generator must not hold the timer hostage: once the wait is clearly not normal
      // generation a plain random-move scramble stands in, so a generator that never arrives costs
      // fairness, not the timer.
      const fallback = window.setTimeout(() => {
        if (scrambleRequest.current !== request) return;
        setScramble(generateScramble(event));
        setScrambleSource('random-move');
        setScrambleLoading(false);
      }, SCRAMBLE_FALLBACK_MS);

      void (async () => {
        const text = await randomStateScramble(event);
        if (scrambleRequest.current !== request) return;
        window.clearTimeout(fallback);
        if (!text) {
          setScramble(generateScramble(event));
          setScrambleSource('random-move');
          setScrambleLoading(false);
          return;
        }
        pendingScramble.current = text;
        showPendingScramble();
      })();
    },
    [showPendingScramble],
  );

  const handlePhase = useCallback(
    (next: Phase) => {
      phaseRef.current = next;
      if (next === 'idle') showPendingScramble();
    },
    [showPendingScramble],
  );

  // Who is signed in, and which database they own, comes from the server.
  useEffect(() => {
    let cancelled = false;

    (async () => {
      const signedIn = await fetchUser();
      if (cancelled) return;

      if (!signedIn) {
        setDb(loadDB(dbKeyFor(null)));
        setReady(true);
        return;
      }

      setUser(signedIn);
      const key = dbKeyFor(signedIn.sub);
      const remote = await fetchState();
      if (cancelled) return;

      const guest = loadDB(dbKeyFor(null));
      guestWorkPending.current = guestHasWork(guest);

      // Work done while signed out (solves and learned cases) is folded in, so neither a first
      // sign-in nor the account copy arriving from the server can drop it. An account that already
      // has a server copy takes that copy as its base, so a case unmarked on another device stays
      // unmarked here instead of being re-unioned from this browser's cache.
      const merged = bootAccountDB(remote, guest, loadDB(key));
      saveDB(merged, key);
      setDb(merged);
      if (!remote) void saveState(merged);

      setReady(true);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Local cache always; the account copy is debounced.
  useEffect(() => {
    saveDB(db, dbKey);
    if (!ready || !user) return;

    setSync('saving');
    const timer = window.setTimeout(async () => {
      // Queued on the device first, so a save cut off by a reload or a dropped connection is still
      // delivered the next time the app is open.
      queuePendingSave(db, dbKey);
      // The signed-out copy is only emptied once its work has actually reached the account.
      const ok = await saveAccountState(db, guestWorkPending.current);
      if (ok) {
        guestWorkPending.current = false;
        clearPendingSave();
      }
      setSync(ok ? 'saved' : navigator.onLine === false ? 'offline' : 'error');
    }, 700);

    return () => window.clearTimeout(timer);
  }, [db, dbKey, ready, user]);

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

  // Offline first: a save the account never acknowledged is retried when the connection returns,
  // and now and then while the app stays open — not only when the data changes again.
  useEffect(() => {
    if (!ready || !user) return;

    let cancelled = false;

    const flush = async () => {
      const pending = readPendingSave();
      if (!pending || pending.key !== dbKey || cancelled) return;

      setSync('saving');
      const ok = await saveState(pending.db);
      if (cancelled) return;

      if (ok) {
        guestWorkPending.current = false;
        clearPendingSave();
        setSync('saved');
      } else {
        setSync(navigator.onLine === false ? 'offline' : 'error');
      }
    };

    void flush();
    const onOnline = () => void flush();
    window.addEventListener('online', onOnline);
    const retry = window.setInterval(() => {
      if (navigator.onLine !== false) void flush();
    }, 15000);

    return () => {
      cancelled = true;
      window.removeEventListener('online', onOnline);
      window.clearInterval(retry);
    };
  }, [ready, user, dbKey]);

  const scrambleKey = useRef(`${active.id}:${active.event}`);
  useEffect(() => {
    const key = `${active.id}:${active.event}`;
    if (scrambleKey.current !== key) {
      scrambleKey.current = key;
      requestScramble(active.event);
    }
  }, [active.id, active.event, requestScramble]);

  useEffect(() => {
    requestScramble(active.event);
    // The event at mount only: later changes go through the effect above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // The account button opens a small menu; anything outside it, or Escape, closes it again.
  useEffect(() => {
    if (!accountMenu) return;

    const onPointerDown = (event: PointerEvent) => {
      if (!accountWrapRef.current?.contains(event.target as Node)) setAccountMenu(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAccountMenu(false);
    };

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [accountMenu]);

  const addSolve = useCallback(
    (time: number, penalty: Penalty) => {
      const solve: Solve = {
        id: uid(),
        time: Math.max(0, Math.round(time)),
        penalty,
        // A solve timed while the generator was still working keeps the wording it was timed on.
        scramble: scramble || generateScramble(active.event),
        event: active.event,
        date: Date.now(),
      };

      setDb((prev) => ({
        ...prev,
        sessions: prev.sessions.map((session) =>
          session.id === prev.activeId ? { ...session, solves: [...session.solves, solve] } : session,
        ),
      }));
      requestScramble(active.event);
    },
    [active.event, scramble, requestScramble],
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

  // Learned cases live in the same account payload as sessions and settings, so they sync.
  const setLearned = useCallback(
    (learned: string[]) => setDb((prev) => ({ ...prev, learned })),
    [],
  );

  if (!ready) {
    return (
      <div className="app boot">
        <div className="boot-mark">
          <CubeIcon size={26} />
        </div>
        <p className="boot-text">Loading your sessions…</p>
      </div>
    );
  }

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
            <button aria-pressed={view === 'algs'} onClick={() => setView('algs')}>
              Algs
            </button>
          </nav>

          <EventMenu eventId={active.event} onSelect={setEvent} />

          {user && (
            <span
              className="sync-pill"
              data-state={sync}
              title={
                sync === 'offline'
                  ? 'Offline — kept on this device and sent when the connection returns'
                  : sync === 'error'
                    ? 'Not saved to your account yet — retrying'
                    : 'Save state for this account'
              }
            >
              {sync === 'saving'
                ? 'Saving…'
                : sync === 'offline'
                  ? 'Offline'
                  : sync === 'error'
                    ? 'Not saved'
                    : 'Synced'}
            </span>
          )}

          <div className="account-wrap" ref={accountWrapRef}>
            <button
              className="account-btn"
              aria-expanded={user ? accountMenu : undefined}
              onClick={() => (user ? setAccountMenu((open) => !open) : setView('auth'))}
              title={user ? `Signed in as ${displayName(user)}` : 'Sign in'}
            >
              {user ? displayName(user) : 'Sign in'}
            </button>

            {user && accountMenu && (
              <div className="account-menu">
                <form method="post" action="/auth/freebuff/signout">
                  <input type="hidden" name="returnTo" value="/" />
                  <button className="account-menu-item" type="submit">
                    Sign out
                  </button>
                </form>
              </div>
            )}
          </div>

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
            scramblePending={scrambleLoading}
            scrambleSource={scrambleSource}
            solves={active.solves}
            settings={db.settings}
            enabled={!reconstructing}
            onSolve={addSolve}
            onNewScramble={() => requestScramble(active.event)}
            onPhaseChange={handlePhase}
          />
          <StatsRail solves={active.solves} eventId={active.event} />
        </div>
      )}

      {view === 'stats' && <StatsPage session={active} />}

      {view === 'algs' && <AlgsPage learned={db.learned} onLearnedChange={setLearned} />}

      {view === 'settings' && (
        <SettingsPage
          settings={db.settings}
          db={db}
          user={user}
          onChange={updateSettings}
          onSignIn={() => setView('auth')}
        />
      )}

      {view === 'auth' && <AuthPanel user={user} onGuest={() => setView('timer')} />}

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
