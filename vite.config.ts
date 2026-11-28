import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fakeAccountApi } from './dev/fake-account';

export default defineConfig({
  // `fakeAccountApi` only applies in serve mode: it stands in for the Worker's account API so
  // the signed-in merge can be tested locally without a real sign-in.
  plugins: [
    react(),
    fakeAccountApi(),
    // Offline-first: the shell, its chunks and the bundled scramble generator are precached, so a
    // session at a venue with no signal still opens and still gives random-state scrambles.
    VitePWA({
      // A prompt-style update means a new deployment never reloads the page mid-solve; it takes
      // over on the next normal load.
      registerType: 'prompt',
      includeAssets: ['icon.svg'],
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
        icons: [
          { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,webmanifest}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        // Account and sign-in traffic must always reach the network, never the cache.
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/auth\//],
        cleanupOutdatedCaches: true,
      },
      devOptions: { enabled: false },
    }),
  ],
  server: { host: '127.0.0.1', port: 5173 },
});
