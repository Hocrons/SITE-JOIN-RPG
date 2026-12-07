import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkForUpdate, currentApp, rollback } from './updater.js';

/**
 * Fixed starter of the GM package (`sistema/iniciar.mjs`): updates the app when there is a new version, then runs
 * it. It never changes itself, Node or cloudflared, so a broken update can always fall back to the bundled app.
 */
type Launcher = { runLauncher(opts: { root: string; appDir: string; version: string }): Promise<void> };

async function load(dir: string): Promise<Launcher> {
  const mod = (await import(pathToFileURL(join(dir, 'servidor.mjs')).href)) as Partial<Launcher>;
  if (typeof mod.runLauncher !== 'function') throw new Error('versão sem iniciador');
  return mod as Launcher;
}

async function main(): Promise<void> {
  const sistema = dirname(fileURLToPath(import.meta.url));
  const root = resolve(sistema, '..');
  let cfg: { atualizarSozinho?: unknown; atualizacoes?: unknown } = {};
  try {
    cfg = JSON.parse(readFileSync(join(root, 'config.json'), 'utf8'));
  } catch {
    /* the launcher reports config problems */
  }
  if (cfg.atualizarSozinho !== false && typeof cfg.atualizacoes === 'string') {
    console.log('Procurando atualização do Mapa 3D…');
    console.log(await checkForUpdate({ sistema, repo: cfg.atualizacoes }));
  }
  let app = currentApp(sistema);
  let launcher: Launcher;
  try {
    launcher = await load(app.dir);
  } catch {
    if (app.dir === join(sistema, 'app')) throw new Error('O programa está incompleto: baixe o pacote de novo.');
    console.log(`A versão ${app.version} não abriu; voltando para a anterior.`);
    rollback(sistema, app.version);
    app = currentApp(sistema);
    launcher = await load(app.dir);
  }
  await launcher.runLauncher({ root, appDir: app.dir, version: app.version });
}

main().catch((e: unknown) => {
  console.error(`\nERRO: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
