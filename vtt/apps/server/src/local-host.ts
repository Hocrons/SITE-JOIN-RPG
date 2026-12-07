import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './start.js';

/**
 * "Mapa 3D no PC do mestre": one double-click starts the server on this computer, opens a free Cloudflare quick
 * tunnel (no account) and opens the site in the browser with the new address, so the site saves it for the mesa.
 * Package layout (scripts/package-local.ts):  <root>/config.json, <root>/sistema/{node,cloudflared,app/...}.
 * Messages are for non-technical users (pt-BR).
 */

export interface LocalConfig {
  siteUrl: string;
  supabaseUrl: string;
  supabaseKey: string;
  dataDir?: string;
}

const TUNNEL_URL = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/;

export function parseLocalConfig(raw: unknown): LocalConfig | string {
  if (!raw || typeof raw !== 'object') return 'config.json inválido.';
  const c = raw as Record<string, unknown>;
  const url = (v: unknown) => typeof v === 'string' && /^https?:\/\/[^\s/]+$/.test(v.replace(/\/+$/, ''));
  if (!url(c.siteUrl)) return 'config.json: "siteUrl" precisa ser o endereço do site (ex.: https://paratus.vercel.app).';
  if (!url(c.supabaseUrl)) return 'config.json: "supabaseUrl" precisa ser o endereço do Supabase.';
  if (typeof c.supabaseKey !== 'string' || c.supabaseKey.length < 20) return 'config.json: "supabaseKey" (chave pública) está faltando.';
  if (/service_role|sb_secret_/.test(c.supabaseKey)) return 'config.json: use a chave PÚBLICA (publishable/anon), nunca a secreta.';
  if (c.atualizacoes !== undefined && (typeof c.atualizacoes !== 'string' || !/^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/.test(c.atualizacoes))) return 'config.json: "atualizacoes" deve ser "dono/repositório".';
  return {
    siteUrl: (c.siteUrl as string).replace(/\/+$/, ''),
    supabaseUrl: (c.supabaseUrl as string).replace(/\/+$/, ''),
    supabaseKey: c.supabaseKey,
    ...(typeof c.dataDir === 'string' && c.dataDir ? { dataDir: c.dataDir } : {}),
  };
}

/** Per-user data folder, outside the package: updating the program never loses scenes. */
export function defaultDataDir(platform = process.platform, env = process.env): string {
  if (platform === 'win32') return join(env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'ParatusMapa3D');
  if (platform === 'darwin') return join(homedir(), 'Library', 'Application Support', 'ParatusMapa3D');
  return join(env.XDG_DATA_HOME ?? join(homedir(), '.local', 'share'), 'paratus-mapa3d');
}

export const siteLink = (siteUrl: string, tunnelUrl: string) => `${siteUrl}/mapa3d?servidor=${encodeURIComponent(tunnelUrl)}`;

function openBrowser(url: string): void {
  const child =
    process.platform === 'win32'
      ? spawn('rundll32', ['url.dll,FileProtocolHandler', url], { detached: true, stdio: 'ignore' })
      : spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], { detached: true, stdio: 'ignore' });
  child.on('error', () => undefined);
  child.unref();
}

const say = (s = '') => console.log(s);

async function waitHealthy(url: string, ms: number): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      const r = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(4000) });
      if (r.ok) return true;
    } catch {
      /* tunnel not routable yet */
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  return false;
}

