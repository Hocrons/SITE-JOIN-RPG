import { expect, test } from '@playwright/test';
import { clickWorld, openAs, resetScene, select, setViewAndSettle, openTab } from './helpers';

test.beforeEach(async ({ page }) => resetScene(page));

test('combat: the server lets a player move only on its turn and within deslocamento (MAP-3)', async ({ browser }) => {
  const gm = await openAs(browser, 'gm-1');
  const a = await openAs(browser, 'player-a');
  const sync = (turnRef: string, round: number) =>
    gm.evaluate(
      ([turnRef, round]) =>
        (window as any).__vttDebug.dispatch({ type: 'syncCombat', active: true, round, turnRef, deslocamentoM: { 'sheet-001': 1.5 } }, 'ok'),
      [turnRef, round] as const,
    );
  await sync('sheet-002', 1);
  await setViewAndSettle(a, 'top');
  await select(a, 'pc-a');
  await openTab(a, 'Regras');
  const panel = a.getByRole('region', { name: 'Regras do mapa' });
  await expect(panel.getByRole('status')).toContainText('vez de Agente Bruno');
  await clickWorld(a, [-0.75, 0, 1.2]);
  await expect(a.locator('.log li.err').first()).toContainText('Não é a vez');

  await sync('sheet-001', 1);
  await expect(panel.getByRole('status')).toContainText('restam 3 m');
  await clickWorld(a, [-0.75, 0, 1.2]); // 1 square east (1,5 m)
  await expect(panel.getByRole('status')).toContainText('restam 1,5 m');
  await clickWorld(a, [-2.25, 0, 1.2]); // back (1,5 m): budget used up
  await expect(panel.getByRole('status')).toContainText('restam 0 m');
  await clickWorld(a, [-0.75, 0, 1.2]); // over budget
  await expect(a.locator('.log li.err').first()).toContainText('deslocamento restante');
});
