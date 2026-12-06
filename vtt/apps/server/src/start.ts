import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { ParatusConfig } from './paratus-auth.js';
import { SqliteWorldRepository } from './repository.js';
import { createVttServer, seedSampleScene } from './server.js';

export interface StartConfig {
  port: number;
  host: string;
  dbPath: string;
  assetsDir: string;
  devAuth: boolean;
  clientDir?: string;
  paratus?: ParatusConfig;
  frameAncestors: string[];
  journal?: 'WAL' | 'DELETE';
  logger?: boolean;
}

/** Opens the database and starts the HTTP/WebSocket server. Shared by `main.ts` (env) and the local launcher. */
export async function startServer(cfg: StartConfig): Promise<{ url: string; close(): Promise<void> }> {
  const dbPath = resolve(cfg.dbPath);
  mkdirSync(dirname(dbPath), { recursive: true });
  mkdirSync(cfg.assetsDir, { recursive: true });
  const repo = new SqliteWorldRepository(dbPath, cfg.journal ?? 'WAL');
  if (cfg.devAuth) seedSampleScene(repo);
  const server = createVttServer({
    repo,
    devAuth: cfg.devAuth,
    logger: cfg.logger ?? true,
    assetsDir: resolve(cfg.assetsDir),
    paratus: cfg.paratus,
    clientDir: cfg.clientDir ? resolve(cfg.clientDir) : undefined,
    frameAncestors: cfg.frameAncestors,
  });
  const url = await server.listen(cfg.port, cfg.host);
  return {
    url,
    async close() {
      await server.close();
      repo.close();
    },
  };
}