function startTunnel(bin: string, port: number): { child: ChildProcess; url: Promise<string> } {
  const child = spawn(bin, ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${port}`], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  const url = new Promise<string>((resolveUrl, reject) => {
    const timer = setTimeout(() => reject(new Error('O túnel demorou demais para abrir. Confira a internet.')), 60_000);
    const scan = (b: Buffer) => {
      const m = TUNNEL_URL.exec(b.toString());
      if (m) {
        clearTimeout(timer);
        resolveUrl(m[0]);
      }
    };
    child.stdout?.on('data', scan);
    child.stderr?.on('data', scan);
    child.on('error', (e) => reject(e));
    child.on('exit', () => reject(new Error('O túnel fechou.')));
  });
  return { child, url };
}

/** Runs the program. `root` = package folder (config.json), `appDir` = folder of this app (servidor.mjs, cliente/). */
export async function runLauncher(opts: { root: string; appDir: string; version: string }): Promise<void> {
  const { root, appDir: here } = opts;
  const sistema = join(root, 'sistema');
  say(`=== Mapa 3D (Paratus) — versão ${opts.version} ===`);
  const cfgPath = join(root, 'config.json');
  if (!existsSync(cfgPath)) throw new Error(`Não achei ${cfgPath}.`);
  const cfg = parseLocalConfig(JSON.parse(readFileSync(cfgPath, 'utf8')));
  if (typeof cfg === 'string') throw new Error(cfg);
  const dataDir = cfg.dataDir ?? defaultDataDir();

  let server: Awaited<ReturnType<typeof startServer>> | undefined;
  let port = 8787;
  for (; port < 8800 && !server; port++) {
    try {
      server = await startServer({
        port,
        host: '127.0.0.1',
        dbPath: join(dataDir, 'cenas.sqlite'),
        assetsDir: join(dataDir, 'modelos'),
        devAuth: false,
        clientDir: join(here, 'cliente'),
        paratus: { url: cfg.supabaseUrl, anonKey: cfg.supabaseKey },
        frameAncestors: [new URL(cfg.siteUrl).origin],
        logger: false,
      });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw e;
    }
  }
  if (!server) throw new Error('Nenhuma porta livre entre 8787 e 8799.');
  port -= 1;
  say(`Servidor ligado neste computador. Cenas guardadas em: ${dataDir}`);

  const bin = join(sistema, process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared');
  if (!existsSync(bin)) throw new Error(`Não achei o programa do túnel (${bin}).`);
  let tunnel: ChildProcess | undefined;
  let stopping = false;
  const stop = async () => {
    stopping = true;
    tunnel?.kill('SIGKILL'); // cloudflared's graceful shutdown waits ~30 s; nothing to drain here
    await server!.close();
    process.exit(0);
  };
  process.on('SIGINT', () => void stop());
  process.on('SIGTERM', () => void stop());
  process.on('SIGHUP', () => void stop());

  for (let attempt = 1; !stopping && attempt <= 5; attempt++) {
    say('Abrindo o acesso pela internet (pode levar até 1 minuto)…');
    const t = startTunnel(bin, port);
    tunnel = t.child;
    try {
      const url = await t.url;
      if (!(await waitHealthy(url, 60_000))) throw new Error('O endereço não respondeu.');
      say();
      say('PRONTO! O mapa 3D está no ar.');
      say(`Endereço desta sessão: ${url}`);
      say('Abrindo o site no navegador para salvar o endereço na mesa (entre como mestre se pedir).');
      say('Deixe ESTA JANELA ABERTA durante a sessão. Para desligar, feche a janela.');
      if (process.env.MAPA3D_NO_BROWSER !== '1') openBrowser(siteLink(cfg.siteUrl, url));
      await new Promise((r) => t.child.once('exit', r));
      if (!stopping) say('O acesso pela internet caiu. Tentando de novo…');
    } catch (e) {
      tunnel.kill();
      say(`Problema: ${(e as Error).message}`);
    }
    if (!stopping) await new Promise((r) => setTimeout(r, 3000));
  }
  if (!stopping) {
    say('Não consegui abrir o acesso pela internet. Confira a conexão e abra o programa de novo.');
    await stop();
  }
}

/** Old packages (before the starter) run `sistema/app/servidor.mjs` directly. */
async function main(): Promise<void> {
  const here = dirname(fileURLToPath(import.meta.url)); // <root>/sistema/app
  await runLauncher({ root: resolve(here, '..', '..'), appDir: here, version: 'antiga' });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e: unknown) => {
    console.error(`\nERRO: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  });
}
