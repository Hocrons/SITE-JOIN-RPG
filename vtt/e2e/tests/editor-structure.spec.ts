import { expect, test } from '@playwright/test';
import { clickWorld, draft, enterEditor, openAs, resetScene, select, openTab } from './helpers';

test.beforeEach(async ({ page }) => resetScene(page));

test('floor height, room region, close opening, and layers (VTT-038/032c/036b)', async ({ browser }) => {
  const gm = await openAs(browser, 'gm-1');
  await enterEditor(gm);
  const d0 = await draft(gm);
  const f1 = d0.floors.find((f: any) => f.id === 'floor-1');

  // Floor height: floors above shift
  await openTab(gm, 'Cena');
  const height = gm.getByLabel(/Pé-direito — Térreo/);
  await height.fill('3.5');
  await height.press('Enter');
  await expect.poll(async () => (await draft(gm)).floors.find((f: any) => f.id === 'floor-1').elevation).toBeCloseTo(f1.elevation + 0.5);

  // Room region: the living room becomes a new hidden region, with what stands on it
  await select(gm, 'slab-sala');
  await openTab(gm, 'Propriedades');
  await gm.getByLabel(/Região do cômodo/).selectOption({ label: 'Nova região (oculta dos jogadores)' });
  await expect.poll(async () => (await draft(gm)).entities['slab-sala'].regionId).not.toBe('r-sala');
  const d1 = await draft(gm);
  const newRegion = d1.entities['slab-sala'].regionId;
  expect(d1.regions[newRegion].revealedTo).toEqual([]);
  expect(d1.entities['table-sala'].regionId).toBe(newRegion);

  // Wall + door, then close the door from the inspector
  await gm.evaluate(() => (document.activeElement as HTMLElement | null)?.blur()); // shortcuts ignore form fields
  await gm.keyboard.press('1');
  await clickWorld(gm, [6, 0, 2]);
  await clickWorld(gm, [9, 0, 2]);
  await gm.keyboard.press('3');
  await gm.evaluate(() => (window as any).__vttDebug.setView({ wallMode: 'up' }));
  await gm.waitForTimeout(800);
  await clickWorld(gm, [7.5, 1.2, 2.08]);
  const piece = Object.values((await draft(gm)).entities).find((e: any) => e.structure?.opening) as any;
  expect(piece).toBeTruthy();
  await gm.keyboard.press('g');
  await select(gm, piece.id);
  await openTab(gm, 'Propriedades');
  await gm.getByRole('button', { name: /Fechar abertura/ }).click();
  await expect.poll(async () => Object.values((await draft(gm)).entities).filter((e: any) => e.structure?.opening).length).toBe(0);

  // Layers: hiding furniture removes it from the 3D view (editor only)
  await openTab(gm, 'Cena');
  await gm.getByLabel('Móveis').uncheck();
  await expect.poll(() => gm.evaluate(() => (window as any).__vttProbe.handle('table-sala', [0, 0, 0]))).toBeNull();
  await gm.getByLabel('Móveis').check();

});
