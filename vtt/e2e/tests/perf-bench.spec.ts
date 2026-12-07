import { expect, test, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { linuxOffloadPlan, linuxOzoneSwitch, readLinuxFacts } from '../../apps/desktop/src/gpu';
import { enterEditor, openAs, openTab, publish, resetScene, setViewAndSettle } from './helpers';

/**
 * Render benchmark (VTT-061, desktop plan phase 1). Opt-in: PERF=1 [PERF_SCENE=<scenario folder>] [PERF_LABEL=<name>].
 * Loads a scenario folder (one *.scene.json + assets/<id>/{asset.json,model.glb}) as the GM, publishes it and measures
 * the player view: frames rendered and rAF frame times while idle and while orbiting, plus renderer counters.
 * Results: e2e/.tmp/perf/<label>.json (compare runs before/after each optimization).
 */
const RUN = process.env.PERF === '1';
const SCENE_DIR = process.env.PERF_SCENE ?? fileURLToPath(new URL('../../cenarios/necroterio/hd', import.meta.url));

test.skip(!RUN, 'benchmark: rode com PERF=1');
// Uncapped frame rate (no vsync) so the numbers show the real headroom. PERF_GPU=dedicada applies the same PRIME
// offload as the desktop app (apps/desktop/src/gpu.ts) to compare GPUs on a hybrid laptop.
{
  const args = ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'];
  let env: Record<string, string> | undefined;
  if (process.env.PERF_GPU === 'dedicada') {
    const plan = linuxOffloadPlan(readLinuxFacts(), 'auto');
    const ozone = linuxOzoneSwitch(plan, process.env);
    args.push(`--${ozone.name}=${ozone.value}`);
    env = { ...process.env, ...plan.env } as Record<string, string>;
  }
  test.use({ launchOptions: { args, ...(env ? { env } : {}) }, deviceScaleFactor: Number(process.env.PERF_DPR ?? 1) }); // PERF_DPR=2: HiDPI screen
}
test.beforeEach(async ({ page }) => resetScene(page));

type Sample = Awaited<ReturnType<typeof sample>>;

async function sample(page: Page, ms: number, during?: () => Promise<void>) {
  const run = page.evaluate(
    (ms) =>
      new Promise<Record<string, unknown>>((resolve) => {
        const probe = (window as any).__vttProbe;
        const deltas: number[] = [];
        const f0 = probe.perf().frame as number;
        let last = performance.now();
        const end = last + ms;
        const tick = (t: number) => {
          deltas.push(t - last);
          last = t;
          if (t < end) return requestAnimationFrame(tick);
          const p = probe.perf();
          deltas.sort((a, b) => a - b);
          const q = (k: number) => Math.round(deltas[Math.min(deltas.length - 1, Math.floor(deltas.length * k))]! * 10) / 10;
          const mem = (performance as any).memory;
          resolve({
            renderedFps: Math.round(((p.frame - f0) / ms) * 1000 * 10) / 10,
            rafFps: Math.round((deltas.length / ms) * 1000 * 10) / 10,
            frameMsP50: q(0.5),
            frameMsP95: q(0.95),
            frameMsMax: Math.round(deltas[deltas.length - 1]! * 10) / 10,
            calls: p.calls,
            triangles: p.triangles,
            geometries: p.geometries,
            textures: p.textures,
            programs: p.programs,
            dpr: p.dpr,
            heapMB: mem ? Math.round(mem.usedJSHeapSize / 1048576) : null,
            gpu: p.gpu,
          });
        };
        requestAnimationFrame(tick);
      }),
    ms,
  );
  if (during) await during();
  return run;
}

/** Waits until the models stop arriving (geometry/texture counts stable for 2 s). */
async function waitLoaded(page: Page): Promise<number> {
  const t0 = Date.now();
  let last = '';
  let stableSince = Date.now();
  while (Date.now() - t0 < 120_000) {
    await page.waitForTimeout(250);
    const p = await page.evaluate(() => (window as any).__vttProbe.perf());
    const key = `${p.geometries}/${p.textures}`;
    if (key !== last) {
      last = key;
      stableSince = Date.now();
    } else if (Date.now() - stableSince > 2000) return Date.now() - t0 - 2000;
  }
  throw new Error('modelos não terminaram de carregar em 120 s');
}

async function orbit(page: Page, ms: number): Promise<void> {
  const box = (await page.locator('canvas').first().boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  const end = Date.now() + ms;
  for (let i = 0; Date.now() < end; i++) {
    await page.mouse.move(cx + Math.sin(i / 8) * 300, cy + Math.cos(i / 11) * 60, { steps: 2 });
  }
  await page.mouse.up();
}

test('render benchmark of a scenario folder (VTT-061)', async ({ browser }, info) => {
  test.setTimeout(300_000);
  const scene = readdirSync(SCENE_DIR).filter((f) => f.endsWith('.scene.json'));
  expect(scene, 'a pasta precisa de exatamente um *.scene.json').toHaveLength(1);
  const gm = await openAs(browser, 'gm-1');
  const { token } = await (await gm.request.post('/api/dev/login', { data: { userId: 'gm-1' } })).json();
  const assetsDir = join(SCENE_DIR, 'assets');
  let bytes = 0;
  for (const id of existsSync(assetsDir) ? readdirSync(assetsDir) : []) {
    const dir = join(assetsDir, id);
    if (!existsSync(join(dir, 'asset.json'))) continue;
    const model = readFileSync(join(dir, 'model.glb'));
    bytes += model.byteLength;
    const r = await gm.request.post('/api/assets', {
      headers: { authorization: `Bearer ${token}` },
      multipart: { manifest: readFileSync(join(dir, 'asset.json'), 'utf8'), model: { name: 'model.glb', mimeType: 'model/gltf-binary', buffer: model } },
    });
    expect(r.ok(), `${id}: ${await r.text()}`).toBe(true);
  }
  await enterEditor(gm);
  const chooser = gm.waitForEvent('filechooser');
  await openTab(gm, 'Cena');
  await gm.getByRole('button', { name: 'Importar JSON' }).click();
  await (await chooser).setFiles(join(SCENE_DIR, scene[0]!));
  await expect(gm.locator('.log li').first()).toContainText('Importado');
  await publish(gm);
  await gm.getByRole('button', { name: 'Sair do editor' }).click();

  const t0 = Date.now();
  await setViewAndSettle(gm, 'iso');
  const loadMs = await waitLoaded(gm);
  const results: Record<string, Sample | number | string> = { label: process.env.PERF_LABEL ?? info.project.name, loadMs, modelMB: Math.round(bytes / 1048576) };
  await gm.waitForTimeout(2000); // camera transitions ease out for a while after the position looks settled
  results.isoParado = await sample(gm, 4000);
  results.pickMs = await gm.evaluate(() => (window as any).__vttProbe.pickMs());
  results.isoOrbitando = await sample(gm, 6000, () => orbit(gm, 5500));
  // PERF_EXPERIMENTS='{"name":"js run in the page (has __vttProbe.gl)"}': one extra orbit sample per experiment.
  for (const [name, js] of Object.entries(JSON.parse(process.env.PERF_EXPERIMENTS ?? '{}') as Record<string, string>)) {
    await gm.evaluate(js);
    await gm.waitForTimeout(500);
    results[`exp:${name}`] = await sample(gm, 6000, () => orbit(gm, 5500));
  }
  await setViewAndSettle(gm, 'top');
  await gm.waitForTimeout(2000);
  results.topoParado = await sample(gm, 4000);
  results.totalMs = Date.now() - t0;

  const out = fileURLToPath(new URL('../.tmp/perf/', import.meta.url));
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, `${results.label}.json`), JSON.stringify(results, null, 2));
  await gm.screenshot({ path: join(out, `${results.label}.png`) });
  console.log(JSON.stringify(results, null, 2));
});
