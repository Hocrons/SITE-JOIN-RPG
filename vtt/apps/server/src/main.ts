import { startServer } from './start.js';

const env = process.env;
const supabaseUrl = env.SUPABASE_URL;
const supabaseKey = env.SUPABASE_PUBLISHABLE_KEY ?? env.SUPABASE_ANON_KEY;
const devAuth = env.VTT_DEV_AUTH === '1';
const paratus = supabaseUrl && supabaseKey ? { url: supabaseUrl, anonKey: supabaseKey } : undefined;

const server = await startServer({
  port: Number(env.PORT ?? 8787),
  host: env.HOST ?? '127.0.0.1',
  dbPath: env.VTT_DB ?? 'data/vtt.sqlite',
  assetsDir: env.VTT_ASSETS ?? 'data/assets',
  devAuth,
  clientDir: env.VTT_CLIENT_DIR,
  paratus,
  frameAncestors: (env.PARATUS_SITE_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
  journal: env.VTT_SQLITE_JOURNAL === 'DELETE' ? 'DELETE' : 'WAL',
});
console.log(`Ordem VTT server em ${server.url} (devAuth: ${devAuth})`);
if (!devAuth && !paratus) console.warn('Sem VTT_DEV_AUTH e sem SUPABASE_URL/SUPABASE_PUBLISHABLE_KEY: ninguém consegue entrar.');

const shutdown = async () => {
  await server.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
