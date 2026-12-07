import { expect, test } from '@playwright/test';
import { clickWorld, draft, enterEditor, historyLength, openAs, publish, resetScene, revision, openTab } from './helpers';

test.beforeEach(async ({ page }) => resetScene(page));

test('room (hidden region), exterior wall, door: one undo step each; player gets the update (VTT-032)', async ({ browser }) => {
  const b = await openAs(browser, 'player-b');
  const gm = await openAs(browser, 'gm-1');
  const rev0 = await revision(b);
  await enterEditor(gm);
  const ids0 = new Set(Object.keys((await draft(gm)).entities));
  const added = async () => Object.values((await draft(gm)).entities).filter((e: any) => !ids0.has(e.id)) as any[];

  await gm.keyboard.press('2');
  await clickWorld(gm, [6.1, 0, -1.9]);
  await clickWorld(gm, [8.9, 0, 1.9]);
  const slab = (await added()).find((e) => e.structure?.role === 'floor');
  expect(slab?.visual.size).toEqual([3, 0.1, 4]);
  expect((await draft(gm)).regions[slab.regionId].revealedTo).toEqual([]);

  await gm.keyboard.press('1');
  await gm.getByLabel('Parede externa').check();
  await clickWorld(gm, [6, 0, 2]);
  await clickWorld(gm, [9, 0, 2]);
  const wall = (await added()).find((e) => e.structure?.role === 'wall');
  expect(wall.structure.exteriorNormal[2]).toBeGreaterThan(0);

  await gm.keyboard.press('3');
  await gm.evaluate(() => (window as any).__vttDebug.setView({ wallMode: 'up' }));
  await gm.waitForTimeout(800);
  await clickWorld(gm, [7.5, 1.2, 2.08]);
  const pieces = (await added()).filter((e) => e.structure?.role === 'wall');
  expect(pieces).toHaveLength(3);
  expect(await historyLength(gm)).toBe(3);
  await publish(gm);
  await expect.poll(() => revision(b)).toBe(rev0 + 1);
});

test('add floor, build stairs, remove top floor (VTT-032b)', async ({ browser }) => {
  const gm = await openAs(browser, 'gm-1');
  await enterEditor(gm);
  await openTab(gm, 'Cena');
  await gm.getByRole('button', { name: '+ Andar' }).click();
  await expect.poll(async () => (await draft(gm)).floors.length).toBe(3);
  await expect(gm.getByRole('button', { name: 'Andar 3' })).toHaveAttribute('aria-pressed', 'true');
  await gm.getByRole('button', { name: 'Térreo' }).click();
  await gm.waitForTimeout(1500); // camera transition to the floor
  await gm.keyboard.press('5');
  await clickWorld(gm, [-2, 0, -1]);
  await clickWorld(gm, [-2, 0, 2]);
  const stairs = Object.values((await draft(gm)).entities).filter((e: any) => e.structure?.role === 'stairs' && e.id.startsWith('stairs-') && e.parentId === null) as any[];
  const newRoot = stairs.find((e) => !/^stairs-\d+$/.test(e.id));
  expect(newRoot, 'stairs created').toBeTruthy();
  expect(newRoot.regionId).toBe('r-sala');
  await gm.getByRole('button', { name: 'Remover andar mais alto' }).click();
  await expect.poll(async () => (await draft(gm)).floors.length).toBe(2);
});
