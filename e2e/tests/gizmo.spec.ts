import { expect, test } from '@playwright/test';
import { drag, draft, enterEditor, historyLength, openAs, resetScene, select } from './helpers';

test.beforeEach(async ({ page }) => resetScene(page));

const handle = (page: import('@playwright/test').Page, id: string, local: [number, number, number]) =>
  page.evaluate(([i, l]) => (window as any).__vttProbe.handle(i, l), [id, local] as const);

test('translate arrow and rotate ring: snapped, axis-locked, one undo step per drag (VTT-031)', async ({ browser }) => {
  const gm = await openAs(browser, 'gm-1');
  await enterEditor(gm);
  await select(gm, 'cabinet-1');
  await gm.evaluate(() => (window as any).__vttDebug.focus('cabinet-1'));
  await gm.waitForTimeout(1500);
  const t0 = (await draft(gm)).entities['cabinet-1'].transform;

  const a = await handle(gm, '__gizmo-pivot', [0.35, 0, 0]);
  const b = await handle(gm, '__gizmo-pivot', [0.6, 0, 0]);
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  await drag(gm, a, ((b.x - a.x) / len) * 120, ((b.y - a.y) / len) * 120);
  const t1 = (await draft(gm)).entities['cabinet-1'].transform;
  expect(t1.position[0] - t0.position[0]).toBeGreaterThan(0.2);
  expect(t1.position[2]).toBe(t0.position[2]);
  expect(Math.abs(t1.position[0] * 4 - Math.round(t1.position[0] * 4))).toBeLessThan(1e-6);
  expect(await historyLength(gm)).toBe(1);

  await gm.keyboard.press('e');
  await gm.evaluate(() => (window as any).__vttDebug.setView({ preset: 'top' }));
  await gm.waitForTimeout(1500);
  const c = await handle(gm, '__gizmo-pivot', [0, 0, 0]);
  let start: { x: number; y: number; ang: number } | null = null;
  search: for (let rad = 50; rad <= 130; rad += 6) {
    for (let ang = 0; ang < 360; ang += 20) {
      const pt = { x: c.x + rad * Math.cos((ang * Math.PI) / 180), y: c.y + rad * Math.sin((ang * Math.PI) / 180) };
      await gm.mouse.move(pt.x, pt.y);
      if ((await gm.evaluate(() => (window as any).__vttGizmo?.axis)) === 'Y') {
        start = { ...pt, ang };
        break search;
      }
    }
  }
  expect(start, 'Y ring found by hover').not.toBeNull();
  await drag(gm, start!, -Math.sin((start!.ang * Math.PI) / 180) * 150, Math.cos((start!.ang * Math.PI) / 180) * 150);
  const t2 = (await draft(gm)).entities['cabinet-1'].transform;
  const step = Math.PI / 12;
  expect(t2.rotation[1]).not.toBe(t1.rotation[1]);
  expect(Math.abs(t2.rotation[1] / step - Math.round(t2.rotation[1] / step))).toBeLessThan(1e-4);
  expect(t2.position).toEqual(t1.position);
  await gm.keyboard.press('Control+z');
  await gm.keyboard.press('Control+z');
  expect((await draft(gm)).entities['cabinet-1'].transform).toEqual(t0);
});
