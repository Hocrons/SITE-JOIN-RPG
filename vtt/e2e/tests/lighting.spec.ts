import { expect, test } from '@playwright/test';
import { clickWorld, draft, enterEditor, openAs, publish, resetScene, select, openTab } from './helpers';

test.beforeEach(async ({ page }) => resetScene(page));

const world = (page: import('@playwright/test').Page) => page.evaluate(() => (window as any).__vttDebug.world);

test('player toggles a lamp live; GM places a light, edits it and sets night lighting; hidden lamps never reach players (VTT-037)', async ({ browser }) => {
  const b = await openAs(browser, 'player-b');
  const gm = await openAs(browser, 'gm-1');
  expect((await world(b)).entities['lamp-cozinha']).toBeUndefined(); // kitchen hidden from B
  await b.screenshot({ path: '.tmp/shots/lighting-player-on.png' });

  await select(b, 'lamp-sala');
  await b.getByRole('button', { name: 'Desligar' }).click();
  await expect.poll(async () => (await world(gm)).entities['lamp-sala'].components.switchable.on).toBe(false);
  await b.screenshot({ path: '.tmp/shots/lighting-player-off.png' });

  await enterEditor(gm);
  await gm.keyboard.press('6');
  await clickWorld(gm, [-3, 0, 3]);
  const lamp = Object.values((await draft(gm)).entities).find((e: any) => e.id.startsWith('lamp-') && !e.id.match(/^lamp-(sala|escritorio|cozinha|corredor|quarto)$/)) as any;
  expect(lamp?.regionId).toBe('r-sala');
  const intensity = gm.locator('.light-fields .num-field', { hasText: 'Intensidade' }).locator('input');
  await intensity.fill('12');
  await intensity.press('Enter');
  await expect.poll(async () => (await draft(gm)).entities[lamp.id].components.light.intensity).toBe(12);
  await gm.getByLabel('Tipo de luz').selectOption('spot');
  await gm.getByLabel('Efeito').selectOption('flicker');
  await expect.poll(async () => (await draft(gm)).entities[lamp.id].components.light).toMatchObject({ kind: 'spot', angle: 30, pitch: 30, effect: 'flicker' });
  const pitch = gm.locator('.light-fields .num-field', { hasText: 'Inclinação' }).locator('input');
  await pitch.fill('60');
  await pitch.press('Enter');
  await expect.poll(async () => (await draft(gm)).entities[lamp.id].components.light.pitch).toBe(60);
  await openTab(gm, 'Cena');
  await gm.getByLabel('Iluminação da cena').selectOption('night');
  await publish(gm);
  await expect.poll(async () => (await world(b)).settings.lighting).toBe('night');
  expect((await world(b)).entities[lamp.id].components.light).toMatchObject({ intensity: 12, kind: 'spot', effect: 'flicker' });
  await b.waitForTimeout(800);
  await b.screenshot({ path: '.tmp/shots/lighting-player-night.png' });
});
