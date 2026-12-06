import { expect, test } from '@playwright/test';
import { clickWorld, openAs, resetScene, select } from './helpers';

test.beforeEach(async ({ page }) => resetScene(page));


test('player walks through doorways, walls block, stairs change floor and the view follows (VTT-028)', async ({ browser }) => {
  const a = await openAs(browser, 'player-a');
  await a.evaluate(() => (window as any).__vttDebug.setView({ preset: 'top' }));
  await a.waitForTimeout(1500);
  await select(a, 'pc-a');
  await clickWorld(a, [1, 0, 3.2]); // kitchen, straight through the wall beside its doorway
  await expect(a.locator('.log li.err').first()).toContainText('parede');
  await clickWorld(a, [-4, 0, 0]); // next to the stairs foot
  await expect(a.locator('.log li').first()).toContainText('se moveu');
  // click a step (foot at z=-0.6, climbing north)
  await clickWorld(a, [-4.4, 0.55, -1.25]);
  await expect(a.locator('.log li').first()).toContainText('usou a escada');
  await expect(a.getByRole('button', { name: 'Andar superior' })).toHaveAttribute('aria-pressed', 'true');
});
