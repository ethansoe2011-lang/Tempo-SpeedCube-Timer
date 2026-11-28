#!/usr/bin/env node
/**
 * Checks the signed-in merge without a browser and without a real sign-in: it loads the same store
 * module the app uses and replays the sequence App's boot and sync effects run, against fixtures.
 *
 *   npm run check:merge
 *
 * What it covers:
 *   - solves and learned cases from a signed-out session are folded into an existing account
 *   - the account copy from the server is the merge base, so a case unmarked on another device
 *     stays unmarked here instead of being restored from this browser's older cached copy
 *   - the signed-out database is emptied only after the account has accepted the write
 *   - a failed write leaves the signed-out work in place, and folding twice duplicates nothing
 *   - a first sign-in with no server copy adopts this browser's copy
 *
 * The fixtures are plain data; the module under test is `src/lib/store.ts`, bundled here with the
 * project's own esbuild (no extra dependencies, nothing written to disk).
 */
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

/** Just enough of `localStorage` for the store module, so nothing touches a real browser. */
class MemoryStorage {
  #values = new Map();

  get length() {
    return this.#values.size;
  }

  key(index) {
    return [...this.#values.keys()][index] ?? null;
  }

  getItem(key) {
    return this.#values.has(String(key)) ? this.#values.get(String(key)) : null;
  }

  setItem(key, value) {
    this.#values.set(String(key), String(value));
  }

  removeItem(key) {
    this.#values.delete(String(key));
  }

  clear() {
    this.#values.clear();
  }
}

const storage = new MemoryStorage();
globalThis.localStorage = storage;

const bundled = await build({
  entryPoints: [fileURLToPath(new URL('../src/lib/store.ts', import.meta.url))],
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2020',
  write: false,
  logLevel: 'silent',
});
const store = await import(
  `data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`
);

const GUEST_KEY = store.dbKeyFor(null);
const ACCOUNT_KEY = store.dbKeyFor('dev-alice');

const solve = (id, time) => ({ id, time, penalty: 0, scramble: 'R U R', event: '333', date: 1700000000000 });

const database = (overrides = {}) => {
  const sessions = overrides.sessions ?? [{ id: 'account-session', name: 'Session 1', event: '333', solves: [] }];
  return {
    version: 1,
    sessions,
    activeId: sessions[0]?.id ?? 'account-session',
    settings: { inspection: false, holdMs: 300, hideWhileSolving: false, accent: '#7bf1c4', bgTint: 40 },
    learned: [],
    ...overrides,
  };
};

/** The account's copy on the server: one solve, and T perm learned. */
const accountCopy = database({
  sessions: [{ id: 'account-session', name: 'Session 1', event: '333', solves: [solve('a1', 12340)] }],
  learned: ['T perm'],
});

/** This browser's older cache: it still says H perm is learned, and holds a solve the server lost. */
const staleCache = database({
  sessions: [
    { id: 'account-session', name: 'Session 1', event: '333', solves: [solve('a1', 12340), solve('ghost', 99999)] },
  ],
  learned: ['T perm', 'H perm'],
});

/** Work done while signed out: two solves in "Session 1", and OLL 1 learned. */
const guestWork = database({
  sessions: [
    { id: 'guest-session', name: 'Session 1', event: '333', solves: [solve('g1', 18999), solve('g2', 15200)] },
  ],
  learned: ['OLL 1 (Runway)'],
});

const solveIds = (db) => db.sessions.map((session) => session.solves.map((item) => item.id));
const solveCount = (db) => db.sessions.reduce((total, session) => total + session.solves.length, 0);

let failures = 0;

async function check(name, run) {
  try {
    await run();
    console.log(`\x1b[32mok\x1b[0m   ${name}`);
  } catch (error) {
    failures += 1;
    console.log(`\x1b[31mFAIL\x1b[0m ${name}`);
    console.log(String(error.message ?? error).replace(/^/gm, '     '));
  }
}

console.log('signed-in merge\n');

const merged = store.bootAccountDB(accountCopy, guestWork, staleCache);

await check('signed-out solves are folded into the account', () => {
  assert.deepEqual(
    merged.sessions.map((session) => session.name),
    ['Session 1', 'Session 1 (signed out)'],
  );
  assert.deepEqual(solveIds(merged), [['a1'], ['g1', 'g2']]);
});

await check('signed-out learned cases are folded in', () => {
  assert.deepEqual(merged.learned, ['T perm', 'OLL 1 (Runway)']);
});

await check('a case unmarked elsewhere stays unmarked across the fold', () => {
  assert.equal(merged.learned.includes('H perm'), false, 'H perm came back from the stale cached copy');
});

await check('the cached copy is not used as a merge base', () => {
  assert.equal(solveIds(merged).flat().includes('ghost'), false, 'a solve only in the stale cache was merged');
});

await check('the account copy is kept as it is when the guest has nothing to add', () => {
  const empty = store.guestHasWork(database());
  assert.equal(empty, false, 'an untouched guest database counted as work');
  assert.equal(store.guestHasWork(guestWork), true, 'guest solves and learned cases counted as no work');

  const untouched = store.bootAccountDB(accountCopy, database(), staleCache);
  assert.deepEqual(untouched.learned, ['T perm']);
  assert.deepEqual(solveIds(untouched), [['a1']]);
});

await check('the signed-out database is emptied once the account takes the write', async () => {
  storage.setItem(GUEST_KEY, JSON.stringify(guestWork));
  storage.setItem(ACCOUNT_KEY, JSON.stringify(merged));
  globalThis.fetch = async () => ({ ok: true });

  const pushed = await store.saveAccountState(merged, true);
  assert.equal(pushed, true);

  const guestAfter = store.loadDB(GUEST_KEY);
  assert.deepEqual(guestAfter.learned, [], 'learned cases survived the fold');
  assert.equal(solveCount(guestAfter), 0, 'signed-out solves survived the fold');
  assert.equal(JSON.parse(storage.getItem(ACCOUNT_KEY)).sessions.length, 2, 'the account copy was disturbed');
});

await check('a refused write leaves the signed-out work in place', async () => {
  storage.setItem(GUEST_KEY, JSON.stringify(guestWork));
  globalThis.fetch = async () => ({ ok: false });

  const pushed = await store.saveAccountState(merged, true);
  assert.equal(pushed, false);

  const guestAfter = store.loadDB(GUEST_KEY);
  assert.deepEqual(guestAfter.learned, ['OLL 1 (Runway)']);
  assert.equal(solveCount(guestAfter), 2);
});

await check('a network failure also leaves the signed-out work in place', async () => {
  storage.setItem(GUEST_KEY, JSON.stringify(guestWork));
  globalThis.fetch = async () => {
    throw new Error('offline');
  };

  const pushed = await store.saveAccountState(merged, true);
  assert.equal(pushed, false);
  assert.equal(solveCount(store.loadDB(GUEST_KEY)), 2);
});

await check('folding the same work twice duplicates nothing', () => {
  const twice = store.foldGuestWork(merged, guestWork);
  assert.deepEqual(solveIds(twice), solveIds(merged));
  assert.deepEqual(twice.learned, merged.learned);
});

await check('a first sign-in adopts this browser copy and the guest work', () => {
  const first = store.bootAccountDB(null, guestWork, staleCache);
  assert.deepEqual(first.learned, ['T perm', 'H perm', 'OLL 1 (Runway)']);
  assert.deepEqual(first.sessions.map((session) => session.name), ['Session 1', 'Session 1 (signed out)']);
});

if (failures > 0) {
  console.log(`\n\x1b[31m${failures} check(s) failed\x1b[0m`);
  process.exit(1);
}
console.log('\nall checks passed');
