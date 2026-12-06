import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { authoringJsonSchemas } from '@vtt/protocol';

// Lives in the server package because it reads files (protocol stays browser-safe, no Node types).

describe('JSON Schema export (VTT-034)', () => {
  it('generates schemas and the committed copies are up to date', () => {
    const schemas = authoringJsonSchemas();
    for (const [name, schema] of Object.entries(schemas)) {
      expect((schema as { type?: string }).type).toBe('object');
      const committed = readFileSync(new URL(`../../../docs/schemas/${name}.schema.json`, import.meta.url), 'utf8');
      expect(JSON.parse(committed), `${name}: run pnpm --filter @vtt/protocol schema`).toEqual(JSON.parse(JSON.stringify(schema)));
    }
  });
});
