import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { SqliteWorldRepository } from './repository.js';
import { createVttServer, seedSampleScene } from './server.js';

const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? '127.0.0.1';
const dbPath = resolve(process.env.VTT_DB ?? 'data/vtt.sqlite');
const devAuth = process.env.VTT_DEV_AUTH === '1';
const assetsDir = resolve(process.env.VTT_ASSETS ?? 'data/assets');

mkdirSync(dirname(dbPath), { recursive: true });
mkdirSync(assetsDir, { recursive: true });
const repo = new SqliteWorldRepository(dbPath);
seedSampleScene(repo);

const server = createVttServer({ repo, devAuth, logger: true, assetsDir });
const url = await server.listen(port, host);
server.app.log.info(`Ordem VTT server em ${url} (db: ${dbPath}, devAuth: ${devAuth})`);
if (!devAuth) server.app.log.warn('VTT_DEV_AUTH desativado: não há login disponível nesta versão (VTT-050).');

const shutdown = async () => {
  await server.close();
  repo.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
