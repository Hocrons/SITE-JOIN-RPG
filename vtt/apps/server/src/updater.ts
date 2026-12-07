import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { gunzipSync } from 'node:zlib';

/**
 * Self-update of the "Mapa 3D no PC do mestre" program (docs/LOCAL_HOST.md). The package keeps a fixed starter
 * (`sistema/iniciar.mjs`, src/start-local.ts) plus the bundled app (`sistema/app/`). On start the starter asks the
 * project's GitHub Releases for a newer `mapa3d-vN`, downloads only the app file (`mapa3d-app.json.gz`, a few MB),
 * checks it against `mapa3d-app.json.gz.sha256` from the same release, and installs it under
 * `sistema/atualizacoes/<tag>/`. Node and cloudflared are not updated (a new full package is needed for those).
 * Any failure (offline, GitHub down, bad file) keeps the version already installed.
 */

export const APP_ASSET = 'mapa3d-app.json.gz';
export const SUM_ASSET = `${APP_ASSET}.sha256`;
const TAG = /^mapa3d-v(\d{1,6})$/;

export interface AppBundle {
  format: 'mapa3d-app.v1';
  version: string;
  /** Minimum Node major the app needs (the package's portable Node is not updated). */
  nodeMin: number;
  files: Record<string, string>; // relative path → base64
}

export const tagNumber = (tag: string | undefined): number | null => {
  const m = TAG.exec(tag ?? '');
  return m ? Number(m[1]) : null;
};

export interface ReleaseInfo {
  tag_name: string;
  draft?: boolean;
  assets: Array<{ name: string; browser_download_url: string }>;
}

/** Newest release above `current` that carries the app file and its checksum. */
export function pickUpdate(releases: ReleaseInfo[], current: number): { tag: string; appUrl: string; sumUrl: string } | null {
  let best: { n: number; tag: string; appUrl: string; sumUrl: string } | null = null;
  for (const r of releases) {
    const n = tagNumber(r.tag_name);
    if (n === null || r.draft || n <= current || (best && n <= best.n)) continue;
    const app = r.assets.find((a) => a.name === APP_ASSET);
    const sum = r.assets.find((a) => a.name === SUM_ASSET);
    if (!app || !sum) continue;
    best = { n, tag: r.tag_name, appUrl: app.browser_download_url, sumUrl: sum.browser_download_url };
  }
  return best && { tag: best.tag, appUrl: best.appUrl, sumUrl: best.sumUrl };
}

const SAFE_PATH = /^(?!.*(?:^|\/)\.\.?(?:\/|$))[A-Za-z0-9._\-/]+$/;

/** Checks the checksum and the contents; returns the bundle or an error text (pt-BR). */
export function unpackApp(gz: Buffer, expectedSha256: string, tag: string, nodeMajor: number): AppBundle | string {
  const sum = createHash('sha256').update(gz).digest('hex');
  if (!/^[0-9a-f]{64}$/.test(expectedSha256) || sum !== expectedSha256) return 'o arquivo baixado não confere (checksum).';
  let b: AppBundle;
  try {
    b = JSON.parse(gunzipSync(gz, { maxOutputLength: 200 * 1024 * 1024 }).toString('utf8')) as AppBundle;
  } catch {
    return 'arquivo da atualização ilegível.';
  }
  if (b?.format !== 'mapa3d-app.v1' || b.version !== tag || typeof b.files !== 'object' || !b.files) return 'arquivo da atualização com formato inesperado.';
  if (!Number.isInteger(b.nodeMin) || nodeMajor < b.nodeMin) return `esta versão precisa de um Node mais novo (${b.nodeMin}); baixe o pacote completo.`;
  const paths = Object.keys(b.files);
  if (!paths.includes('servidor.mjs')) return 'atualização sem o servidor.';
  for (const p of paths) {
    if (!SAFE_PATH.test(p) || p.startsWith('/') || p.length > 300) return `caminho inválido na atualização: ${p.slice(0, 80)}`;
    if (typeof b.files[p] !== 'string') return 'arquivo da atualização com formato inesperado.';
  }
  return b;
}

/** Writes the bundle to `sistema/atualizacoes/<tag>/` (atomically) and makes it the current one. */
export function installApp(sistema: string, bundle: AppBundle): string {
  const base = join(sistema, 'atualizacoes');
  const dir = join(base, bundle.version);
  const tmp = `${dir}.baixando`;
  rmSync(tmp, { recursive: true, force: true });
  for (const [p, data] of Object.entries(bundle.files)) {
    const file = join(tmp, ...p.split('/'));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, Buffer.from(data, 'base64'));
  }
  rmSync(dir, { recursive: true, force: true });
  renameSync(tmp, dir);
  writeFileSync(join(base, 'atual.txt'), bundle.version);
  // keep the current and the previous update only
  const keep = installedUpdates(sistema).slice(-2);
  for (const name of readdirSync(base)) {
    if (name === 'atual.txt' || keep.includes(name)) continue;
    rmSync(join(base, name), { recursive: true, force: true });
  }
  return dir;
}

