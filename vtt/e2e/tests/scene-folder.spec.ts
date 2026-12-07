import { expect, test } from '@playwright/test';
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { draft, enterEditor, openAs, resetScene, setViewAndSettle, openTab } from './helpers';

test.beforeEach(async ({ page }) => resetScene(page));

test('scene folder: one import uploads every model and places them (skill cenario-de-imagem)', async ({ browser }, info) => {
  const dir = info.outputPath('casa');
  mkdirSync(join(dir, 'assets'), { recursive: true });
  cpSync(fileURLToPath(new URL('../../assets/reference/gaveteiro-antigo/', import.meta.url)), join(dir, 'assets', 'gaveteiro-antigo'), { recursive: true });
  writeFileSync(
    join(dir, 'planta.json'),
    JSON.stringify({
      name: 'Casa com móveis',
      floors: [
        {
          name: 'Térreo',
          rooms: [{ name: 'Sala', rect: [0, 0, 6, 4], hidden: false }],
          walls: [{ points: [[0, 0], [6, 0], [6, 4], [0, 4]], closed: true, exterior: true }],
          doors: [[3, 4]],
          props: [
            { name: 'Gaveteiro 1', at: [1, 0.5], asset: 'assets/gaveteiro-antigo' },
            { name: 'Gaveteiro 2', at: [5, 0.5], asset: 'assets/gaveteiro-antigo' },
          ],
        },
      ],
    }),
  );
  const server = fileURLToPath(new URL('../../apps/server', import.meta.url));
  execFileSync('pnpm', ['exec', 'tsx', 'scripts/scene-from-plan.ts', join(dir, 'planta.json'), join(dir, 'casa.scene.json')], { cwd: server });

  const gm = await openAs(browser, 'gm-1');
  await enterEditor(gm);
  const chooser = gm.waitForEvent('filechooser');
  await openTab(gm, 'Cena');
  await gm.getByRole('button', { name: 'Importar pasta do cenário' }).click();
  await (await chooser).setFiles(dir);
  await expect(gm.locator('.log li').filter({ hasText: 'Pasta importada' })).toContainText('1 de 1 modelos 3D enviados');
  const placed = Object.values((await draft(gm)).entities).filter((e: any) => e.visual?.kind === 'asset' && !e.parentId);
  expect(placed.map((e: any) => e.name).sort()).toEqual(['Gaveteiro 1', 'Gaveteiro 2']);
  const { token } = await (await gm.request.post('/api/dev/login', { data: { userId: 'gm-1' } })).json();
  const { assets } = await (await gm.request.get('/api/assets', { headers: { authorization: `Bearer ${token}` } })).json();
  const latest = assets.find((a: any) => a.id === 'gaveteiro-antigo').version;
  expect(placed.every((e: any) => e.visual.version === latest)).toBe(true);
  await setViewAndSettle(gm, 'iso');
  await gm.screenshot({ path: 'test-results/scene-folder.png' });
});
