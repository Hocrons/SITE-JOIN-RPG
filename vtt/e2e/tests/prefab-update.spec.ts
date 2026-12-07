import { expect, test } from '@playwright/test';
import { clickWorld, draft, enterEditor, openAs, resetScene, select, setViewAndSettle, openTab } from './helpers';

test.beforeEach(async ({ page }) => resetScene(page));

test('save an edited copy as a new prefab version and update the older copies (VTT-033b)', async ({ browser }) => {
  const gm = await openAs(browser, 'gm-1');
  await enterEditor(gm);
  await select(gm, 'cabinet-1');
  await gm.getByRole('button', { name: 'Salvar como prefab' }).click(); // default name accepted
  const item = gm.locator('.prefab-list li', { hasText: 'Armário antigo' }).first();
  await openTab(gm, 'Biblioteca');
  await expect(item).toBeVisible();
  // Top view: the first copy must not hide the floor point of the second.
  await setViewAndSettle(gm, 'top');
  for (const x of [-4, -2]) {
    await item.getByRole('button', { name: 'Colocar' }).click();
    await clickWorld(gm, [x, 0, 3]);
  }
  const roots = Object.values((await draft(gm)).entities).filter((e: any) => e.prefabRef) as any[];
  expect(roots).toHaveLength(2);
  const [older, edited] = roots;
  const drawerOf = (id: string) => `${id}--cabinet-1-drawer`;
  // edit one copy: open its door, remove its drawer → save as v2 (confirm accepted)
  await gm.evaluate(([id, d]) => (window as any).__vttDebug.editor.getState().apply({ type: 'removeEntity', id: d }), [edited.id, drawerOf(edited.id)]);
  await gm.keyboard.press('Escape');
  await select(gm, edited.id);
  await openTab(gm, 'Propriedades');
  await gm.getByRole('button', { name: 'Salvar como prefab' }).click();
  await expect(item).toContainText('v2');
  await openTab(gm, 'Biblioteca');
  await item.getByRole('button', { name: 'Atualizar cópias (1)' }).click();
  await expect.poll(async () => !!(await draft(gm)).entities[drawerOf(older.id)]).toBe(false);
  const d = await draft(gm);
  expect(d.entities[older.id].prefabRef.version).toBe(2);
  expect(d.entities[older.id].transform.position[0]).toBe(-4);
  await expect(item.getByRole('button', { name: /Atualizar cópias/ })).toHaveCount(0);
});
