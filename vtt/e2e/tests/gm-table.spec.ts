import { expect, test, type Page } from '@playwright/test';
import { clickWorld, openAs, openTab, resetScene, rightClickWorld, setViewAndSettle } from './helpers';

test.beforeEach(async ({ page }) => resetScene(page));

const ids = (p: Page, prefix: string) => p.evaluate((pre) => Object.keys((window as any).__vttDebug.world.entities).filter((k) => k.startsWith(pre)), prefix);

test('GM table: add a hidden creature, add/remove a character from the map menu, reveal a room to one player (UI-1e)', async ({ browser }) => {
  const gm = await openAs(browser, 'gm-1');
  const a = await openAs(browser, 'player-a');
  await setViewAndSettle(gm, 'top');

  // "Mesa" tab: place a creature with one click on the floor — it enters hidden
  await openTab(gm, 'Mesa');
  await gm.getByRole('button', { name: 'Adicionar criatura (entra oculta)' }).click();
  await expect(gm.locator('.tool-options')).toContainText('Clique no chão');
  await clickWorld(gm, [-1, 0, -1.5]);
  await expect(gm.locator('.log li').filter({ hasText: 'Criatura entrou no mapa.' })).toHaveCount(1);
  await expect.poll(() => ids(gm, 'criatura-')).toHaveLength(1);
  await gm.getByRole('radio', { name: 'Ocultos' }).click();
  await expect(gm.locator('.token-list li')).toHaveCount(2); // the sample creature + the new one
  await a.waitForTimeout(500);
  expect(await ids(a, 'criatura-')).toHaveLength(0); // never sent to the player

  // right click on the floor → add a character there; the player sees it
  await rightClickWorld(gm, [-1.2, 0, 2.8]);
  const menu = gm.getByRole('menu', { name: 'Ações do mapa' });
  await expect(menu).toBeVisible();
  await menu.getByRole('menuitem', { name: 'Adicionar personagem aqui' }).click();
  await expect.poll(() => ids(a, 'personagem-')).toHaveLength(1);
  const [tokenId] = await ids(gm, 'personagem-');

  // right click on that token → remove (with confirmation)
  const pos = await gm.evaluate((id) => (window as any).__vttDebug.world.entities[id].transform.position, tokenId);
  await rightClickWorld(gm, [pos[0], 0.9, pos[2]]);
  const tokenMenu = gm.getByRole('menu', { name: 'Agente' });
  await tokenMenu.getByRole('menuitem', { name: 'Remover do mapa…' }).click();
  await tokenMenu.getByRole('menuitem', { name: 'Confirmar: remover Agente' }).click();
  await expect.poll(() => ids(a, 'personagem-')).toHaveLength(0);
  await expect.poll(() => ids(gm, 'personagem-')).toHaveLength(0);

  // fog: reveal the kitchen to Ana only, by name (no more test buttons)
  await expect.poll(() => a.evaluate(() => !!(window as any).__vttDebug.world.regions['r-cozinha'])).toBe(false);
  await gm.getByRole('button', { name: 'Revelar a… Cozinha' }).click();
  await gm.getByRole('menuitemcheckbox', { name: 'Jogadora A (Ana)' }).click();
  await expect.poll(() => a.evaluate(() => !!(window as any).__vttDebug.world.regions['r-cozinha'])).toBe(true);
  await gm.keyboard.press('Escape');
});

test('players get no map menu and cannot place tokens (UI-1e)', async ({ browser }) => {
  const a = await openAs(browser, 'player-a');
  await setViewAndSettle(a, 'top');
  await rightClickWorld(a, [-1.2, 0, 2.8]);
  await expect(a.getByRole('menu')).toHaveCount(0);
  await expect(a.getByRole('tab', { name: 'Mesa', exact: true })).toHaveCount(0);
  // the server refuses the command even if a client sends it
  await a.evaluate(() => (window as any).__vttDebug.dispatch({ type: 'placeToken', entityId: 'hack-1', kind: 'creature', floorId: 'floor-0', position: [-1, 0, -2], name: 'X' }));
  await expect(a.locator('.log li.err').filter({ hasText: 'Apenas o mestre' })).toHaveCount(1, { timeout: 5000 });
});
