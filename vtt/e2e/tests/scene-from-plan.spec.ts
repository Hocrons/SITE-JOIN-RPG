import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { enterEditor, openAs, resetScene, setViewAndSettle, openTab } from './helpers';

test.beforeEach(async ({ page }) => resetScene(page));

test('a scene generated from a floor plan imports in the editor (skill cenario-de-imagem)', async ({ browser }, info) => {
  const out = info.outputPath('casa.scene.json');
  const server = fileURLToPath(new URL('../../apps/server', import.meta.url));
  // SCENE_PLAN=<absolute path> previews another plan (skill cenario-de-imagem); default: the example plan.
  const plan = process.env.SCENE_PLAN ?? 'scripts/examples/planta-exemplo.json';
  execFileSync('pnpm', ['exec', 'tsx', 'scripts/scene-from-plan.ts', plan, out], { cwd: server });
  const gm = await openAs(browser, 'gm-1');
  // SCENE_ASSETS=<folder of asset packages> uploads them first, so props placed from assets render in the preview.
  const assetsDir = process.env.SCENE_ASSETS;
  if (assetsDir) {
    const { token } = await (await gm.request.post('/api/dev/login', { data: { userId: 'gm-1' } })).json();
    for (const id of readdirSync(assetsDir)) {
      const dir = join(assetsDir, id);
      if (!existsSync(join(dir, 'asset.json'))) continue;
      const r = await gm.request.post('/api/assets', {
        headers: { authorization: `Bearer ${token}` },
        multipart: {
          manifest: readFileSync(join(dir, 'asset.json'), 'utf8'),
          model: { name: 'model.glb', mimeType: 'model/gltf-binary', buffer: readFileSync(join(dir, 'model.glb')) },
        },
      });
      expect(r.ok(), `${id}: ${await r.text()}`).toBe(true);
    }
  }
  await enterEditor(gm);
  const chooser = gm.waitForEvent('filechooser');
  await openTab(gm, 'Cena');
  await gm.getByRole('button', { name: 'Importar JSON' }).click();
  await (await chooser).setFiles(out);
  await expect(gm.locator('.log li').first()).toContainText('Importado');
  await setViewAndSettle(gm, 'top');
  await gm.screenshot({ path: 'test-results/scene-from-plan.png' });
  await setViewAndSettle(gm, 'iso');
  await gm.screenshot({ path: 'test-results/scene-from-plan-iso.png' });
});
