import { expect, test } from '@playwright/test';
import { draft, enterEditor, entityCount, historyLength, openAs, publish, resetScene, select, openTab } from './helpers';

test.beforeEach(async ({ page }) => resetScene(page));

test('inspector edit, undo/redo, duplicate, publish reaches player without secrets', async ({ browser }) => {
  const b = await openAs(browser, 'player-b');
  const gm = await openAs(browser, 'gm-1');
  const bBefore = await entityCount(b);
  await enterEditor(gm);
  await select(gm, 'cabinet-1');
  const x = gm.locator('.num-field', { hasText: /^X/ }).locator('input');
  const x0 = (await draft(gm)).entities['cabinet-1'].transform.position[0];
  await x.fill('2.5');
  await x.press('Enter');
  await expect.poll(async () => (await draft(gm)).entities['cabinet-1'].transform.position[0]).toBe(2.5);
  await x.blur(); // shortcuts are ignored while an input has focus
  await gm.keyboard.press('Control+z');
  await expect.poll(async () => (await draft(gm)).entities['cabinet-1'].transform.position[0]).toBe(x0);
  await gm.keyboard.press('Control+Shift+Z');
  await expect.poll(async () => (await draft(gm)).entities['cabinet-1'].transform.position[0]).toBe(2.5);
  await gm.keyboard.press('Control+d');
  await expect.poll(async () => Object.keys((await draft(gm)).entities).filter((k) => k.startsWith('cabinet-1-c')).length).toBeGreaterThan(3);
  expect(await historyLength(gm)).toBe(2);
  await publish(gm);
  await expect.poll(() => entityCount(b)).toBe(bBefore + 4); // cabinet + door + shelf + drawer; contents stay closed
  await gm.getByRole('button', { name: 'Sair do editor' }).click();
  await expect(gm.locator('.editor-toolbar')).toHaveCount(0);
});

test('outliner chunk loads on demand; draft autosave survives reload and clears on publish', async ({ browser }) => {
  const gm = await openAs(browser, 'gm-1');
  const chunks: string[] = [];
  gm.on('request', (r) => r.url().includes('SceneOutliner') && chunks.push(r.url()));
  expect(chunks).toHaveLength(0);
  await enterEditor(gm);
  await openTab(gm, 'Cena');
  await expect(gm.locator('.outliner')).toBeVisible();
  expect(chunks.length).toBeGreaterThan(0);
  await gm.evaluate(() => (window as any).__vttDebug.editor.getState().apply({ type: 'updateEntity', id: 'cabinet-1', patch: { name: 'Armário salvo' } }));
  await expect.poll(() => gm.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('vtt.draft.v1.')))).toBe(true);
  await gm.reload();
  await expect(gm.locator('.mono')).toContainText('entidades', { timeout: 20_000 });
  await enterEditor(gm); // recover prompt auto-accepted
  await expect.poll(async () => (await draft(gm)).entities['cabinet-1'].name).toBe('Armário salvo');
  await publish(gm);
  await expect.poll(() => gm.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('vtt.draft.v1.')).length)).toBe(0);
});
