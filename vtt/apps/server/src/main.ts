import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { SqliteWorldRepository } from './repository.js';
import { createVttServer, seedSampleScene } from './server.js';

const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? '127.0.0.1';
const dbPath = resolve(process.env.VTT_DB ?? 'data/vtt.sqlite');
const devAuth = process.env.VTT_DEV_AUTH === '1';
const assetsDir = resolve(process.env.VTT_ASSETS ?? 'data/assets');
const clientDir = process.env.VTT_CLIENT_DIR ? resolve(process.env.VTT_CLIENT_DIR) : undefined;
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_ANON_KEY;
const paratus = supabaseUrl && supabaseKey ? { url: supabaseUrl, anonKey: supabaseKey } : undefined;
const frameAncestors = (process.env.PARATUS_SITE_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);

mkdirSync(dirname(dbPath), { recursive: true });
mkdirSync(assetsDir, { recursive: true });
const repo = new SqliteWorldRepository(dbPath, process.env.VTT_SQLITE_JOURNAL === 'DELETE' ? 'DELETE' : 'WAL');
if (devAuth) seedSampleScene(repo);

const server = createVttServer({ repo, devAuth, logger: true, assetsDir, paratus, clientDir, frameAncestors });
const url = await server.listen(port, host);
server.app.log.info(`Ordem VTT server em ${url} (db: ${dbPath}, devAuth: ${devAuth})`);
if (!devAuth && !paratus) server.app.log.warn('Sem VTT_DEV_AUTH e sem SUPABASE_URL/SUPABASE_PUBLISHABLE_KEY: ninguém consegue entrar.');

const shutdown = async () => {
  await server.close();
  repo.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
