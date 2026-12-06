import { z } from 'zod';
import { prefabBodySchema, sceneManifestSchema } from './scene-manifest.js';
import { assetManifestSchema } from './asset-manifest.js';

/**
 * JSON Schema (draft 2020-12) of the authoring file formats, generated from the zod schemas that the server and the
 * importer actually enforce (VTT-034). External tools (asset pipeline, AI prompt guides) can validate against them.
 * Size limits and cross-entity rules (unique ids, references) are checked in code, not in the schema.
 */
export function authoringJsonSchemas(): Record<string, unknown> {
  return {
    'scene.v1': { $id: 'https://ordem-vtt.local/schemas/scene.v1.json', title: 'Ordem VTT scene manifest v1', ...z.toJSONSchema(sceneManifestSchema) },
    'prefab.v1': { $id: 'https://ordem-vtt.local/schemas/prefab.v1.json', title: 'Ordem VTT prefab body v1', ...z.toJSONSchema(prefabBodySchema) },
    'asset.v1': { $id: 'https://ordem-vtt.local/schemas/asset.v1.json', title: 'Ordem VTT asset manifest v1', ...z.toJSONSchema(assetManifestSchema, { unrepresentable: 'any' }) },
  };
}
