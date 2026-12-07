import { expect, test } from '@playwright/test';
import { clickWorld, openAs, resetScene, select, setViewAndSettle, openTab } from './helpers';

test.beforeEach(async ({ page }) => resetScene(page));

test('book map rules: movement squares, range rings, target report and ruler (MAP-2)', async ({ browser }) => {
  const a = await openAs(browser, 'player-a');
  await setViewAndSettle(a, 'top');
  await select(a, 'pc-a');
  await openTab(a, 'Regras');
  const panel = a.getByRole('region', { name: 'Regras do mapa' });
  await expect(panel).toContainText('Agente Ana');
  await panel.getByLabel('Mostrar movimento').check();
  await expect(panel).toContainText('Diagonal custa o dobro');
  await panel.getByLabel('Ataque / alcance').selectOption({ label: 'Alcance curto (9 m)' });
  await expect(panel).toContainText('até o dobro');
  await panel.getByLabel('Alvo').selectOption({ label: 'Agente Bruno' });
  await expect(panel.locator('.rules-report li').first()).toContainText('Distância');
  await a.screenshot({ path: 'test-results/map-rules.png' });
  // ruler: two floor clicks (no movement while the ruler is open)
  await a.getByRole('button', { name: 'Régua', exact: true }).click(); // tool rail
  await clickWorld(a, [-3, 0, 1.2]);
  await clickWorld(a, [-0.2, 0, 1.2]);
  // first point on Ana herself (the ruler measures from a token instead of selecting it), second on the floor
  await expect(a.locator('.tool-options')).toContainText('1 quadrado · 1,5 m');
  await expect(a.locator('.log li').filter({ hasText: 'se moveu' })).toHaveCount(0);
});
