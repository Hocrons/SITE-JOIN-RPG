import { expect, test } from '@playwright/test';
import { openAs, resetScene, openTab } from './helpers';

test.beforeEach(async ({ page }) => resetScene(page));

const dispatch = (page: import('@playwright/test').Page, command: unknown) =>
  page.evaluate((c) => (window as any).__vttDebug.dispatch(c, 'e2e'), command);
const world = (page: import('@playwright/test').Page) => page.evaluate(() => (window as any).__vttDebug.world);

test('scenarios 1/2: locked drawer needs the key from the cabinet; the key stays private in A’s inventory', async ({ browser }) => {
  const a = await openAs(browser, 'player-a');
  const b = await openAs(browser, 'player-b');
  await dispatch(a, { type: 'open', entityId: 'cabinet-1-drawer', characterId: 'pc-a' });
  await expect(a.locator('.log li.err').first()).toBeAttached(); // locked, no key yet
  await dispatch(a, { type: 'open', entityId: 'cabinet-1-door' });
  await expect.poll(async () => (await world(b)).entities['cabinet-1-door']?.components.openable.isOpen).toBe(true);
  await dispatch(a, { type: 'collect', itemId: 'item-key', characterId: 'pc-a' });
  await expect.poll(async () => (await world(a)).entities['item-key']?.parentId).toBe('pc-a');
  await openTab(a, 'Personagem');
  await expect(a.getByRole('heading', { name: /Inventário/ }).locator('xpath=following-sibling::*[1]')).toContainText('Chave');
  expect((await world(b)).entities['item-key']).toBeUndefined(); // private inventory
  await dispatch(a, { type: 'open', entityId: 'cabinet-1-drawer', characterId: 'pc-a' });
  await expect.poll(async () => (await world(b)).entities['cabinet-1-drawer']?.components.openable.isOpen).toBe(true);
});
