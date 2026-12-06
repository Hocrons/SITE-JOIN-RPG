// Writes docs/schemas/*.schema.json from the zod schemas (VTT-034). Run: pnpm --filter @vtt/protocol schema
import { mkdirSync, writeFileSync } from 'node:fs';
import { authoringJsonSchemas } from './src/json-schema.js';

const out = new URL('../../docs/schemas/', import.meta.url);
mkdirSync(out, { recursive: true });
for (const [name, schema] of Object.entries(authoringJsonSchemas())) {
  writeFileSync(new URL(`${name}.schema.json`, out), `${JSON.stringify(schema, null, 2)}\n`);
  console.log(`docs/schemas/${name}.schema.json`);
}
