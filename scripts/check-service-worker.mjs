#!/usr/bin/env node
/**
 * Fails the build when the generated service worker stops serving navigations network-first.
 *
 * A deploy reaches the next load only because the Worker in `dist/sw.js` asks the network for the
 * HTML instead of answering from its precache. That behaviour is easy to lose without noticing: a
 * Workbox option that looks unrelated (`navigateFallback`, a `directoryIndex` value, a runtime
 * route that shadows the navigation one, `registerType` flipping to a cache-friendly handler) puts
 * the precached shell back in front of the network, and the only symptom is that the published
 * build is invisible for a load — or for as long as the tab stays open.
 *
 * So this check reads the generated worker itself, after `vite build`, and requires:
 *   1. exactly one route that matches navigations, and its handler is NetworkFirst into
 *      `tempo-pages` with a network timeout,
 *   2. that route still falls back to a precached `/index.html`, so offline still opens the app,
 *   3. no precache-bound navigation handler (`NavigationRoute` / `createHandlerBoundToURL`), which
 *      is what `navigateFallback` generates, and no navigation route answered by a cache-only or
 *      stale-while-revalidate handler,
 *   4. the precache is registered with `directoryIndex: null`, so `/` is not resolved onto the
 *      precached `index.html` by the precache route.
 *
 * The route matchers are read out of the bundled worker by balancing parentheses, so it does not
 * matter how the generator minifies variable names, quote styles or whitespace.
 *
 * SW_CHECK_PATH overrides the worker path (default `dist/sw.js`); the self-test uses it to run the
 * check against copies that revert one part of the behaviour.
 */
import { readFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const workerPath = process.env.SW_CHECK_PATH ?? join(root, 'dist', 'sw.js');
const CACHE_NAME = 'tempo-pages';
const FALLBACK_URL = '/index.html';
const NETWORK_TIMEOUT_SECONDS = 3;

/** Handlers that answer from the cache rather than asking the network. */
const NOT_NETWORK_FIRST = ['CacheFirst', 'StaleWhileRevalidate', 'CacheOnly', 'NetworkOnly'];

const failures = [];
const fail = (message) => {
  failures.push(message);
  console.error(`FAIL ${message}`);
};

/** The arguments of the call whose opening parenthesis is at `openParen`, strings skipped. */
const callArguments = (code, openParen) => {
  let depth = 0;
  let quote = null;
  for (let index = openParen; index < code.length; index += 1) {
    const char = code[index];
    if (quote) {
      if (char === '\\') index += 1;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'" || char === '`') quote = char;
    else if (char === '(') depth += 1;
    else if (char === ')') {
      depth -= 1;
      if (depth === 0) return code.slice(openParen + 1, index);
    }
  }
  return code.slice(openParen + 1);
};

/** `registerRoute(<matcher>, <handler>, [method])` calls, as argument text. */
const routeCalls = (code) => {
  const calls = [];
  const name = 'registerRoute(';
  for (let index = code.indexOf(name); index !== -1; index = code.indexOf(name, index + 1)) {
    calls.push(callArguments(code, index + name.length - 1));
  }
  return calls;
};

let code = '';
try {
  code = await readFile(workerPath, 'utf8');
} catch (error) {
  fail(`could not read ${relative(root, workerPath)} (${error?.code ?? error?.message}) — run \`vite build\` first`);
}

if (code.length > 0) {
  const compact = code.replace(/\s+/g, '');
  const calls = routeCalls(compact);
  const navigationCalls = calls.filter((call) => /["'`]navigate["'`]/.test(call) && /\.mode\b/.test(call));

  // 1. One route answers navigations, and it asks the network first.
  if (calls.length === 0) {
    fail('the worker registers no route at all (no registerRoute call) — navigations cannot be served network-first');
  } else if (navigationCalls.length === 0) {
    fail('no route matches navigations — a published build would not reach the next load');
  } else if (navigationCalls.length > 1) {
    fail(`${navigationCalls.length} routes match navigations; the precache could answer ahead of the network-first one`);
  } else {
    const [navigation] = navigationCalls;

    const cacheOnly = NOT_NETWORK_FIRST.find((handler) => new RegExp(`new[\\w.$]*${handler}\\(`).test(navigation));
    if (cacheOnly) {
      fail(`the navigation route uses ${cacheOnly} instead of NetworkFirst`);
    } else if (!/new[\w.$]*NetworkFirst\(/.test(navigation)) {
      fail('the navigation route does not use a NetworkFirst handler');
    }

    if (!new RegExp(`cacheName:["'\`]${CACHE_NAME}["'\`]`).test(navigation)) {
      fail(`the navigation route is not cached as "${CACHE_NAME}"`);
    }

    if (!new RegExp(`networkTimeoutSeconds:${NETWORK_TIMEOUT_SECONDS}(?![0-9])`).test(navigation)) {
      fail(`the navigation route has no ${NETWORK_TIMEOUT_SECONDS}s network timeout, so a slow network would never fall back`);
    }

    // 2. Offline still opens the app: the fallback has to be the precached shell.
    if (!new RegExp(`PrecacheFallbackPlugin\\(\\{fallbackURL:["'\`]${FALLBACK_URL.replace(/\./g, '\\.')}["'\`]`).test(navigation)) {
      fail(`the navigation route has no PrecacheFallbackPlugin for ${FALLBACK_URL}, so the app would not open offline`);
    }
    if (!/url:["'`]index\.html["'`]/.test(compact)) {
      fail(`${FALLBACK_URL} is not in the precache manifest, so the offline fallback would 404`);
    }
  }

  // 3. No navigation handler bound to the precache, which is what `navigateFallback` generates.
  for (const marker of ['createHandlerBoundToURL', 'NavigationRoute']) {
    if (compact.includes(marker)) {
      fail(`the worker contains ${marker}, which answers navigations from the precache (set navigateFallback: null)`);
    }
  }

  // 4. `/` must not resolve onto the precached index.html before the network is asked.
  const directoryIndex = [...compact.matchAll(/directoryIndex:([^,})]+)/g)].map((match) => match[1]);
  if (directoryIndex.length === 0) {
    fail('the precache is registered without directoryIndex: null, so `/` resolves to the precached shell (set directoryIndex: null)');
  }
  for (const value of directoryIndex) {
    if (value !== 'null' && value !== '!1') {
      fail(`the precache is registered with directoryIndex: ${value}, so navigations can be answered from the shell`);
    }
  }
}

if (failures.length > 0) {
  console.error(
    `\ncheck-sw: ${failures.length} problem(s). Navigations must stay network-first in vite.config.ts;\n` +
      'see "Offline, installing, and the save queue" in README.md.',
  );
  process.exit(1);
}

console.log(
  `check-sw: navigations network-first (${CACHE_NAME}, ${NETWORK_TIMEOUT_SECONDS}s, ${FALLBACK_URL} fallback), ` +
    'no precache navigation handler, directoryIndex off — ok',
);
