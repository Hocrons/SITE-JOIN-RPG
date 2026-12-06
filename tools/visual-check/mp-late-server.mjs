import puppeteer from 'puppeteer-core';
import { execSync, spawn } from 'node:child_process';
const SP = process.argv[2];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
for (const line of execSync('ps -eo pid=,args=').toString().split('\n')) {
  if (line.includes('tsx') && line.includes('src/main.ts')) process.kill(Number(line.trim().split(' ')[0]), 'SIGTERM');
}
await wait(1500);
const browser = await puppeteer.launch({ browser: 'firefox', executablePath: '/usr/bin/firefox', headless: true });
const p = await browser.newPage();
await p.goto('http://127.0.0.1:5173/?user=player-a', { waitUntil: 'load' });
await wait(2000);
const info = () => p.evaluate(() => [document.querySelector('.conn')?.textContent ?? null, document.querySelector('.loading')?.textContent ?? null]);
console.log('no server', JSON.stringify(await info()));
spawn('pnpm', ['--filter', '@vtt/server', 'start'], { cwd: '/home/nikoon/Projects/OP-table-top', env: { ...process.env, VTT_DEV_AUTH: '1', VTT_DB: `${SP}/e2e.sqlite` }, detached: true, stdio: 'ignore' }).unref();
await wait(12000);
console.log('server up', JSON.stringify(await info()));
await browser.close();
