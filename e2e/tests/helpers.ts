import { expect, type Browser, type Page } from '@playwright/test';

/** Shared E2E helpers. Uses the dev-only `window.__vttDebug` / `__vttProbe` / `__vttGizmo` hooks. */
type Vec3 = [number, number, number];

export async function resetScene(page: Page): Promise<void> {
  const res = await page.request.post('/api/dev/reset');
  expect(res.ok()).toBe(true);
}

/** Opens the client as `user` in its own browser context (separate storage) and waits for the first snapshot. */
export async function openAs(browser: Browser, user: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  // Chromium answers an unfilled prompt with '' (Firefox keeps the default): accept prompts with their default value.
  page.on('dialog', (d) => void (d.type() === 'prompt' ? d.accept(d.defaultValue()) : d.accept()));
  page.on('pageerror', (e) => console.error(`[pageerror ${user}] ${e.message}`));
  await page.goto(`/?user=${user}`);
  await expect(page.locator('.mono')).toContainText('entidades', { timeout: 20_000 });
  return page;
}

export const entityCount = async (page: Page) => Number(/(\d+) entidades/.exec((await page.locator('.mono').first().textContent()) ?? '')?.[1]);
export const revision = async (page: Page) => Number(/revisão (\d+)/.exec((await page.locator('.mono').first().textContent()) ?? '')?.[1]);

export async function enterEditor(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Editar cena' }).click();
  await expect(page.locator('.editor-toolbar')).toBeVisible();
}

export const draft = (page: Page) =>
  page.evaluate(() => (window as any).__vttDebug.editor.getState().draft as { entities: Record<string, any>; regions: Record<string, any>; floors: any[] });
export const historyLength = (page: Page) => page.evaluate(() => (window as any).__vttDebug.editor.temporal.getState().pastStates.length as number);

export async function clickWorld(page: Page, point: Vec3, opts: { shift?: boolean } = {}): Promise<void> {
  await page.waitForFunction(() => !!(window as any).__vttProbe);
  const p = await page.evaluate((w) => (window as any).__vttProbe.point(w), point);
  await page.mouse.move(p.x, p.y);
  if (opts.shift) await page.keyboard.down('Shift');
  await page.mouse.click(p.x, p.y);
  if (opts.shift) await page.keyboard.up('Shift');
  await page.waitForTimeout(150);
}

export async function publish(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Publicar', exact: true }).click();
  await expect(page.locator('.log li').first()).toContainText('Cena publicada');
}

export async function select(page: Page, id: string | null): Promise<void> {
  await page.evaluate((i) => (window as any).__vttDebug.select(i), id);
}

export async function drag(page: Page, from: { x: number; y: number }, dx: number, dy: number): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(from.x + (dx * i) / 10, from.y + (dy * i) / 10);
  await page.mouse.up();
  await page.waitForTimeout(250);
}

/** Switches the camera preset and waits until the camera transition has settled (clicks use projected points). */
export async function setViewAndSettle(page: Page, preset: 'top' | 'iso' | 'perspective'): Promise<void> {
  await page.evaluate((p) => (window as any).__vttDebug.setView({ preset: p }), preset);
  let last = '';
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(100);
    const now = JSON.stringify(await page.evaluate(() => (window as any).__vttProbe.camera()));
    if (now === last) return;
    last = now;
  }
}

/** True when a thumbnail <img> has loaded and is not a flat color (catches blank WebGL reads). */
export async function thumbHasContent(img: import('@playwright/test').Locator): Promise<boolean> {
  await expect(img).toBeVisible();
  return img.evaluate(async (el: HTMLImageElement) => {
    await el.decode().catch(() => undefined);
    const c = document.createElement('canvas');
    c.width = el.naturalWidth;
    c.height = el.naturalHeight;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(el, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    const seen = new Set<number>();
    for (let i = 0; i < d.length; i += 4 * 97) seen.add((d[i]! >> 4) * 256 + (d[i + 1]! >> 4) * 16 + (d[i + 2]! >> 4));
    return seen.size > 8;
  });
}
