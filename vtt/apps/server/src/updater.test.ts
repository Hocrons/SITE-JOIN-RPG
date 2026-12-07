import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { APP_ASSET, checkForUpdate, currentApp, installApp, pickUpdate, rollback, SUM_ASSET, unpackApp, type Fetcher } from './updater.js';

const rel = (tag: string, withAssets = true) => ({
  tag_name: tag,
  assets: withAssets ? [{ name: APP_ASSET, browser_download_url: `https://x/${tag}/app` }, { name: SUM_ASSET, browser_download_url: `https://x/${tag}/sum` }] : [],
});
const pack = (version: string, files: Record<string, string> = { 'servidor.mjs': 'export async function runLauncher(){}', 'cliente/index.html': '<html>' }, nodeMin = 22) => {
  const gz = gzipSync(JSON.stringify({ format: 'mapa3d-app.v1', version, nodeMin, files: Object.fromEntries(Object.entries(files).map(([k, v]) => [k, Buffer.from(v).toString('base64')])) }));
  return { gz, sum: createHash('sha256').update(gz).digest('hex') };
};

let sistema: string;
beforeEach(() => {
  sistema = mkdtempSync(join(tmpdir(), 'mapa3d-upd-'));
  mkdirSync(join(sistema, 'app'));
  writeFileSync(join(sistema, 'app', 'servidor.mjs'), '');
  writeFileSync(join(sistema, 'app', 'versao.txt'), 'mapa3d-v1');
});
afterEach(() => rmSync(sistema, { recursive: true, force: true }));

describe('GM program self-update', () => {
  it('picks the newest complete release above the installed one', () => {
    expect(pickUpdate([rel('mapa3d-v2'), rel('mapa3d-v4', false), rel('mapa3d-v3'), rel('outra-v9'), rel('mapa3d-v1')], 1)?.tag).toBe('mapa3d-v3');
    expect(pickUpdate([rel('mapa3d-v1')], 1)).toBeNull();
  });

  it('refuses a wrong checksum, another version, unsafe paths or a newer Node', () => {
    const ok = pack('mapa3d-v2');
    expect(unpackApp(ok.gz, ok.sum, 'mapa3d-v2', 24)).toMatchObject({ version: 'mapa3d-v2' });
    expect(unpackApp(ok.gz, '0'.repeat(64), 'mapa3d-v2', 24)).toMatch(/checksum/);
    expect(unpackApp(ok.gz, ok.sum, 'mapa3d-v3', 24)).toMatch(/formato/);
    for (const bad of ['../fora.js', 'cliente/../../x', '/abs', 'a/./b', 'c:\\\\x']) {
      const p = pack('mapa3d-v2', { 'servidor.mjs': '', [bad]: 'x' });
      expect(unpackApp(p.gz, p.sum, 'mapa3d-v2', 24), bad).toMatch(/caminho/);
    }
    const nodeNew = pack('mapa3d-v2', undefined, 30);
    expect(unpackApp(nodeNew.gz, nodeNew.sum, 'mapa3d-v2', 24)).toMatch(/Node/);
  });

  it('installs, runs the newest, keeps two updates and rolls back', () => {
    expect(currentApp(sistema)).toEqual({ version: 'mapa3d-v1', dir: join(sistema, 'app') });
    for (const v of ['mapa3d-v2', 'mapa3d-v3', 'mapa3d-v4']) installApp(sistema, unpackApp(pack(v).gz, pack(v).sum, v, 24) as never);
    expect(currentApp(sistema).version).toBe('mapa3d-v4');
    expect(readFileSync(join(sistema, 'atualizacoes', 'mapa3d-v4', 'cliente', 'index.html'), 'utf8')).toBe('<html>');
    expect(existsSync(join(sistema, 'atualizacoes', 'mapa3d-v2'))).toBe(false);
    rollback(sistema, 'mapa3d-v4');
    expect(currentApp(sistema).version).toBe('mapa3d-v3');
    rollback(sistema, 'mapa3d-v3');
    expect(currentApp(sistema).dir).toBe(join(sistema, 'app'));
  });

  it('checks GitHub, downloads and installs; offline or test builds keep running', async () => {
    const p = pack('mapa3d-v2');
    const fake: Fetcher = async (url) => {
      const body = url.includes('/releases') ? JSON.stringify([rel('mapa3d-v2')]) : url.endsWith('/sum') ? `${p.sum}  ${APP_ASSET}\n` : '';
      const buf = url.endsWith('/app') ? p.gz : Buffer.from(body);
      return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer };
    };
    expect(await checkForUpdate({ sistema, repo: 'Hocrons/SITE-JOIN-RPG', fetch: fake, nodeMajor: 24 })).toMatch(/atualizado para a versão mapa3d-v2/);
    expect(currentApp(sistema).version).toBe('mapa3d-v2');
    expect(await checkForUpdate({ sistema, repo: 'Hocrons/SITE-JOIN-RPG', fetch: fake, nodeMajor: 24 })).toMatch(/atualizado \(versão mapa3d-v2\)/);
    const offline: Fetcher = async () => {
      throw new Error('offline');
    };
    expect(await checkForUpdate({ sistema, repo: 'Hocrons/SITE-JOIN-RPG', fetch: offline })).toMatch(/Sem conexão/);
    writeFileSync(join(sistema, 'app', 'versao.txt'), 'dev');
    rmSync(join(sistema, 'atualizacoes'), { recursive: true });
    expect(await checkForUpdate({ sistema, repo: 'Hocrons/SITE-JOIN-RPG', fetch: fake })).toMatch(/desligada/);
  });
});
