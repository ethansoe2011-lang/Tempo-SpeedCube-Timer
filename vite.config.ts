import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fakeAccountApi } from './dev/fake-account';

export default defineConfig({
  // `fakeAccountApi` only applies in serve mode: it stands in for the Worker's account API so
  // the signed-in merge can be tested locally without a real sign-in.
  plugins: [react(), fakeAccountApi()],
  server: { host: '127.0.0.1', port: 5173 },
});
