import puppeteer from 'puppeteer-core';
const out = process.argv[2];
const browser = await puppeteer.launch({ browser: 'firefox', executablePath: '/usr/bin/firefox', headless: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
async function open(user) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 900 });
  page.on('pageerror', (e) => errors.push(user + ': ' + String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(user + ': ' + m.text()); });
  await page.goto(`http://127.0.0.1:5173/?user=${user}`, { waitUntil: 'load' });
  return page;
}
const info = (p) => p.evaluate(() => ({
  status: document.querySelector('.conn')?.textContent,
  presence: document.querySelector('.presence')?.textContent,
  data: document.querySelector('.mono')?.textContent,
  log: [...document.querySelectorAll('.log li')].map((l) => l.textContent),
}));
const gm = await open('gm-1');
const b = await open('player-b');
await wait(3500);
console.log('B before', JSON.stringify(await info(b)));
await gm.evaluate(() => window.__vttDebug.dispatch({ type: 'setRegionRevealed', regionId: 'r-cozinha', revealedTo: 'all' }, 'Cozinha revelada.'));
await wait(1500);
console.log('B after reveal', JSON.stringify(await info(b)));
console.log('GM', JSON.stringify(await info(gm)));
await b.bringToFront();
await wait(1000);
await b.screenshot({ path: `${out}/10-mp-playerB-after-reveal.png` });
const denied = await b.evaluate(() => { window.__vttDebug.dispatch({ type: 'setHidden', entityId: 'pc-a', hidden: true }, 'não deveria'); });
await wait(800);
console.log('B after forbidden', JSON.stringify((await info(b)).log));
console.log('ERRORS', JSON.stringify(errors.slice(0, 5)));
await browser.close();
