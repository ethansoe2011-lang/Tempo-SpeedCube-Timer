import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fakeAccountApi } from './dev/fake-account';
import { serviceWorkerContract } from './scripts/service-worker-contract.mjs';

export default defineConfig({
  // `fakeAccountApi` only applies in serve mode: it stands in for the Worker's account API so
  // the signed-in merge can be tested locally without a real sign-in.
  plugins: [
    react(),
    fakeAccountApi(),
    // Offline-first: the shell, its chunks and the bundled scramble generator are precached, so a
    // session at a venue with no signal still opens and still gives random-state scrambles.
    VitePWA({
      // A prompt-style registration means the app never reloads itself, so a deployment cannot
      // interrupt a solve. skipWaiting and clientsClaim below are what make the *next* load the new
      // build: without them a freshly installed worker waits for every tab to close first, and a
      // tab that stays open blocks the update indefinitely.
      registerType: 'prompt',
      // The manifest's own icons are precached by the plugin; `includeAssets` adds the rest of the
      // icon set, so the installed app still has its icons offline.
      includeAssets: ['icon.svg', 'icon-180.png'],
      manifest: {
        name: 'Tempo — Speedcubing Timer',
        short_name: 'Tempo',
        description: 'A fast, quiet speedcubing timer with WCA random-state scrambles, sessions and rolling averages.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#08090b',
        theme_color: '#08090b',
        // PNGs first: they are what Android, desktop Chrome and iOS 16.4–18 use. iOS picks the
        // `apple-touch-icon` link in `index.html` ahead of any of these, and only iOS 26 draws an
        // SVG manifest icon, so the SVG is kept for the browsers that do rather than relied on.
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,webmanifest}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        // Take over as soon as the new worker is installed instead of waiting for every tab to
        // close. Nothing reloads the open page: it keeps the code it already loaded, and the reload
        // the user makes next is served by the new worker.
        // The takeover flags, the navigation cache, its timeout and the offline shell all live in
        // `scripts/service-worker-contract.mjs`, which `npm run check:sw` reads back out of the
        // generated worker — so changing one here and not there cannot pass the build.
        skipWaiting: serviceWorkerContract.skipWaiting,
        clientsClaim: serviceWorkerContract.clientsClaim,
        cleanupOutdatedCaches: true,
        // The shell is precached for offline use, but serving it cache-first is what made a deploy
        // invisible for one load: the worker that was still in control answered the navigation from
        // its own precache. Navigations now go to the network first — assets are content-hashed, so
        // current HTML is what pulls current code — and fall back to the precached shell only when
        // the network fails or is slower than the timeout, which is what keeps the timer usable
        // offline (and at a venue with barely any signal).
        //
        // `navigateFallback` is off on purpose: workbox registers that route before runtime-caching
        // routes, so a precached shell would keep answering navigations ahead of the one below (it
        // defaults to `index.html`). The offline shell comes from `precacheFallback` on that route
        // instead — same behaviour, but only once the network has actually failed.
        navigateFallback: null as unknown as string,
        // Same reason for `directoryIndex`: the precache route maps `/` onto the precached
        // `index.html`, and it is registered first, so without this the shell answers navigations
        // before the network is ever asked. `/index.html` stays precached for the fallback above.
        directoryIndex: null as unknown as string,
        runtimeCaching: [
          {
            urlPattern: ({ request, url }) =>
              request.mode === 'navigate' && !url.pathname.startsWith('/api/') && !url.pathname.startsWith('/auth/'),
            handler: 'NetworkFirst',
            options: {
              cacheName: serviceWorkerContract.navigationCacheName,
              networkTimeoutSeconds: serviceWorkerContract.navigationTimeoutSeconds,
              expiration: { maxEntries: 8 },
              precacheFallback: { fallbackURL: serviceWorkerContract.offlineFallbackUrl },
            },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  server: { host: '127.0.0.1', port: 5173 },
});