export function installedUpdates(sistema: string): string[] {
  const base = join(sistema, 'atualizacoes');
  if (!existsSync(base)) return [];
  return readdirSync(base)
    .filter((n) => tagNumber(n) !== null && existsSync(join(base, n, 'servidor.mjs')))
    .sort((a, b) => tagNumber(a)! - tagNumber(b)!);
}

/** Version and folder to run: the installed update when it is newer than the bundled app, else the bundled app. */
export function currentApp(sistema: string): { version: string; dir: string } {
  const bundledVersion = readText(join(sistema, 'app', 'versao.txt')) ?? 'dev';
  const chosen = readText(join(sistema, 'atualizacoes', 'atual.txt'));
  const n = tagNumber(chosen ?? undefined);
  if (chosen && n !== null && n > (tagNumber(bundledVersion) ?? -1) && existsSync(join(sistema, 'atualizacoes', chosen, 'servidor.mjs'))) {
    return { version: chosen, dir: join(sistema, 'atualizacoes', chosen) };
  }
  return { version: bundledVersion, dir: join(sistema, 'app') };
}

/** After a broken update: go back to the previous installed update, or to the bundled app. */
export function rollback(sistema: string, bad: string): void {
  const base = join(sistema, 'atualizacoes');
  rmSync(join(base, bad), { recursive: true, force: true });
  const prev = installedUpdates(sistema).at(-1);
  if (prev) writeFileSync(join(base, 'atual.txt'), prev);
  else rmSync(join(base, 'atual.txt'), { force: true });
}

function readText(path: string): string | undefined {
  try {
    return readFileSync(path, 'utf8').trim() || undefined;
  } catch {
    return undefined;
  }
}

export type Fetcher = (url: string, init?: { headers?: Record<string, string>; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown>; text(): Promise<string>; arrayBuffer(): Promise<ArrayBuffer> }>;

/**
 * Looks for and installs an update. Never throws: returns what happened, for the window (pt-BR).
 * `repo` is "owner/name" from config.json; the program only ever downloads from that repository's releases.
 */
export async function checkForUpdate(opts: { sistema: string; repo: string; fetch?: Fetcher; nodeMajor?: number; timeoutMs?: number }): Promise<string> {
  const f: Fetcher = opts.fetch ?? ((url, init) => fetch(url, init));
  const current = currentApp(opts.sistema);
  const n = tagNumber(current.version);
  if (n === null) return `Versão ${current.version}: atualização automática desligada (pacote de teste).`;
  if (!/^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/.test(opts.repo)) return 'Atualização automática: repositório inválido no config.json.';
  const signal = AbortSignal.timeout(opts.timeoutMs ?? 60_000);
  try {
    const res = await f(`https://api.github.com/repos/${opts.repo}/releases?per_page=30`, {
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'mapa3d-paratus' },
      signal,
    });
    if (!res.ok) return `Não consegui procurar atualização agora (GitHub ${res.status}). Usando a versão ${current.version}.`;
    const pick = pickUpdate((await res.json()) as ReleaseInfo[], n);
    if (!pick) return `Mapa 3D atualizado (versão ${current.version}).`;
    const sumRes = await f(pick.sumUrl, { signal });
    const appRes = await f(pick.appUrl, { signal });
    if (!sumRes.ok || !appRes.ok) return `Não consegui baixar a versão ${pick.tag}. Usando a versão ${current.version}.`;
    const expected = (await sumRes.text()).trim().split(/\s+/)[0] ?? '';
    const bundle = unpackApp(Buffer.from(await appRes.arrayBuffer()), expected, pick.tag, opts.nodeMajor ?? Number(process.versions.node.split('.')[0]));
    if (typeof bundle === 'string') return `Atualização ${pick.tag} recusada: ${bundle} Usando a versão ${current.version}.`;
    installApp(opts.sistema, bundle);
    return `Mapa 3D atualizado para a versão ${pick.tag}.`;
  } catch {
    return `Sem conexão para procurar atualização. Usando a versão ${current.version}.`;
  }
}

/** Builds the app bundle from a folder (servidor.mjs + cliente/…), for CI (scripts/package-local.ts). */
export function bundleFolder(dir: string, version: string, nodeMin: number): Buffer {
  const files: Record<string, string> = {};
  const walk = (rel: string) => {
    for (const name of readdirSync(join(dir, rel), { withFileTypes: true })) {
      const r = rel ? `${rel}/${name.name}` : name.name;
      if (name.isDirectory()) walk(r);
      else files[r] = readFileSync(join(dir, r)).toString('base64');
    }
  };
  walk('');
  const json = JSON.stringify({ format: 'mapa3d-app.v1', version, nodeMin, files } satisfies AppBundle);
  return Buffer.from(json, 'utf8');
}
