import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// `npm run dev` forwards API calls to a watchdog on this machine.
// Point WATCHDOG_DEV_API somewhere else if yours listens on another address.
const api = process.env['WATCHDOG_DEV_API'] ?? 'http://127.0.0.1:4100';
const proxy = { '/api/admin/watchdog': { target: api } };

export default defineConfig({
  plugins: [react()],
  server: { host: '127.0.0.1', proxy },
  preview: { host: '127.0.0.1', proxy },
  build: { sourcemap: false, assetsInlineLimit: 0 },
  test: { environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'], restoreMocks: true },
});
