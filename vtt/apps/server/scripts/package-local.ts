/**
 * Builds the "Mapa 3D no PC do mestre" packages (Windows .zip, Linux .tar.gz): portable Node (LTS) + cloudflared
 * + bundled server + built client + config.json + double-click launchers. Downloads are verified against the
 * vendors' published SHA-256 (Node SHASUMS256.txt, cloudflared release notes).
 *
 *   PARATUS_SITE_URL=https://… SUPABASE_URL=https://….supabase.co SUPABASE_PUBLISHABLE_KEY=sb_publishable_… \
 *     pnpm --filter @vtt/server package:local
 *
 * Output: vtt/dist-local/. Without the env vars, config.json is written with placeholders to fill in.
 */
import { parseLocalConfig } from '../src/local-host.js';
import { APP_ASSET, bundleFolder, SUM_ASSET, tagNumber } from '../src/updater.js';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';

const serverDir = resolve(import.meta.dirname, '..');
const vttDir = resolve(serverDir, '..', '..');
const outDir = join(vttDir, 'dist-local');
const cacheDir = join(vttDir, '.cache', 'package-local');
mkdirSync(cacheDir, { recursive: true });

const sha256 = (b: Buffer) => createHash('sha256').update(b).digest('hex');

async function download(url: string, file: string, expected?: string): Promise<Buffer> {
  if (!expected) throw new Error(`no published checksum for ${file}`);
  const path = join(cacheDir, file);
  let data: Buffer;
  if (existsSync(path)) data = readFileSync(path);
  else {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`download ${url}: ${res.status}`);
    data = Buffer.from(await res.arrayBuffer());
  }
  if (sha256(data) !== expected) {
    rmSync(path, { force: true });
    throw new Error(`checksum mismatch for ${file}`);
  }
  writeFileSync(path, data);
  return data;
}

