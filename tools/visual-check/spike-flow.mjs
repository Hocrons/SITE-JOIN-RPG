import puppeteer from 'puppeteer-core';
const out = process.argv[2];
const browser = await puppeteer.launch({ browser: 'firefox', executablePath: '/usr/bin/firefox', headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 1600, height: 900 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'load' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await wait(3000);
await page.screenshot({ path: `${out}/05-gm-iso-cutaway.png` });
await page.select('.viewer-select select', 'player-a');
await wait(300);
const r = await page.evaluate(() => {
  const d = window.__vttDebug;
  return [
    d.dispatch({ type: 'open', entityId: 'cabinet-1-drawer', characterId: 'pc-a' }, 'drawer'),
  ];
});
await wait(200);
const r2 = await page.evaluate(() => [window.__vttDebug.dispatch({ type: 'open', entityId: 'cabinet-1-door' }, 'door')]);
await wait(200);
const r3 = await page.evaluate(() => [window.__vttDebug.dispatch({ type: 'collect', itemId: 'item-key', characterId: 'pc-a' }, 'key')]);
await wait(200);
const r4 = await page.evaluate(() => [window.__vttDebug.dispatch({ type: 'open', entityId: 'cabinet-1-drawer', characterId: 'pc-a' }, 'drawer2')]);
await wait(200);
await page.evaluate(() => { window.__vttDebug.select('cabinet-1'); window.__vttDebug.focus('cabinet-1'); });
await wait(2500);
await page.screenshot({ path: `${out}/06-playerA-cabinet.png` });
await page.select('.viewer-select select', 'player-b');
await wait(1500);
await page.screenshot({ path: `${out}/07-playerB-cabinet.png` });
const log = await page.evaluate(() => [...document.querySelectorAll('.log li')].map((l) => l.className + ':' + l.textContent));
console.log('RESULTS', JSON.stringify([r, r2, r3, r4]));
console.log('LOG', JSON.stringify(log));
console.log('ERRORS', JSON.stringify(errors.slice(0, 5)));
await browser.close();
