// Portable TEST build of the desktop app (Phase 0 check on another machine; the real installers come from
// electron-builder in Phase 4). Usage: node scripts/pack-test.mjs <win32|linux> <siteUrl>
// Output: vtt/dist-local/Mapa3D-Desktop-teste-<platform>.zip
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pkgDir = resolve(here, '..');
const [platform = 'win32', siteUrl] = process.argv.slice(2);
if (!['win32', 'linux'].includes(platform) || !/^https:\/\//.test(siteUrl ?? '')) {
  console.error('uso: node scripts/pack-test.mjs <win32|linux> <https://site>');
  process.exit(1);
}
// pnpm links: resolve from the real package folder so its own dependencies are found.
const require = createRequire(realpathSync(join(pkgDir, 'node_modules', 'electron', 'package.json')));
const { downloadArtifact } = require('@electron/get'); // checksum-verified download, cached
const version = JSON.parse(readFileSync(join(pkgDir, 'node_modules', 'electron', 'package.json'), 'utf8')).version;

execFileSync('node', ['build.mjs'], { cwd: pkgDir, stdio: 'inherit' });
const zip = await downloadArtifact({ version, platform, arch: 'x64', artifactName: 'electron' });

const outRoot = resolve(pkgDir, '..', '..', 'dist-local');
const name = `Mapa3D-Desktop-teste-${platform === 'win32' ? 'windows' : 'linux'}`;
const dir = join(outRoot, name);
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
execFileSync('unzip', ['-q', zip, '-d', dir]);

const app = join(dir, 'resources', 'app');
mkdirSync(app, { recursive: true });
cpSync(join(pkgDir, 'dist'), join(app, 'dist'), { recursive: true });
cpSync(join(pkgDir, 'static'), join(app, 'static'), { recursive: true });
const { name: _n, version: v, description, main } = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'mapa3d-paratus', productName: 'Mapa 3D Paratus', version: v, description, main }, null, 2));
writeFileSync(join(dir, 'config.json'), JSON.stringify({ siteUrl }, null, 2));
// Trim unused locales (keep pt-BR/en): smaller download, same behavior.
for (const f of readdirSafe(join(dir, 'locales'))) if (!/^(pt-BR|en-US)\.pak$/.test(f)) rmSync(join(dir, 'locales', f));
const exe = platform === 'win32' ? 'electron.exe' : 'electron';
const nl = platform === 'win32' ? '\r\n' : '\n';
writeFileSync(
  join(dir, 'LEIA-ME-TESTE.txt'),
  [
    'Mapa 3D Paratus — versão de TESTE da placa de vídeo',
    '',
    `1. Abra "${exe}" (no Windows pode aparecer o aviso do SmartScreen: "Mais informações" > "Executar assim mesmo").`,
    '2. O app abre o site. Aperte Ctrl+Shift+D para a tela de Diagnóstico.',
    '3. Veja a linha grande (Placa dedicada / integrada) e o nome da placa. Mande uma foto ou copie o texto do relatório.',
    '4. Teste também o botão "Usar placa integrada" e depois volte para "Usar placa dedicada".',
    '',
    'Nada é instalado: para remover, apague a pasta.',
  ].join(nl),
);
const out = join(outRoot, `${name}.zip`);
rmSync(out, { force: true });
execFileSync('zip', ['-qr9', out, name], { cwd: outRoot });
console.log(out);

function readdirSafe(p) {
  try {
    return readdirSync(p);
  } catch {
    return [];
  }
}
