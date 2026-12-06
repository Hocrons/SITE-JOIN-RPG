import puppeteer from 'puppeteer-core';
import { execSync, spawn } from 'node:child_process';
const SP = process.argv[2];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ browser: 'firefox', executablePath: '/usr/bin/firefox', headless: true });
const b = await browser.newPage();
await b.goto('http://127.0.0.1:5173/?user=player-b', { waitUntil: 'load' });
await wait(3000);
const info = () => b.evaluate(() => [document.querySelector('.conn')?.textContent, document.querySelector('.mono')?.textContent, document.querySelector('.loading')?.textContent]);
console.log('before', JSON.stringify(await info()));
for (const line of execSync('ps -eo pid=,args=').toString().split('\n')) {
  if (line.includes('tsx') && line.includes('src/main.ts')) process.kill(Number(line.trim().split(' ')[0]), 'SIGTERM');
}
await wait(1500);
console.log('server down', JSON.stringify(await info()));
const srv = spawn('pnpm', ['--filter', '@vtt/server', 'start'], {
  cwd: '/home/nikoon/Projects/OP-table-top', env: { ...process.env, VTT_DEV_AUTH: '1', VTT_DB: `${SP}/e2e.sqlite` }, detached: true, stdio: 'ignore' });
srv.unref();
await wait(9000);
console.log('after restart', JSON.stringify(await info()));
await browser.close();
