import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { clickWorld, draft, enterEditor, openAs, publish, resetScene, openTab } from './helpers';

test.beforeEach(async ({ page }) => resetScene(page));

/**
 * Brief scenario 5 — editor round trip: two rooms and a second floor, walls, a door and furniture, undo/redo a
 * placement, save, reload, export and reimport; transforms, floors, prefab refs and behaviors stay correct.
 */
test('scenario 5: editor round trip', async ({ browser }) => {
  const gm = await openAs(browser, 'gm-1');
  await enterEditor(gm);

  // Second (new) floor with two rooms
  await openTab(gm, 'Cena');
  await gm.getByRole('button', { name: '+ Andar' }).click();
  await gm.waitForTimeout(800);
  const newFloor = (await draft(gm)).floors.find((f: any) => f.index === 2);
  const floorId = newFloor.id;
  const y = newFloor.elevation as number;
  await gm.keyboard.press('2');
  await clickWorld(gm, [-4, y, -3]);
  await clickWorld(gm, [0, y, 3]); // room 1
  await clickWorld(gm, [0, y, -3]);
  await clickWorld(gm, [4, y, 3]); // room 2
  // Interior divider wall with a door
  await gm.keyboard.press('1');
  await clickWorld(gm, [0, y, -3]);
  await clickWorld(gm, [0, y, 3]);
  await gm.keyboard.press('3');
  await gm.evaluate(() => (window as any).__vttDebug.setView({ wallMode: 'up', preset: 'top' }));
  await gm.waitForTimeout(1500);
  await clickWorld(gm, [0.05, y + 1.5, 0]);
  // Furniture: prefab from the sample cabinet (behaviors: door/drawer/lock), placed in room 2
  await gm.getByRole('button', { name: 'Térreo' }).click();
  await gm.evaluate(() => (window as any).__vttDebug.select('cabinet-1'));
  await openTab(gm, 'Propriedades');
  await gm.getByRole('button', { name: 'Salvar como prefab' }).click();
  await openTab(gm, 'Biblioteca');
  await expect(gm.locator('.prefab-list li').first()).toBeVisible();
  await gm.getByRole('button', { name: 'Andar 3' }).click();
  await gm.locator('.prefab-list li').first().getByRole('button', { name: 'Colocar' }).click();
  await clickWorld(gm, [2, y, 0]);
  const placedRoot = () => draft(gm).then((d) => Object.values(d.entities).find((e: any) => e.prefabRef && e.floorId === floorId) as any);
  expect(await placedRoot()).toBeTruthy();
  // Undo/redo the placement
  await gm.keyboard.press('Escape');
  await gm.locator('canvas').first().hover();
  await gm.keyboard.press('Control+z');
  expect(await placedRoot()).toBeFalsy();
  await gm.keyboard.press('Control+Shift+Z');
  const root = await placedRoot();
  expect(root).toBeTruthy();

  const before = await draft(gm);
  const onFloor = Object.values(before.entities).filter((e: any) => e.floorId === floorId) as any[];
  expect(onFloor.filter((e) => e.structure?.role === 'floor')).toHaveLength(2);
  expect(onFloor.filter((e) => e.structure?.role === 'wall').length).toBe(3); // divider split by the door
  await publish(gm);

  // Reload → state comes back from the server
  await gm.reload();
  // Firefox reloads the dev (unbundled) client slowly; same allowance as openAs
  await expect(gm.locator('.mono')).toContainText('entidades', { timeout: 20_000 });
  await enterEditor(gm);
  const reloaded = await draft(gm);
  expect(reloaded.entities[root.id]).toEqual(before.entities[root.id]);
  expect(reloaded.floors).toEqual(before.floors);

  // Export → file → reimport
  const downloadPromise = gm.waitForEvent('download');
  await openTab(gm, 'Cena');
  await gm.getByRole('button', { name: 'Exportar JSON' }).click();
  const file = await (await downloadPromise).path();
  const manifest = JSON.parse(await readFile(file!, 'utf8'));
  expect(manifest.format).toBe('scene.v1');
  await gm.evaluate(() => (window as any).__vttDebug.editor.getState().apply({ type: 'removeEntity', id: 'cabinet-1' }));
  await gm.locator('input[type="file"][aria-label="Importar JSON"]').setInputFiles({ name: 'scene.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(manifest)) });
  await expect.poll(async () => !!(await draft(gm)).entities['cabinet-1']).toBe(true);
  const reimported = await draft(gm);
  for (const id of Object.keys(before.entities)) expect(reimported.entities[id], id).toEqual(before.entities[id]);
  const drawer = Object.values(reimported.entities).find((e: any) => e.id.startsWith(`${root.id}--`) && e.components.lockable) as any;
  expect(drawer.components.openable).toBeTruthy(); // behaviors survived
});
