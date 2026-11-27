import { eventLabel } from './scramble';
import type { DB, EventId, Session, Settings } from './types';

const STORAGE_KEY = 'tempo.db.v1';

export const DEFAULT_SETTINGS: Settings = {
  inspection: false,
  holdMs: 300,
  hideWhileSolving: false,
  accent: '#7bf1c4',
  bgTint: 40,
};

/** Every account keeps its own database; guests use the unscoped key. */
export function dbKeyFor(userId: string | null): string {
  return userId ? `${STORAGE_KEY}:u:${userId}` : STORAGE_KEY;
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
}

export function newSession(name: string, event: EventId = '333'): Session {
  return { id: uid(), name, event, solves: [] };
}

/** A free session name for this event, e.g. "2x2x2" or "2x2x2 2" if that is taken. */
function sessionNameFor(sessions: Session[], event: EventId): string {
  const base = eventLabel(event);
  const taken = new Set(sessions.map((session) => session.name));
  if (!taken.has(base)) return base;

  let n = 2;
  while (taken.has(`${base} ${n}`)) n += 1;
  return `${base} ${n}`;
}

/**
 * Points the app at the session that belongs to `event`, creating one if the event has
 * none yet. Sessions never change event, so a session's solves, average of five and
 * counts always belong to the event they were set with.
 */
export function activateEvent(db: DB, event: EventId): DB {
  const current = db.sessions.find((session) => session.id === db.activeId);
  if (current?.event === event) return db;

  const existing = [...db.sessions].reverse().find((session) => session.event === event);
  if (existing) return { ...db, activeId: existing.id };

  const created = newSession(sessionNameFor(db.sessions, event), event);
  return { ...db, sessions: [...db.sessions, created], activeId: created.id };
}

function freshDB(): DB {
  const session = newSession('Session 1');
  return { version: 1, sessions: [session], activeId: session.id, settings: { ...DEFAULT_SETTINGS } };
}

export function loadDB(key: string = STORAGE_KEY): DB {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return freshDB();

    const parsed = JSON.parse(raw) as Partial<DB>;
    const sessions = Array.isArray(parsed.sessions) ? parsed.sessions : [];
    const valid = sessions.filter(
      (s): s is Session => Boolean(s && typeof s.id === 'string' && Array.isArray(s.solves)),
    );

    if (valid.length === 0) return freshDB();

    const activeId = valid.some((s) => s.id === parsed.activeId) ? (parsed.activeId as string) : valid[0].id;

    return {
      version: 1,
      sessions: valid,
      activeId,
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
    };
  } catch {
    return freshDB();
  }
}

export function saveDB(db: DB, key: string = STORAGE_KEY): void {
  try {
    localStorage.setItem(key, JSON.stringify(db));
  } catch {
    /* storage full or unavailable — the session still works in memory */
  }
}
