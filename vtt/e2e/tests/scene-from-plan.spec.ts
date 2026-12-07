import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { enterEditor, openAs, resetScene, setViewAndSettle } from './helpers';

test.beforeEach(async ({ page }) => resetScene(page));

test('a scene generated from a floor plan imports in the editor (skill cenario-de-imagem)', async ({ browser }, info) => {
  const out = info.outputPath('casa.scene.json');
  const server = fileURLToPath(new URL('../../apps/server', import.meta.url));
  // SCENE_PLAN=<absolute path> previews another plan (skill cenario-de-imagem); default: the example plan.
  const plan = process.env.SCENE_PLAN ?? 'scripts/examples/planta-exemplo.json';
  execFileSync('pnpm', ['exec', 'tsx', 'scripts/scene-from-plan.ts', plan, out], { cwd: server });
  const gm = await openAs(browser, 'gm-1');
  await enterEditor(gm);
  const chooser = gm.waitForEvent('filechooser');
  await gm.getByRole('button', { name: 'Importar JSON' }).click();
  await (await chooser).setFiles(out);
  await expect(gm.locator('.log li').first()).toContainText('Importado');
  await setViewAndSettle(gm, 'top');
  await gm.screenshot({ path: 'test-results/scene-from-plan.png' });
  await setViewAndSettle(gm, 'iso');
  await gm.screenshot({ path: 'test-results/scene-from-plan-iso.png' });
});
