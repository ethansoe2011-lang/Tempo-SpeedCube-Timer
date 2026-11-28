#!/usr/bin/env node
/**
 * Fails the build when a publish would no longer reach the next load without reloading an open page.
 *
 * That guarantee lives entirely in generated output — a Workbox option the plugin turns into a route,
 * and a registration script the plugin writes into `index.html`. Both are easy to lose without
 * noticing: an option that looks unrelated puts the precached shell back in front of the network, a
 * flipped `registerType` makes the generated registration reload the page, and a dropped
 * `skipWaiting` or `clientsClaim` leaves the old worker in control of an open tab. The only symptom
 * is that the published build is invisible for a load, or until the tab is closed.
 *
 * So this check reads the build output itself, after `vite build`:
 *   1. the worker calls `skipWaiting()` and `clientsClaim()`, so a new worker takes over behind an
 *      open tab instead of waiting for it to close;
 *   2. exactly one route matches navigations, its handler is NetworkFirst into the contract's cache
 *      with the contract's timeout, it falls back to the contract's precached shell, and that shell
 *      is in the precache manifest;
 *   3. no precache-bound navigation handler (`NavigationRoute` / `createHandlerBoundToURL`, which is
 *      what `navigateFallback` generates) and no cache-only handler answers a navigation;
 *   4. the precache is registered with `directoryIndex: null`, so `/` is not resolved onto the
 *      precached shell before the network is asked;
 *   5. the registration script `index.html` actually loads never reloads, redirects or replaces the
 *      open page.
 *
 * The cache name, timeout, offline fallback and both takeover flags come from
 * `scripts/service-worker-contract.mjs`, the same module `vite.config.ts` builds from. Route
 * matchers are read out of the bundled worker by balancing parentheses, so the generator's
 * minified names, quote styles and whitespace do not matter.
 *
 * SW_CHECK_DIR overrides the build output directory (default `dist`); the self-test builds copies
 * there with one part of the behaviour reverted.
 */
import { readFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serviceWorkerContract } from './service-worker-contract.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const distDir = resolve(root, process.env.SW_CHECK_DIR ?? 'dist');
const label = (path) => (path.startsWith(root) ? relative(root, path) : path);

const { navigationCacheName, navigationTimeoutSeconds, offlineFallbackUrl } = serviceWorkerContract;

/** Handlers that answer from the cache rather than asking the network. */
const NOT_NETWORK_FIRST = ['CacheFirst', 'StaleWhileRevalidate', 'CacheOnly', 'NetworkOnly'];

