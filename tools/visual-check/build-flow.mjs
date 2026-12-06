// VTT-032: GM builds a room (new hidden region), an exterior wall and a door by clicking in the 3D view, publishes;
// player B sees the layout but not the region. Requires `pnpm dev` with a throwaway VTT_DB. Usage: node build-flow.mjs <outdir>
import puppeteer from 'puppeteer-core';
const out = process.argv[2];
const browser = await puppeteer.launch({ browser: 'firefox', executablePath: '/usr/bin/firefox', headless: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
const results = [];
const check = (name, ok, detail = '') => results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${detail}`);
async function open(user) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 900 });
  page.on('pageerror', (e) => errors.push(user + ': ' + String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(user + ': ' + m.text()); });
  page.on('dialog', (d) => d.accept());
  await page.goto(`http://127.0.0.1:5173/?user=${user}`, { waitUntil: 'load' });
  return page;
}
const b = await open('player-b');
const gm = await open('gm-1');
await wait(3500);
await gm.bringToFront();
await gm.evaluate(() => window.__vttDebug.enterEditor());
await wait(1000);
const bRev0 = await b.evaluate(() => Number(/revisão (\d+)/.exec(document.querySelector('.mono')?.textContent ?? '')?.[1]));
const draft = () => gm.evaluate(() => window.__vttDebug.editor.getState().draft);
const click = async (w) => {
  const p = await gm.evaluate((w) => window.__vttProbe.point(w), w);
  await gm.mouse.click(p.x, p.y);
  await wait(250);
};
const ids0 = new Set(Object.keys((await draft()).entities));
const added = (d) => Object.values(d.entities).filter((e) => !ids0.has(e.id));
const n0 = ids0.size;
const r0 = Object.keys((await draft()).regions).length;

await gm.keyboard.press('2'); // room
await click([6.1, 0, -1.9]);
await click([8.9, 0, 1.9]);
let d = await draft();
const newRegion = Object.values(d.regions).find((r) => r.name.startsWith('Cômodo'));
check('room creates slab + hidden region', Object.keys(d.entities).length === n0 + 1 && Object.keys(d.regions).length === r0 + 1 && JSON.stringify(newRegion?.revealedTo) === '[]', newRegion?.name);
const slab = added(d).find((e) => e.structure?.role === 'floor');
check('room snapped to grid', JSON.stringify(slab?.visual.size) === '[3,0.1,4]', JSON.stringify(slab?.visual.size));

await gm.keyboard.press('1'); // wall
await gm.evaluate(() => [...document.querySelectorAll('label.check')].find((l) => l.textContent.includes('Parede externa'))?.querySelector('input')?.click());
await click([6, 0, 2]);
await click([9, 0, 2]);
d = await draft();
const wall = added(d).find((e) => e.structure?.role === 'wall');
check('exterior wall created', !!wall && wall.structure.exteriorNormal?.[2] > 0, JSON.stringify(wall?.structure));

await gm.keyboard.press('3'); // door
await gm.evaluate(() => window.__vttDebug.setView({ wallMode: 'up' })); // cutaway lowers walls facing the camera
await wait(800);
await click([7.5, 1.2, 2.08]);
d = await draft();
const doorPieces = added(d).filter((e) => e.structure?.role === 'wall');
check('door cut into wall (3 pieces, wall replaced)', doorPieces.length === 3 && !d.entities[wall?.id], `pieces=${doorPieces.length}`);
const past = await gm.evaluate(() => window.__vttDebug.editor.temporal.getState().pastStates.length);
check('three tool actions = three undo steps', past === 3, `past=${past}`);
await gm.screenshot({ path: `${out}/24-build-gm.png` });

await gm.evaluate(() => [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Publicar')?.click());
await wait(1500);
const bInfo = await b.evaluate(() => document.querySelector('.mono')?.textContent);
check('player B snapshot updated', bInfo?.includes(`revisão ${bRev0 + 1}`), bInfo);
await b.bringToFront();
await b.evaluate(() => window.__vttDebug.setView({ preset: 'iso' }));
await wait(1200);
await b.screenshot({ path: `${out}/25-build-playerB.png` });
console.log(results.join('\n'));
console.log('ERRORS', JSON.stringify(errors.slice(0, 5)));
await browser.close();
