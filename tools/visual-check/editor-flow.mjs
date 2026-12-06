// M3 editor slice: GM enters editor, edits/undoes/duplicates, publishes; player B receives the result.
// Requires `pnpm dev` with a throwaway VTT_DB. Usage: node editor-flow.mjs <outdir>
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
const clickText = (p, text) => p.evaluate((t) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(t))?.click(), text);
const draftName = (p, id) => p.evaluate((id) => window.__vttDebug.editor.getState().draft?.entities[id]?.name, id);
const draftX = (p, id) => p.evaluate((id) => window.__vttDebug.editor.getState().draft?.entities[id]?.transform.position[0], id);

const gm = await open('gm-1');
const b = await open('player-b');
await wait(3500);
const bBefore = await b.evaluate(() => document.querySelector('.mono')?.textContent);
await gm.bringToFront(); // lazy editor chunks resolve only in the active tab (headless)

await clickText(gm, 'Editar cena');
await wait(1000);
check('editor opens', (await gm.evaluate(() => !!document.querySelector('.editor-toolbar'))));
await gm.evaluate(() => window.__vttDebug.select('cabinet-1'));
await wait(300);
// Edit X via inspector input
const x0 = await draftX(gm, 'cabinet-1');
await gm.evaluate(() => {
  const input = [...document.querySelectorAll('.num-field')].find((l) => l.textContent.startsWith('X'))?.querySelector('input');
  input.focus();
});
await gm.keyboard.down('Control'); await gm.keyboard.press('a'); await gm.keyboard.up('Control');
await gm.keyboard.type('2.5');
await gm.keyboard.press('Enter');
await wait(200);
check('inspector edits X', (await draftX(gm, 'cabinet-1')) === 2.5, `x0=${x0}`);
await gm.evaluate(() => document.activeElement?.blur());
await gm.keyboard.down('Control'); await gm.keyboard.press('z'); await gm.keyboard.up('Control');
await wait(200);
check('Ctrl+Z undoes', (await draftX(gm, 'cabinet-1')) === x0);
await gm.keyboard.down('Control'); await gm.keyboard.down('Shift'); await gm.keyboard.press('Z'); await gm.keyboard.up('Shift'); await gm.keyboard.up('Control');
await wait(200);
check('Ctrl+Shift+Z redoes', (await draftX(gm, 'cabinet-1')) === 2.5);
await gm.keyboard.down('Control'); await gm.keyboard.press('d'); await gm.keyboard.up('Control');
await wait(300);
const dupCount = await gm.evaluate(() => Object.keys(window.__vttDebug.editor.getState().draft.entities).filter((k) => k.startsWith('cabinet-1-c')).length);
check('Ctrl+D duplicates subtree', dupCount > 3, `copies=${dupCount}`);
await gm.bringToFront();
await wait(1000);
await gm.screenshot({ path: `${out}/20-editor-gm.png` });

await clickText(gm, 'Publicar');
await wait(1500);
const gmLog = await gm.evaluate(() => [...document.querySelectorAll('.log li')].map((l) => l.textContent));
check('publish ok', gmLog.some((l) => l.includes('Cena publicada')), JSON.stringify(gmLog.slice(0, 2)));
const bAfter = await b.evaluate(() => document.querySelector('.mono')?.textContent);
check('player receives new snapshot', bBefore !== bAfter, `${bBefore} -> ${bAfter}`);

await clickText(gm, 'Sair do editor');
await wait(500);
check('editor closes', !(await gm.evaluate(() => !!document.querySelector('.editor-toolbar'))));
await b.bringToFront();
await wait(800);
await b.screenshot({ path: `${out}/21-editor-playerB-after-publish.png` });
console.log(results.join('\n'));
console.log('ERRORS', JSON.stringify(errors.slice(0, 5)));
await browser.close();
