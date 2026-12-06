// VTT-031: drag real TransformControls handles (translate X arrow, rotate Y ring) with grid snap; one undo step per drag.
// Requires `pnpm dev` with a throwaway VTT_DB. Usage: node gizmo-flow.mjs <outdir>
import puppeteer from 'puppeteer-core';
const out = process.argv[2];
const browser = await puppeteer.launch({ browser: 'firefox', executablePath: '/usr/bin/firefox', headless: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
const results = [];
const check = (name, ok, detail = '') => results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${detail}`);
const page = await browser.newPage();
await page.setViewport({ width: 1600, height: 900 });
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('dialog', (d) => d.accept());
await page.goto('http://127.0.0.1:5173/?user=gm-1', { waitUntil: 'load' });
await wait(3500);
await page.evaluate(() => window.__vttDebug.enterEditor());
await wait(1000);
const ID = 'cabinet-1';
const tr = () => page.evaluate((id) => window.__vttDebug.editor.getState().draft.entities[id].transform, ID);
const past = () => page.evaluate(() => window.__vttDebug.editor.temporal.getState().pastStates.length);
await page.evaluate((id) => window.__vttDebug.select(id), ID);
await page.evaluate(() => window.__vttDebug.focus('cabinet-1'));
await wait(1500);

async function drag(from, dx, dy) {
  await page.mouse.move(from.x, from.y);
  await wait(100);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) { await page.mouse.move(from.x + (dx * i) / 10, from.y + (dy * i) / 10); await wait(30); }
  await page.mouse.up();
  await wait(300);
}

// Translate: grab the X arrow shaft and drag along its screen direction.
const t0 = await tr();
const a = await page.evaluate((id) => window.__vttProbe.handle(id, [0.35, 0, 0]), ID);
const b = await page.evaluate((id) => window.__vttProbe.handle(id, [0.6, 0, 0]), ID);
const len = Math.hypot(b.x - a.x, b.y - a.y);
await drag(a, ((b.x - a.x) / len) * 120, ((b.y - a.y) / len) * 120);
const t1 = await tr();
const dX = t1.position[0] - t0.position[0];
check('translate drag moves along X only', dX > 0.2 && t1.position[2] === t0.position[2] && t1.position[1] === t0.position[1], `dX=${dX.toFixed(3)} z=${t1.position[2]}`);
check('translate snapped to 0.25 m', Math.abs(t1.position[0] * 4 - Math.round(t1.position[0] * 4)) < 1e-6, `x=${t1.position[0]}`);
check('one undo step per drag', (await past()) === 1, `past=${await past()}`);
await page.bringToFront();
await page.screenshot({ path: `${out}/22-gizmo-translate.png` });

// Rotate: switch tool with E, drag along the Y ring tangent.
await page.keyboard.press('e');
await page.evaluate(() => window.__vttDebug.setView({ preset: 'top' }));
await wait(1500);
// Find a point on the real Y ring via hover (the gizmo reports the hovered axis).
const c = await page.evaluate((id) => window.__vttProbe.handle(id, [0, 0, 0]), ID);
let r0 = null;
outer: for (let rad = 50; rad <= 130; rad += 6) {
  for (let ang = 0; ang < 360; ang += 20) {
    const pt = { x: c.x + rad * Math.cos((ang * Math.PI) / 180), y: c.y + rad * Math.sin((ang * Math.PI) / 180) };
    await page.mouse.move(pt.x, pt.y);
    if ((await page.evaluate(() => window.__vttGizmo?.axis)) === 'Y') { r0 = { ...pt, ang }; break outer; }
  }
}
check('Y ring found by hover', !!r0);
if (r0) {
  const tx = -Math.sin((r0.ang * Math.PI) / 180), ty = Math.cos((r0.ang * Math.PI) / 180);
  await drag(r0, tx * 150, ty * 150);
}
const t2 = await tr();
const step = Math.PI / 12;
check('rotate changes Y only', t2.rotation[1] !== t1.rotation[1] && t2.rotation[0] === t1.rotation[0] && t2.rotation[2] === t1.rotation[2], `ry=${t2.rotation[1].toFixed(4)}`);
check('rotation snapped to 15°', Math.abs(t2.rotation[1] / step - Math.round(t2.rotation[1] / step)) < 1e-4);
check('position unchanged by rotate', JSON.stringify(t2.position) === JSON.stringify(t1.position));
await page.screenshot({ path: `${out}/23-gizmo-rotate.png` });

await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.press('z'); await page.keyboard.up('Control');
await wait(300);
check('undo restores original transform', JSON.stringify(await tr()) === JSON.stringify(t0));

// Clicking a cabinet part selects the root in the editor.
await page.evaluate(() => window.__vttDebug.select(null));
console.log(results.join('\n'));
console.log('ERRORS', JSON.stringify(errors.slice(0, 5)));
await browser.close();