async function main() {
  // ---- versions
  const index = (await (await fetch('https://nodejs.org/dist/index.json')).json()) as Array<{ version: string; lts: string | false }>;
  const nodeVersion = index.find((v) => v.lts)!.version;
  const sums = await (await fetch(`https://nodejs.org/dist/${nodeVersion}/SHASUMS256.txt`)).text();
  const nodeSum = (name: string) => sums.split('\n').find((l) => l.endsWith(`  ${name}`))?.split(' ')[0];
  const cf = (await (await fetch('https://api.github.com/repos/cloudflare/cloudflared/releases/latest')).json()) as { tag_name: string; body: string };
  const cfSum = (name: string) => new RegExp(`^${name.replace('.', '\\.')}: ([0-9a-f]{64})`, 'm').exec(cf.body)?.[1];
  console.log(`Node ${nodeVersion}, cloudflared ${cf.tag_name}`);

  // ---- app: bundled server + client
  execFileSync('pnpm', ['--filter', '@vtt/client', 'build'], { cwd: vttDir, stdio: 'inherit', env: { ...process.env, VITE_PARATUS_ORIGINS: '' } });
  const appDir = mkdtempSync(join(tmpdir(), 'mapa3d-app-'));
  await build({
    entryPoints: [join(serverDir, 'src', 'local-host.ts')],
    outfile: join(appDir, 'servidor.mjs'),
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    external: ['bufferutil', 'utf-8-validate'],
    banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
    legalComments: 'external',
    logLevel: 'warning',
  });
  cpSync(join(vttDir, 'apps', 'client', 'dist'), join(appDir, 'cliente'), { recursive: true });
  // Version of this app: the release tag in CI (mapa3d-vN, enables self-update), "dev" for local builds.
  const version = process.env.MAPA3D_VERSION?.trim() || 'dev';
  if (version !== 'dev' && tagNumber(version) === null) throw new Error(`MAPA3D_VERSION must be mapa3d-vN, got ${version}`);
  writeFileSync(join(appDir, 'versao.txt'), version);
  // Fixed starter (never updated): self-update, then runs the newest app (src/start-local.ts, src/updater.ts).
  const starterDir = mkdtempSync(join(tmpdir(), 'mapa3d-starter-'));
  await build({
    entryPoints: [join(serverDir, 'src', 'start-local.ts')],
    outfile: join(starterDir, 'iniciar.mjs'),
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    legalComments: 'none',
    logLevel: 'warning',
  });

  const config = {
    siteUrl: (process.env.PARATUS_SITE_URL ?? 'https://SEU-SITE.vercel.app').trim().replace(/\/+$/, ''),
    supabaseUrl: (process.env.SUPABASE_URL ?? 'https://SEU-PROJETO.supabase.co').trim().replace(/\/+$/, ''),
    supabaseKey: (process.env.SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_COLE_A_CHAVE_PUBLICA').trim(),
    // Releases of this repository are the only update source (GitHub Actions sets GITHUB_REPOSITORY).
    ...(version !== 'dev' && process.env.GITHUB_REPOSITORY ? { atualizacoes: process.env.GITHUB_REPOSITORY, atualizarSozinho: true } : {}),
  };
  if (/service_role|sb_secret_/.test(config.supabaseKey)) throw new Error('Use the publishable/anon key, never a secret key.');
  const missing = ['PARATUS_SITE_URL', 'SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY'].filter((k) => !process.env[k]?.trim());
  // In CI a package with placeholders would be published to the GM: refuse.
  if (missing.length && process.env.CI) throw new Error(`Missing repository variables: ${missing.join(', ')}.`);
  if (missing.length) console.warn('config.json gets placeholders: fill it before sharing.');
  const check = parseLocalConfig(config);
  if (!missing.length && typeof check === 'string') throw new Error(check);

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  // Update file for programs already installed: the app folder as one checked file (+ its SHA-256).
  const appGz = gzipSync(bundleFolder(appDir, version, Number(nodeVersion.slice(1).split('.')[0])), { level: 9 });
  writeFileSync(join(outDir, APP_ASSET), appGz);
  writeFileSync(join(outDir, SUM_ASSET), `${sha256(appGz)}  ${APP_ASSET}\n`);
  const readme = readFileSync(join(serverDir, 'scripts', 'LEIA-ME.txt'), 'utf8')
    .replace('{NODE}', nodeVersion)
    .replace('{CLOUDFLARED}', cf.tag_name);

  for (const target of ['windows', 'linux'] as const) {
    const root = join(outDir, `Mapa3D-Paratus-${target}`);
    const sistema = join(root, 'sistema');
    mkdirSync(join(sistema, 'node'), { recursive: true });
    cpSync(appDir, join(sistema, 'app'), { recursive: true });
    cpSync(join(starterDir, 'iniciar.mjs'), join(sistema, 'iniciar.mjs'));
    writeFileSync(join(root, 'config.json'), JSON.stringify(config, null, 2) + '\n');
    const tmp = mkdtempSync(join(tmpdir(), 'mapa3d-node-'));
    if (target === 'windows') {
      const name = `node-${nodeVersion}-win-x64.zip`;
      await download(`https://nodejs.org/dist/${nodeVersion}/${name}`, name, nodeSum(name));
      execFileSync('unzip', ['-q', join(cacheDir, name), '-d', tmp]);
      const base = join(tmp, `node-${nodeVersion}-win-x64`);
      cpSync(join(base, 'node.exe'), join(sistema, 'node', 'node.exe'));
      cpSync(join(base, 'LICENSE'), join(sistema, 'node', 'LICENSE'));
      const exe = 'cloudflared-windows-amd64.exe';
      const bin = await download(`https://github.com/cloudflare/cloudflared/releases/download/${cf.tag_name}/${exe}`, `${cf.tag_name}-${exe}`, cfSum(exe));
      writeFileSync(join(sistema, 'cloudflared.exe'), bin);
      const cmd = [
        '@echo off',
        'chcp 65001 >nul',
        'title Mapa 3D - Paratus (deixe esta janela aberta durante a sessao)',
        'cd /d "%~dp0"',
        '"sistema\\node\\node.exe" --disable-warning=ExperimentalWarning "sistema\\iniciar.mjs"',
        'echo.',
        'pause',
        '',
      ].join('\r\n');
      writeFileSync(join(root, 'Iniciar Mapa 3D.cmd'), cmd);
      writeFileSync(join(root, 'LEIA-ME.txt'), readme.replace(/\r?\n/g, '\r\n'));
    } else {
      const name = `node-${nodeVersion}-linux-x64.tar.xz`;
      await download(`https://nodejs.org/dist/${nodeVersion}/${name}`, name, nodeSum(name));
      execFileSync('tar', ['-xJf', join(cacheDir, name), '-C', tmp]);
      const base = join(tmp, `node-${nodeVersion}-linux-x64`);
      cpSync(join(base, 'bin', 'node'), join(sistema, 'node', 'node'));
      cpSync(join(base, 'LICENSE'), join(sistema, 'node', 'LICENSE'));
      chmodSync(join(sistema, 'node', 'node'), 0o755);
      const exe = 'cloudflared-linux-amd64';
      const bin = await download(`https://github.com/cloudflare/cloudflared/releases/download/${cf.tag_name}/${exe}`, `${cf.tag_name}-${exe}`, cfSum(exe));
      writeFileSync(join(sistema, 'cloudflared'), bin);
      chmodSync(join(sistema, 'cloudflared'), 0o755);
      const sh = [
        '#!/bin/sh',
        'cd "$(dirname "$0")"',
        './sistema/node/node --disable-warning=ExperimentalWarning ./sistema/iniciar.mjs',
        'printf "\\nPressione Enter para fechar..."; read _',
        '',
      ].join('\n');
      writeFileSync(join(root, 'iniciar-mapa-3d.sh'), sh);
      chmodSync(join(root, 'iniciar-mapa-3d.sh'), 0o755);
      writeFileSync(join(root, 'LEIA-ME.txt'), readme);
    }
    writeFileSync(
      join(sistema, 'LICENCAS.txt'),
      `Node.js ${nodeVersion} — MIT (sistema/node/LICENSE)\ncloudflared ${cf.tag_name} — Apache-2.0 (https://github.com/cloudflare/cloudflared)\nDependências do servidor: veja sistema/app/servidor.mjs.LEGAL.txt\n`,
    );
    rmSync(tmp, { recursive: true, force: true });
    if (target === 'windows') execFileSync('zip', ['-qr', `${root}.zip`, `Mapa3D-Paratus-${target}`], { cwd: outDir });
    else execFileSync('tar', ['-czf', `${root}.tar.gz`, `Mapa3D-Paratus-${target}`], { cwd: outDir });
    console.log(`ok: ${root}`);
  }
  rmSync(appDir, { recursive: true, force: true });
  rmSync(starterDir, { recursive: true, force: true });
}

await main();
