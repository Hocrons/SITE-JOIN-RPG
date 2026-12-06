import { expect, test, type Page } from '@playwright/test';
import { drag, draft, enterEditor, historyLength, openAs, resetScene, select } from './helpers';

test.beforeEach(async ({ page }) => resetScene(page));

const handle = (page: Page, id: string, local: [number, number, number]) =>
  page.evaluate(([i, l]) => (window as any).__vttProbe.handle(i, l), [id, local] as const);

test('shift+click multi-select: group move, duplicate and delete are single undo steps (VTT-031b)', async ({ browser }) => {
  const gm = await openAs(browser, 'gm-1');
  await enterEditor(gm);
  await gm.evaluate(() => (window as any).__vttDebug.setView({ preset: 'top' }));
  await gm.waitForTimeout(1500);
  await select(gm, 'table-sala');
  const desk = await handle(gm, 'desk', [0, 0, 0]);
  await gm.keyboard.down('Shift');
  await gm.mouse.click(desk.x, desk.y);
  await gm.keyboard.up('Shift');
  await expect(gm.getByRole('status').filter({ hasText: '+1 objeto' })).toBeVisible();

  const d0 = await draft(gm);
  const a = await handle(gm, '__gizmo-pivot', [0.35, 0, 0]);
  const b = await handle(gm, '__gizmo-pivot', [0.6, 0, 0]);
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  await drag(gm, a, ((b.x - a.x) / len) * 100, ((b.y - a.y) / len) * 100);
  const d1 = await draft(gm);
  const dTable = d1.entities['table-sala'].transform.position[0] - d0.entities['table-sala'].transform.position[0];
  const dDesk = d1.entities['desk'].transform.position[0] - d0.entities['desk'].transform.position[0];
  expect(dTable).toBeGreaterThan(0.2);
  expect(dDesk).toBeCloseTo(dTable, 3);
  expect(await historyLength(gm)).toBe(1);

  await gm.keyboard.press('Control+d');
  const copies = Object.keys((await draft(gm)).entities).filter((k) => k.startsWith('table-sala-c') || k.startsWith('desk-c'));
  expect(copies).toHaveLength(2);
  expect(await historyLength(gm)).toBe(2);
  await gm.keyboard.press('Delete'); // deletes the selected copies
  await expect.poll(async () => Object.keys((await draft(gm)).entities).length).toBe(Object.keys(d0.entities).length);
  expect(await historyLength(gm)).toBe(3);
});
