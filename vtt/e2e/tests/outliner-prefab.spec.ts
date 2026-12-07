import { expect, test, type Page } from '@playwright/test';
import { clickWorld, draft, enterEditor, entityCount, openAs, publish, resetScene, thumbHasContent, openTab } from './helpers';

test.beforeEach(async ({ page }) => resetScene(page));

/** Clicks a row; focuses the tree first because react-arborist scrolls to the focused node on focus. */
async function clickRow(page: Page, name: string) {
  const tree = page.locator('.outliner [role="tree"]');
  if (!(await page.evaluate(() => !!document.activeElement?.closest('[role="tree"]')))) {
    await page.locator('.outliner .tree-row').first().click();
  }
  const row = tree.locator('.tree-row', { hasText: name }).first();
  await row.scrollIntoViewIfNeeded();
  await row.locator('.tree-name').click();
}

test('outliner select/rename/delete + region rename; prefab placed in a hidden room stays secret (VTT-036/033)', async ({ browser }) => {
  const b = await openAs(browser, 'player-b');
  const gm = await openAs(browser, 'gm-1');
  const bBefore = await entityCount(b);
  await enterEditor(gm);
  await openTab(gm, 'Cena');

  await clickRow(gm, 'Armário antigo');
  await expect(gm.locator('.inspector .mono')).toHaveText('cabinet-1');
  await gm.keyboard.press('F2');
  await gm.locator('.tree-row input').fill('Armário renomeado');
  await gm.keyboard.press('Enter');
  await expect.poll(async () => (await draft(gm)).entities['cabinet-1'].name).toBe('Armário renomeado');

  const region = gm.getByLabel('Nome da região: Sala de estar');
  await region.fill('Sala grande');
  await region.press('Enter');
  await expect.poll(async () => (await draft(gm)).regions['r-sala'].name).toBe('Sala grande');

  await clickRow(gm, 'Mesa de centro');
  await gm.keyboard.press('Delete');
  await expect.poll(async () => !!(await draft(gm)).entities['table-sala']).toBe(false);
  await expect(gm.locator('.log li.err')).toHaveCount(0);

  await clickRow(gm, 'Armário renomeado');
  await openTab(gm, 'Propriedades');
  await gm.getByRole('button', { name: 'Salvar como prefab' }).click(); // prompt accepted with the default name
  await openTab(gm, 'Biblioteca');
  await expect(gm.locator('.prefab-list li', { hasText: 'Armário renomeado' }).first()).toBeVisible();
  // Thumbnail captured from the live viewport (synchronous read after render).
  expect(await thumbHasContent(gm.locator('.prefab-list li', { hasText: 'Armário renomeado' }).first().locator('img.thumb'))).toBe(true);
  await gm.locator('.prefab-list li', { hasText: 'Armário renomeado' }).first().getByRole('button', { name: 'Colocar' }).click();
  const ids0 = new Set(Object.keys((await draft(gm)).entities));
  await clickWorld(gm, [2.5, 0, 2]);
  const added = Object.values((await draft(gm)).entities).filter((e: any) => !ids0.has(e.id)) as any[];
  const root = added.find((e) => e.parentId === null);
  expect(added.length).toBeGreaterThanOrEqual(4);
  expect(root.prefabRef).toBeTruthy();
  expect(root.regionId).toBe('r-cozinha');

  await publish(gm);
  await expect.poll(() => entityCount(b)).toBe(bBefore - 1); // table gone; hidden copy never sent
});
