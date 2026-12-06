import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';

const DB = fileURLToPath(new URL('./.tmp/e2e.sqlite', import.meta.url));

/**
 * Browser E2E suite (VTT-029). Starts its own server (fresh SQLite under .tmp/) and client on ports distinct from
 * `pnpm dev`. Tests share one server and run serially; each test resets the sample scene via the dev-only endpoint.
 */
const SERVER_PORT = 8797;
const CLIENT_PORT = 5183;

export default defineConfig({
  testDir: './tests',
  workers: 1,
  fullyParallel: false,
  timeout: 60_000,
  retries: 0,
  reporter: [['list']],
  outputDir: '.tmp/results',
  use: {
    baseURL: `http://127.0.0.1:${CLIENT_PORT}`,
    viewport: { width: 1600, height: 1000 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'firefox', use: { browserName: 'firefox' } },
    {
      name: 'chromium',
      // Use the real GPU through ANGLE/GL; the default headless SwiftShader is too slow for the 3D view.
      use: { browserName: 'chromium', launchOptions: { args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'] } },
    },
  ],
  webServer: [
    {
      command: `node -e "for (const s of ['', '-wal', '-shm']) require('fs').rmSync(process.env.VTT_DB + s, { force: true })" && pnpm --filter @vtt/server exec tsx src/main.ts`,
      env: { PORT: String(SERVER_PORT), VTT_DB: DB, VTT_ASSETS: fileURLToPath(new URL('./.tmp/assets', import.meta.url)), VTT_DEV_AUTH: '1' },
      url: `http://127.0.0.1:${SERVER_PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: `pnpm --filter @vtt/client exec vite --port ${CLIENT_PORT} --strictPort --bypass-lock`,
      env: { VTT_SERVER_URL: `http://127.0.0.1:${SERVER_PORT}` },
      url: `http://127.0.0.1:${CLIENT_PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
