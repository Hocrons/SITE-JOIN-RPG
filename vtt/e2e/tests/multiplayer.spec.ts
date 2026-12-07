import { expect, test } from '@playwright/test';
import { entityCount, openAs, resetScene } from './helpers';

test.beforeEach(async ({ page }) => resetScene(page));

test('GM reveal reaches player live; player cannot run GM commands (scenario 3)', async ({ browser }) => {
  const gm = await openAs(browser, 'gm-1');
  const b = await openAs(browser, 'player-b');
  const before = await entityCount(b);
  await gm.evaluate(() => (window as any).__vttDebug.dispatch({ type: 'setRegionRevealed', regionId: 'r-cozinha', revealedTo: 'all' }, 'Cozinha revelada.'));
  await expect.poll(() => entityCount(b)).toBeGreaterThan(before);
  await b.evaluate(() => (window as any).__vttDebug.dispatch({ type: 'setHidden', entityId: 'pc-a', hidden: true }, 'não deveria'));
  await expect(b.locator('.log li.err').first()).toBeAttached();
});
