// VTT-036 + VTT-033: outliner select/rename/delete, region rename; save prefab, place it in a hidden room, publish;
// player B must not see the placed copy. Requires `pnpm dev` with a throwaway VTT_DB. Usage: node outliner-prefab-flow.mjs <outdir>
import puppeteer from 'puppeteer-core';
const out = process.argv[2];
const browser = await puppeteer.launch({ browser: 'firefox', executablePath: '/usr/bin/firefox', headless: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
const results = [];
const check = (name, ok, detail = '') => results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${detail}`);
async function open(user) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 1000 });
  page.on('pageerror', (e) => errors.push(user + ': ' + String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(user + ': ' + m.text()); });
  page.on('dialog', (d) => (d.type() === 'prompt' ? d.accept('Armário modelo') : d.accept()));
  await page.goto(`http://127.0.0.1:5173/?user=${user}`, { waitUntil: 'load' });
  return page;
}
const b = await open('player-b');
const gm = await open('gm-1');
await wait(3500);
await gm.bringToFront();
const count = (p) => p.evaluate(() => Number(/(\d+) entidades/.exec(document.querySelector('.mono')?.textContent ?? '')?.[1]));
const bBefore = await count(b);
await gm.evaluate(() => window.__vttDebug.enterEditor());
await wait(1200);
const draft = () => gm.evaluate(() => window.__vttDebug.editor.getState().draft);
const clickRow = async (name) => {
  // Focus the tree first: react-arborist scrolls back to the focused node when the tree gains focus.
  if (!(await gm.evaluate(() => !!document.activeElement?.closest('[role="tree"]')))) {
    const first = await gm.evaluate(() => {
      const r = document.querySelector('.outliner .tree-row').getBoundingClientRect();
      return { x: r.left + 30, y: r.top + r.height / 2 };
    });
    await gm.mouse.click(first.x, first.y);
    await wait(200);
  }
  const box = await gm.evaluate((n) => {
    const row = [...document.querySelectorAll('.outliner .tree-row')].find((r) => r.querySelector('.tree-name')?.textContent.trim().startsWith(n));
    if (!row) return null;
    row.scrollIntoView({ block: 'center' });
    const r = row.querySelector('.tree-name').getBoundingClientRect();
    return { x: r.left + 10, y: r.top + r.height / 2 };
  }, name);
  if (!box) return false;
  await gm.mouse.click(box.x, box.y);
  return true;
};
const inspectorId = () => gm.evaluate(() => document.querySelector('.inspector .mono')?.textContent);

check('outliner row found', await clickRow('Armário antigo'));
await wait(300);
check('outliner click selects entity', (await inspectorId()) === 'cabinet-1', await inspectorId());
await gm.keyboard.press('F2');
await wait(200);
await gm.keyboard.down('Control'); await gm.keyboard.press('a'); await gm.keyboard.up('Control');
await gm.keyboard.type('Armário renomeado');
await gm.keyboard.press('Enter');
await wait(300);
check('F2 renames entity', (await draft()).entities['cabinet-1'].name === 'Armário renomeado');

const rb = await gm.evaluate(() => {
  const input = document.querySelector('.region-edit input[aria-label$="Sala de estar"]');
  input.scrollIntoView({ block: 'center' });
  const r = input.getBoundingClientRect();
  return { x: r.left + 10, y: r.top + r.height / 2 };
});
await gm.mouse.click(rb.x, rb.y);
await gm.keyboard.down('Control'); await gm.keyboard.press('a'); await gm.keyboard.up('Control');
await gm.keyboard.type('Sala grande');
await gm.keyboard.press('Enter');
await wait(200);
check('region renamed', (await draft()).regions['r-sala'].name === 'Sala grande');

await clickRow('Mesa de centro');
await wait(200);
await gm.keyboard.press('Delete');
await wait(300);
check('Del in outliner removes entity once', !(await draft()).entities['table-sala'] && !(await gm.evaluate(() => [...document.querySelectorAll('.log li.err')].length)));

// Prefab: save cabinet, place in hidden kitchen
await clickRow('Armário renomeado');
await wait(300);
await gm.evaluate(() => [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Salvar como prefab')?.click());
await wait(1000);
const listed = await gm.evaluate(() => [...document.querySelectorAll('.prefab-list li')].map((l) => l.textContent));
check('prefab saved and listed', listed.some((l) => l.includes('Armário modelo')), JSON.stringify(listed));
await gm.evaluate(() => [...document.querySelectorAll('.prefab-list button')].find((x) => x.textContent.trim() === 'Colocar')?.click());
await wait(800);
const ids0 = new Set(Object.keys((await draft()).entities));
const pt = await gm.evaluate(() => window.__vttProbe.point([2.5, 0, 2]));
await gm.mouse.click(pt.x, pt.y);
await wait(400);
const d = await draft();
const added = Object.values(d.entities).filter((e) => !ids0.has(e.id));
const root = added.find((e) => e.parentId === null);
check('prefab placed with subtree', added.length >= 4 && !!root?.prefabRef, `added=${added.length}`);
check('placed root inherits hidden room region', root?.regionId === 'r-cozinha', root?.regionId);
await gm.screenshot({ path: `${out}/26-outliner-prefab-gm.png` });

await gm.evaluate(() => [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Publicar')?.click());
await wait(1500);
const bAfter = await count(b);
check('player B: table removed, hidden copy not sent', bAfter === bBefore - 1, `${bBefore} -> ${bAfter}`);
console.log(results.join('\n'));
console.log('ERRORS', JSON.stringify(errors.slice(0, 5)));
await browser.close();
