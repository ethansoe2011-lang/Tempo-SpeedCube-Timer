/**
 * The service-worker behaviour a publish depends on, defined once.
 *
 * `vite.config.ts` builds these values into the Workbox config, and
 * `scripts/check-service-worker.mjs` reads the generated worker back and requires them — so the
 * check cannot pass by repeating a name the app no longer uses, and the config cannot quietly change
 * a cache, a timeout or the offline fallback without the build failing.
 *
 * Two of these are not Worker options but parts of the same guarantee: `skipWaiting` and
 * `clientsClaim` are what let a new worker take over behind an already-open tab. With either one off,
 * the worker that was in control keeps answering and a publish never arrives until the tab is closed.
 * Setting one to `false` here fails the build, because the generated worker then stops calling it.
 */
export const serviceWorkerContract = Object.freeze({
  skipWaiting: true,
  clientsClaim: true,
  /** Navigations are network-first into this cache, so a deploy lands on the next load. */
  navigationCacheName: 'tempo-pages',
  /** How long a navigation waits for the network before the precached shell answers instead. */
  navigationTimeoutSeconds: 3,
  /** The precached shell used when the network fails or times out. */
  offlineFallbackUrl: '/index.html',
});
