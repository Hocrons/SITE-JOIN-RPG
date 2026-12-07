import { test } from '@playwright/test';
import { enterEditor, openAs, openTab, resetScene, rightClickWorld, select, setViewAndSettle } from './helpers';

/** Screenshots for UI review (UI-1). Output: test-results/ui-<label>-<who>-<w>x<h>.png. Run with UI_SHOTS=<label>. */
const label = process.env.UI_SHOTS;
test.skip(!label, 'set UI_SHOTS=<label> to capture UI screenshots');
test.beforeEach(async ({ page }) => resetScene(page));

for (const [w, h] of [
  [1440, 900],
  [1024, 640],
] as const) {
  test(`UI screenshots ${w}x${h}`, async ({ browser }) => {
    for (const who of ['gm-1', 'player-a']) {
      const p = await openAs(browser, who);
      await p.setViewportSize({ width: w, height: h });
      await setViewAndSettle(p, 'iso');
      await select(p, 'pc-a');
      await p.waitForTimeout(800);
      await p.screenshot({ path: `test-results/ui-${label}-${who}-${w}x${h}.png` });
      if (who === 'gm-1') {
        await p.keyboard.press('Control+k');
        await p.getByRole('dialog', { name: 'Buscar ação' }).getByRole('combobox').fill('revelar');
        await p.waitForTimeout(300);
        await p.screenshot({ path: `test-results/ui-${label}-gm-palette-${w}x${h}.png` });
        await p.keyboard.press('Escape');
        await openTab(p, 'Mesa');
        await rightClickWorld(p, [-1.2, 0, 2.8]);
        await p.waitForTimeout(300);
        await p.screenshot({ path: `test-results/ui-${label}-gm-table-${w}x${h}.png` });
        await p.keyboard.press('Escape');
        await enterEditor(p);
        await p.waitForTimeout(800);
        await p.screenshot({ path: `test-results/ui-${label}-gm-editor-${w}x${h}.png` });
      }
      await p.context().close();
    }
  });
}
