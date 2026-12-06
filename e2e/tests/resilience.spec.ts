import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

/**
 * Server outages (formerly tools/visual-check/mp-reconnect + mp-late-server). Uses its own server (:8798, own DB)
 * and client (:5184) so it can stop and restart the server without touching the shared one.
 */
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const TMP = fileURLToPath(new URL('../.tmp/resilience/', import.meta.url));
const DB = `${TMP}vtt.sqlite`;
const SERVER = 'http://127.0.0.1:8798';
const CLIENT = 'http://127.0.0.1:5184';
let server: ChildProcess | null = null;
let client: ChildProcess | null = null;

const run = (args: string[], env: Record<string, string>) =>
  spawn('pnpm', args, { cwd: ROOT, env: { ...process.env, ...env }, stdio: 'ignore', detached: true });
const stop = async (p: ChildProcess | null) => {
  if (!p?.pid) return;
  try {
    process.kill(-p.pid, 'SIGTERM'); // whole process group (pnpm → tsx/vite)
  } catch {
    // already gone
  }
  await new Promise((r) => setTimeout(r, 800));
};
async function waitFor(url: string, timeoutMs = 30_000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`timeout waiting for ${url}`);
}
const startServer = async () => {
  server = run(['--filter', '@vtt/server', 'exec', 'tsx', 'src/main.ts'], { PORT: '8798', VTT_DB: DB, VTT_ASSETS: DB.replace(/vtt\.sqlite$/, 'assets'), VTT_DEV_AUTH: '1' });
  await waitFor(`${SERVER}/api/health`);
};

test.beforeAll(async () => {
  rmSync(TMP, { recursive: true, force: true });
  mkdirSync(TMP, { recursive: true });
  client = run(['--filter', '@vtt/client', 'exec', 'vite', '--port', '5184', '--strictPort', '--bypass-lock'], { VTT_SERVER_URL: SERVER });
  await waitFor(CLIENT);
});
test.afterAll(async () => {
  await stop(server);
  await stop(client);
});

test('client opened before the server recovers when it starts; reconnects after a restart with state preserved', async ({ page }) => {
  const status = page.locator('.conn');
  await page.goto(`${CLIENT}/?user=player-b`);
  await expect(page.getByText(/Conectando|Sem conexão/)).toBeVisible();
  await startServer();
  await expect(status).toHaveText('Online', { timeout: 30_000 });
  const revision = await page.locator('.mono').first().textContent();

  await stop(server);
  await expect(status).not.toHaveText('Online', { timeout: 15_000 });
  await startServer();
  await expect(status).toHaveText('Online', { timeout: 30_000 });
  await expect(page.locator('.mono').first()).toHaveText(revision!);
});
