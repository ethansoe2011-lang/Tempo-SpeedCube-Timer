import { eventLabel } from './scramble';
import { saveState } from './remote';
import type { DB, EventId, Session, Settings } from './types';

const STORAGE_KEY = 'tempo.db.v1';
/** Where earlier versions kept the learned set, before it moved into the synced database. */
const LEGACY_LEARNED_KEY = 'tempo.algs.learned.v1';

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
  return {
    version: 1,
    sessions: [session],
    activeId: session.id,
    settings: { ...DEFAULT_SETTINGS },
    learned: [],
  };
}

/**
 * Learned-case names left behind by the browser-only version, or null when that key is absent
 * or unreadable. Reading does not clear it: mergeLegacyLearned does that once it has saved.
 */
function readLegacyLearned(): string[] | null {
  try {
    const raw = localStorage.getItem(LEGACY_LEARNED_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((name): name is string => typeof name === 'string') : [];
  } catch {
    return null;
  }
}

/**
 * Folds the browser-only learned set into `db` and stores the result before dropping the old
 * key, so a second load before the next save still sees the migrated names.
 */
function mergeLegacyLearned(db: DB, key: string): DB {
  const legacy = readLegacyLearned();
  if (legacy === null) return db;

  const next: DB =
    legacy.length === 0 ? db : { ...db, learned: [...new Set([...db.learned, ...legacy])] };
  if (next !== db) saveDB(next, key);
  try {
    localStorage.removeItem(LEGACY_LEARNED_KEY);
  } catch {
    /* the names are saved either way; the stale key is harmless */
  }
  return next;
}

/**
 * Whether the signed-out database holds anything worth carrying into an account.
 */
export function guestHasWork(guest: DB): boolean {
  return guest.learned.length > 0 || guest.sessions.some((session) => session.solves.length > 0);
}

/** A session name not already used by `sessions`. */
function uniqueName(sessions: Session[], name: string): string {
  const taken = new Set(sessions.map((session) => session.name));
  if (!taken.has(name)) return name;

  let n = 2;
  while (taken.has(`${name} ${n}`)) n += 1;
  return `${name} ${n}`;
}

/**
 * Folds the work done while signed out into an account database: learned names are unioned and
 * every solved session is appended under a name the account does not already use. Solves merge
 * by id, so folding the same guest database twice cannot duplicate anything.
 */
export function foldGuestWork(account: DB, guest: DB): DB {
  const sessions = [...account.sessions];
  const indexById = new Map(sessions.map((session, index) => [session.id, index] as const));

  for (const session of guest.sessions) {
    if (session.solves.length === 0) continue;

    const at = indexById.get(session.id);
    if (at === undefined) {
      sessions.push({ ...session, name: uniqueName(sessions, `${session.name} (signed out)`) });
      indexById.set(session.id, sessions.length - 1);
      continue;
    }

    const existing = sessions[at];
    const known = new Set(existing.solves.map((solve) => solve.id));
    const extra = session.solves.filter((solve) => !known.has(solve.id));
    sessions[at] = { ...existing, solves: [...existing.solves, ...extra] };
  }

  return {
    ...account,
    sessions,
    learned: [...new Set([...account.learned, ...guest.learned])],
  };
}

/** Fills in settings and drops anything malformed in a payload that came from the server. */
export function withDefaults(db: DB): DB {
  return {
    ...db,
    settings: { ...DEFAULT_SETTINGS, ...(db.settings ?? {}) },
    learned: Array.isArray(db.learned) ? db.learned.filter((name) => typeof name === 'string') : [],
  };
}

/**
 * The database an account boots with. When the account already has a copy on the server, that copy
 * is the base — a case unmarked on another device must stay unmarked here — and only the work done
 * while signed out is folded into it. A first sign-in has no server copy yet, so this browser's
 * copy is the base instead.
 */
export function bootAccountDB(remote: DB | null, guest: DB, cached: DB): DB {
  return foldGuestWork(withDefaults(remote ?? cached), guest);
}

/**
 * Writes the database to the account and, only once the server has accepted it, empties the
 * signed-out database so the next account signing in on this browser cannot inherit that work.
 */
export async function saveAccountState(db: DB, guestWorkPending: boolean): Promise<boolean> {
  const ok = await saveState(db);
  if (ok && guestWorkPending) clearGuestDB();
  return ok;
}

/** Empties the signed-out database once its work has reached an account. */
export function clearGuestDB(): void {
  const key = dbKeyFor(null);
  const guest = loadDB(key);
  const session = newSession('Session 1', guest.sessions[0]?.event ?? '333');
  saveDB({ ...guest, sessions: [session], activeId: session.id, learned: [] }, key);
}

export function loadDB(key: string = STORAGE_KEY): DB {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return mergeLegacyLearned(freshDB(), key);

    const parsed = JSON.parse(raw) as Partial<DB>;
    const sessions = Array.isArray(parsed.sessions) ? parsed.sessions : [];
    const valid = sessions.filter(
      (s): s is Session => Boolean(s && typeof s.id === 'string' && Array.isArray(s.solves)),
    );

    if (valid.length === 0) return mergeLegacyLearned(freshDB(), key);

    const activeId = valid.some((s) => s.id === parsed.activeId) ? (parsed.activeId as string) : valid[0].id;

    return mergeLegacyLearned(
      {
        version: 1,
        sessions: valid,
        activeId,
        settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
        learned: Array.isArray(parsed.learned)
          ? parsed.learned.filter((name): name is string => typeof name === 'string')
          : [],
      },
      key,
    );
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

/**
 * The account save that has not been acknowledged yet, so a reload or a dropped connection while
 * offline does not throw the work away. Only the copy for `key` is kept: two accounts on one browser
 * never share a queue entry.
 */
const PENDING_SAVE_KEY = 'tempo.pending-save.v1';

export function queuePendingSave(db: DB, key: string): void {
  try {
    localStorage.setItem(PENDING_SAVE_KEY, JSON.stringify({ key, db }));
  } catch {
    /* storage full or unavailable — the save still goes straight to the network */
  }
}

export function readPendingSave(): { key: string; db: DB } | null {
  try {
    const raw = localStorage.getItem(PENDING_SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { key?: unknown; db?: unknown };
    if (typeof parsed.key !== 'string' || !parsed.db || typeof parsed.db !== 'object') return null;
    const db = parsed.db as Partial<DB>;
    if (!Array.isArray(db.sessions) || db.sessions.length === 0) return null;
    return { key: parsed.key, db: withDefaults(db as DB) };
  } catch {
    return null;
  }
}

export function clearPendingSave(): void {
  try {
    localStorage.removeItem(PENDING_SAVE_KEY);
  } catch {
    /* nothing to clean up */
  }
}
