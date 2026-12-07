import { test } from '@playwright/test';
import { openAs, resetScene, setViewAndSettle } from './helpers';

/** Frame-rate probe for the map UI (UI-1): glass on vs off. Run with UI_PERF=1; prints the numbers. */
test.skip(!process.env.UI_PERF, 'set UI_PERF=1 to measure');
test.beforeEach(async ({ page }) => resetScene(page));

const fps = (page: import('@playwright/test').Page) =>
  page.evaluate(
    () =>
      new Promise<number>((done) => {
        let n = 0;
        const t0 = performance.now();
        const tick = () => {
          n++;
          if (performance.now() - t0 < 3000) requestAnimationFrame(tick);
          else done(Math.round((n * 1000) / (performance.now() - t0)));
        };
        requestAnimationFrame(tick);
      }),
  );

test('UI frame rate, glass on/off', async ({ browser }) => {
  const gm = await openAs(browser, 'gm-1');
  await setViewAndSettle(gm, 'perspective');
  const on = await fps(gm);
  await gm.evaluate(() => localStorage.setItem('vtt.ui.layout.v1', JSON.stringify({ glass: false })));
  await gm.reload();
  await gm.locator('.mono').first().waitFor();
  await setViewAndSettle(gm, 'perspective');
  const off = await fps(gm);
  console.log(`UI_PERF glass on: ${on} fps · glass off: ${off} fps`);
});