/** Ways a registration script can throw away the page a solve is running in. */
const RELOADS = [
  [/location\s*\.\s*reload\s*\(/, 'location.reload()'],
  [/location\s*\.\s*replace\s*\(/, 'location.replace()'],
  [/location\s*\.\s*assign\s*\(/, 'location.assign()'],
  [/location\s*\.\s*href\s*=/, 'location.href ='],
  [/history\s*\.\s*go\s*\(/, 'history.go()'],
  [/\b(?:window|self|top)\s*\.\s*location\s*=/, 'window.location ='],
];

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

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

/**
 * The registration script the built page loads: the plugin's own tag, read from `index.html`, so the
 * check follows an inline registration too instead of guessing at a file name.
 */
const registrationScript = async () => {
  const indexPath = join(distDir, 'index.html');
  const html = await readFile(indexPath, 'utf8');
  const tag = /<script\b([^>]*\bid=["']vite-plugin-pwa:register-sw["'][^>]*)>([\s\S]*?)<\/script>/i.exec(html);
  if (!tag) {
    throw new Error(
      `index.html has no vite-plugin-pwa:register-sw script, so the check cannot see the registration — ` +
        'if registration moved, point this check at it',
    );
  }
  const src = /\bsrc=["']([^"']+)["']/.exec(tag[1])?.[1];
  if (!src) return { source: 'the inline registration', text: tag[2] };
  const scriptPath = join(distDir, src.replace(/^\//, ''));
  return { source: label(scriptPath), text: await readFile(scriptPath, 'utf8') };
};

// The contract itself has to be usable before anything can be looked for in it.
if (typeof navigationCacheName !== 'string' || navigationCacheName.trim() === '') {
  fail('serviceWorkerContract.navigationCacheName must be a non-empty string');
}
if (!Number.isFinite(navigationTimeoutSeconds) || navigationTimeoutSeconds <= 0) {
  fail('serviceWorkerContract.navigationTimeoutSeconds must be a positive number of seconds');
}
if (typeof offlineFallbackUrl !== 'string' || !offlineFallbackUrl.startsWith('/')) {
  fail(`serviceWorkerContract.offlineFallbackUrl must be a root-relative path (got ${offlineFallbackUrl})`);
}

let code = '';
try {
  code = await readFile(join(distDir, 'sw.js'), 'utf8');
} catch (error) {
  fail(`could not read ${label(join(distDir, 'sw.js'))} (${error?.code ?? error?.message}) — run \`vite build\` first`);
}

if (code.length > 0) {
  const compact = code.replace(/\s+/g, '');
  const calls = routeCalls(compact);
  const navigationCalls = calls.filter((call) => /["'`]navigate["'`]/.test(call) && /\.mode\b/.test(call));

  // 1. A new worker has to take over behind an open tab, or a publish waits for that tab to close.
  if (!/\.skipWaiting\(\)/.test(compact)) {
    fail('the worker never calls skipWaiting(), so a new worker waits for every open tab to close before it can activate');
  }
  if (!/\.clientsClaim\(\)/.test(compact)) {
    fail('the worker never calls clientsClaim(), so an open tab keeps being served by the worker it started with');
  }

  // 2. One route answers navigations, and it asks the network first.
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

    if (!new RegExp(`cacheName:["'\`]${escape(navigationCacheName)}["'\`]`).test(navigation)) {
      fail(`the navigation route is not cached as "${navigationCacheName}" (serviceWorkerContract.navigationCacheName)`);
    }

    if (!new RegExp(`networkTimeoutSeconds:${navigationTimeoutSeconds}(?![0-9.])`).test(navigation)) {
      fail(
        `the navigation route has no ${navigationTimeoutSeconds}s network timeout ` +
          '(serviceWorkerContract.navigationTimeoutSeconds), so a slow network would never fall back',
      );
    }

    // The offline shell has to be the precached contract URL, and has to actually be precached.
    if (
      !new RegExp(`PrecacheFallbackPlugin\\(\\{fallbackURL:["'\`]${escape(offlineFallbackUrl)}["'\`]`).test(navigation)
    ) {
      fail(
        `the navigation route has no PrecacheFallbackPlugin for ${offlineFallbackUrl} ` +
          '(serviceWorkerContract.offlineFallbackUrl), so the app would not open offline',
      );
    }
    if (!new RegExp(`url:["'\`]${escape(offlineFallbackUrl.replace(/^\//, ''))}["'\`]`).test(compact)) {
      fail(`${offlineFallbackUrl} is not in the precache manifest, so the offline fallback would 404`);
    }
  }

  // 3. No navigation handler bound to the precache, which is what `navigateFallback` generates.
  for (const marker of ['createHandlerBoundToURL', 'NavigationRoute']) {
    if (compact.includes(marker)) {
      fail(`the worker contains ${marker}, which answers navigations from the precache (set navigateFallback: null)`);
    }
  }

  // 4. `/` must not resolve onto the precached shell before the network is asked.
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

// 5. Registering the worker must never reload, redirect or replace the page a solve is running in.
if (code.length > 0) {
  try {
    const registration = await registrationScript();
    if (!/serviceWorker\s*\.\s*register\s*\(/.test(registration.text)) {
      fail(`${registration.source} does not call serviceWorker.register(…) — the check cannot see a registration`);
    }
    for (const [pattern, written] of RELOADS) {
      if (pattern.test(registration.text)) {
        fail(`${registration.source} calls ${written}, which would reload an open page in the middle of a solve`);
      }
    }
  } catch (error) {
    fail(`could not read the worker registration: ${error?.message ?? error}`);
  }
}

if (failures.length > 0) {
  console.error(
    `\ncheck-sw: ${failures.length} problem(s). The publish path is defined in vite.config.ts and\n` +
      'scripts/service-worker-contract.mjs; see "Offline, installing, and the save queue" in README.md.',
  );
  process.exit(1);
}

console.log(
  `check-sw: skipWaiting + clientsClaim, navigations network-first (${navigationCacheName}, ` +
    `${navigationTimeoutSeconds}s, ${offlineFallbackUrl} fallback), no precache navigation handler, ` +
    'no directoryIndex mapping, registration never reloads the page — ok',
);
