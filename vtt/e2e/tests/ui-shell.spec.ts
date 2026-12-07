import { expect, test } from '@playwright/test';
import { openAs, openTab, resetScene } from './helpers';

test.beforeEach(async ({ page }) => resetScene(page));

test('shell: collapse/expand the side panel, focus mode, layout remembered after reload (UI-1)', async ({ browser }) => {
  const gm = await openAs(browser, 'gm-1');
  await openTab(gm, 'Regras');
  await gm.getByRole('button', { name: 'Recolher painel' }).click();
  await expect(gm.getByRole('tab', { name: 'Regras', exact: true })).toBeHidden();
  await expect.poll(async () => (await gm.locator('.stage').boundingBox())?.width ?? 0).toBeGreaterThan(1500); // map takes the room
  await gm.getByRole('button', { name: 'Mostrar painel' }).click();
  await expect(gm.getByRole('tab', { name: 'Regras', exact: true })).toHaveAttribute('data-state', 'active');

  await gm.keyboard.press('Backslash');
  await expect(gm.locator('.app')).toHaveClass(/focus/);
  await expect(gm.locator('.topbar')).toBeHidden();
  await gm.reload();
  await expect(gm.locator('.mono').first()).toContainText('entidades', { timeout: 20_000 });
  await expect(gm.locator('.app')).toHaveClass(/focus/); // remembered
  await gm.getByRole('button', { name: 'Sair do modo foco' }).click();
  await expect(gm.locator('.topbar')).toBeVisible();
  await expect(gm.getByRole('tab', { name: 'Regras', exact: true })).toHaveAttribute('data-state', 'active');
});

test('command palette: Ctrl+K finds and runs actions; players see no GM actions (UI-1d)', async ({ browser }) => {
  const gm = await openAs(browser, 'gm-1');
  await gm.keyboard.press('Control+k');
  const palette = gm.getByRole('dialog', { name: 'Buscar ação' });
  await expect(palette).toBeVisible();
  await palette.getByRole('combobox').fill('topo');
  await gm.keyboard.press('Enter');
  await expect(palette).toBeHidden();
  await expect(gm.getByRole('button', { name: 'Topo (T)' })).toHaveAttribute('aria-pressed', 'true');
  await gm.getByRole('button', { name: 'Buscar ação' }).click();
  await palette.getByRole('combobox').fill('revelar cozinha');
  await expect(palette.getByRole('option', { name: /Revelar a todos: Cozinha/ })).toBeVisible();
  await gm.keyboard.press('Escape');

  const a = await openAs(browser, 'player-a');
  await a.keyboard.press('Control+k');
  const pa = a.getByRole('dialog', { name: 'Buscar ação' });
  await pa.getByRole('combobox').fill('editar');
  await expect(pa.getByRole('option', { name: 'Editar cena' })).toHaveCount(0);
  await pa.getByRole('combobox').fill('ir até agente');
  await expect(pa.getByRole('option', { name: /Ir até: Agente Ana/ })).toBeVisible();
});
