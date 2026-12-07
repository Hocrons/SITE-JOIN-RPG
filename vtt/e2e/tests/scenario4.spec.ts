import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { clickWorld, draft, enterEditor, openAs, publish, resetScene, setViewAndSettle, openTab } from './helpers';

test.beforeEach(async ({ page }) => resetScene(page));

const REF = new URL('../../assets/reference/gaveteiro-antigo/', import.meta.url);
const MANIFEST = readFileSync(new URL('asset.json', REF));
const GLB = readFileSync(new URL('model.glb', REF));
const world = (page: Page) => page.evaluate(() => (window as any).__vttDebug.world);
const file = (name: string, buffer: Buffer, mimeType: string) => ({ name, mimeType, buffer });

test('scenario 4: import GLB + asset.json, validate, prefab, two independent instances, reload (M4)', async ({ browser }) => {
  const gm = await openAs(browser, 'gm-1');
  const b = await openAs(browser, 'player-b');
  await enterEditor(gm);
  await openTab(gm, 'Biblioteca');
  const panel = gm.locator('section.assets');
  await panel.getByText('Importar asset').click();

  // Unsafe path in the manifest: useful error, nothing stored.
  const bad = JSON.parse(MANIFEST.toString());
  bad.file = '../../segredo.glb';
  await panel.getByLabel('Manifesto (asset.json)').setInputFiles(file('asset.json', Buffer.from(JSON.stringify(bad)), 'application/json'));
  await panel.getByLabel('Modelo (.glb)').setInputFiles(file('model.glb', GLB, 'model/gltf-binary'));
  await panel.getByRole('button', { name: 'Validar' }).click();
  await expect(panel.getByRole('alert')).toContainText('caminho relativo');
  await expect(panel.getByRole('button', { name: 'Enviar para a biblioteca' })).toBeDisabled();

  await panel.getByLabel('Manifesto (asset.json)').setInputFiles(file('asset.json', MANIFEST, 'application/json'));
  await panel.getByRole('button', { name: 'Validar' }).click();
  await expect(panel.getByText('Validado, sem avisos.')).toBeVisible();
  await expect(panel.getByText(/Nós: Gaveteiro, Body, Door, Drawer/)).toBeVisible();
  await panel.getByRole('button', { name: 'Enviar para a biblioteca' }).click();
  const row = panel.locator('.prefab-list li', { hasText: 'Gaveteiro antigo' });
  await expect(row).toContainText('v1');

  // Asset → prefab → two placements in the (revealed) living room.
  await row.getByRole('button', { name: 'Criar prefab' }).click();
  const prefabRow = gm.locator('section.prefabs .prefab-list li', { hasText: 'Gaveteiro antigo' });
  await expect(prefabRow).toBeVisible();
  const ids0 = new Set(Object.keys((await draft(gm)).entities));
  // Top view: the first copy must not hide the floor point of the second.
  await setViewAndSettle(gm, 'top');
  for (const p of [[-4.3, 0, 2.6], [-3.2, 0, 2.6]] as const) {
    await prefabRow.getByRole('button', { name: 'Colocar' }).click();
    await clickWorld(gm, [...p]);
  }
  const roots = Object.values((await draft(gm)).entities).filter((e: any) => !ids0.has(e.id) && e.parentId === null) as any[];
  expect(roots).toHaveLength(2);
  for (const r of roots) {
    expect(r.visual).toMatchObject({ kind: 'asset', assetId: 'gaveteiro-antigo', version: 1, exclude: ['Door', 'Drawer'] });
    expect(r.regionId).toBe('r-sala');
  }

  const glbForB = b.waitForResponse((r) => r.url().includes('/api/assets/gaveteiro-antigo/1/model.glb'));
  await publish(gm);
  expect((await glbForB).status()).toBe(200);
  await expect.poll(async () => Object.keys((await world(b)).entities).filter((id) => id.startsWith(roots[0].id)).length).toBe(3);

  // B opens one drawer: the other copy stays closed (independent runtime state).
  const [d1, d2] = roots.map((r) => `${r.id}--part-2`);
  await b.evaluate((id) => (window as any).__vttDebug.dispatch({ type: 'open', entityId: id }, 'open'), d1);
  await expect.poll(async () => (await world(b)).entities[d1].components.openable.isOpen).toBe(true);
  expect((await world(b)).entities[d2].components.openable.isOpen).toBe(false);
  await b.waitForTimeout(800);
  await b.screenshot({ path: '.tmp/shots/scenario4-b.png' });

  // Reload: scene, asset references and runtime state persist; the library still lists the asset.
  await gm.reload();
  await expect(gm.locator('.mono')).toContainText('entidades', { timeout: 20_000 });
  const w = await world(gm);
  expect(w.entities[roots[1].id].visual.assetId).toBe('gaveteiro-antigo');
  expect(w.entities[d1].components.openable.isOpen).toBe(true);
  await enterEditor(gm);
  await openTab(gm, 'Biblioteca');
  await expect(gm.locator('section.assets .prefab-list li', { hasText: 'Gaveteiro antigo' })).toBeVisible();
});
