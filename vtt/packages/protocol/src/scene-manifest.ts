import { z } from 'zod';
import { manifestToWorld, MAX_PREFAB_ENTITIES, validateWorld, type PrefabV1, type SceneManifestV1, type WorldState } from '@vtt/world-core';

/** `scene.v1` file/HTTP schema (docs/specs/EDITOR.md). Untrusted input: strict, bounded. */
const id = z.string().min(1).max(128).regex(/^[A-Za-z0-9_.:-]+$/);
const finite = z.number().finite();
const vec3 = z.tuple([finite, finite, finite]);
const text = (max: number) => z.string().max(max);
const unitAxis = vec3;

const visualSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('procedural'),
    shape: z.enum(['box', 'openBox', 'drawer', 'paper', 'key', 'miniature', 'creature', 'lamp', 'pendant']),
    size: vec3,
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    offset: vec3.optional(),
  }).strict(),
  z.object({
    kind: z.literal('asset'),
    assetId: id,
    version: z.number().int().min(1),
    size: z.tuple([z.number().gt(0).max(500), z.number().gt(0).max(500), z.number().gt(0).max(500)]),
    node: text(128).optional(),
    exclude: z.array(text(128)).max(64).optional(),
  }).strict(),
]);

const componentsSchema = z.object({
  openable: z.object({ motion: z.enum(['hinge', 'slide']), axis: unitAxis, openAmount: finite, isOpen: z.boolean() }).strict().optional(),
  lockable: z.object({ locked: z.boolean(), keyItemId: id.optional() }).strict().optional(),
  container: z.object({ slots: z.array(text(64)).max(64), coveredBy: z.array(id).max(16).optional(), private: z.boolean().optional() }).strict().optional(),
  inspectable: z.object({ title: text(200), description: text(4000) }).strict().optional(),
  collectible: z.object({}).strict().optional(),
  movable: z.object({}).strict().optional(),
  light: z
    .object({
      color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
      intensity: z.number().min(0).max(100),
      range: z.number().gt(0).max(50),
      height: z.number().min(0).max(20),
      castShadow: z.boolean().optional(),
      kind: z.enum(['point', 'spot']).optional(),
      angle: z.number().min(5).max(80).optional(),
      pitch: z.number().min(-90).max(90).optional(),
      effect: z.enum(['steady', 'flicker', 'blink']).optional(),
    })
    .strict()
    .optional(),
  switchable: z.object({ on: z.boolean() }).strict().optional(),
  terrain: z.object({ difficult: z.boolean() }).strict().optional(),
  creature: z
    .object({
      size: z.enum(['minusculo', 'pequeno', 'medio', 'grande', 'enorme', 'colossal']),
      sense: z.enum(['normal', 'penumbra', 'escuro']).optional(),
    })
    .strict()
    .optional(),
}).strict();

const entitySchema = z.object({
  id,
  kind: z.enum(['structure', 'prop', 'item', 'character']),
  name: text(200),
  floorId: id,
  parentId: id.nullable(),
  slot: text(64).optional(),
  transform: z.object({ position: vec3, rotation: vec3, scale: vec3 }).strict(),
  visual: visualSchema.optional(),
  structure: z
    .object({
      role: z.enum(['floor', 'wall', 'roof', 'stairs']),
      exteriorNormal: vec3.optional(),
      stairs: z.object({ run: z.number().min(0.5).max(100), rise: z.number().min(0.1).max(50) }).strict().optional(),
      ends: z.tuple([z.tuple([finite, finite]), z.tuple([finite, finite])]).optional(),
      opening: z.object({ cut: id, prev: z.array(id).max(32).optional() }).strict().optional(),
    })
    .strict()
    .optional(),
  components: componentsSchema,
  regionId: id.optional(),
  controlledBy: z.array(id).max(64).optional(),
  externalCharacterRef: z.object({ system: text(64), id: text(128) }).strict().optional(),
  prefabRef: z.object({ id, version: z.number().int().min(1) }).strict().optional(),
  gm: z.object({ hidden: z.boolean(), notes: text(4000).optional(), revealedTo: z.array(id).max(64).optional() }).strict(),
}).strict();

export const MAX_SCENE_ENTITIES = 5000;
export const MAX_SCENE_BYTES = 2 * 1024 * 1024;

export const sceneManifestSchema = z.object({
  format: z.literal('scene.v1'),
  sceneId: id,
  name: text(200).optional(),
  settings: z.object({ structureConfidential: z.boolean(), lighting: z.enum(['outdoor', 'indoor', 'night']).optional() }).strict(),
  floors: z.array(z.object({ id, name: text(200), index: z.number().int(), elevation: finite, height: finite }).strict()).min(1).max(64),
  regions: z.array(z.object({ id, floorId: id, name: text(200), revealedTo: z.union([z.literal('all'), z.array(id).max(64)]) }).strict()).max(1000),
  entities: z.array(entitySchema).max(MAX_SCENE_ENTITIES),
}).strict();

// Compile-time check: the schema must produce a valid domain manifest.
type _ManifestCompat = z.infer<typeof sceneManifestSchema> extends SceneManifestV1 ? true : never;
const _manifestCompat: _ManifestCompat = true;
void _manifestCompat;

export interface ManifestIssue {
  path: string;
  message: string;
}

export type ManifestParseResult = { ok: true; manifest: SceneManifestV1; state: WorldState } | { ok: false; issues: ManifestIssue[] };

function duplicates(ids: string[]): string[] {
  const seen = new Set<string>();
  return ids.filter((i) => (seen.has(i) ? true : (seen.add(i), false)));
}

/** Parses an untrusted `scene.v1` document into a validated world. Never throws. */
export function parseSceneManifest(input: unknown, revision = 0): ManifestParseResult {
  const parsed = sceneManifestSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.slice(0, 20).map((i) => ({ path: i.path.join('.'), message: `Campo inválido: ${i.message}` })),
    };
  }
  const m = parsed.data;
  const dup = [
    ...duplicates(m.floors.map((f) => f.id)),
    ...duplicates(m.regions.map((r) => r.id)),
    ...duplicates(m.entities.map((e) => e.id)),
  ];
  if (dup.length > 0) return { ok: false, issues: dup.slice(0, 20).map((d) => ({ path: d, message: `Id duplicado: ${d}` })) };
  const state = manifestToWorld(m, revision);
  const issues = validateWorld(state);
  const floorIds = new Set(m.floors.map((f) => f.id));
  for (const r of m.regions) if (!floorIds.has(r.floorId)) issues.push({ code: 'MISSING_FLOOR', message: `Região ${r.id}: andar ${r.floorId} inexistente` });
  if (issues.length > 0) {
    return { ok: false, issues: issues.slice(0, 20).map((i) => ({ path: i.entityId ?? '', message: i.message })) };
  }
  return { ok: true, manifest: m, state };
}

/** Body of `PUT /api/prefabs/:id` (VTT-033): the server assigns id and version. */
export const prefabBodySchema = z.object({
  name: text(200).min(1),
  entities: z.array(entitySchema).min(1).max(MAX_PREFAB_ENTITIES),
}).strict();

export type PrefabParseResult = { ok: true; prefab: PrefabV1 } | { ok: false; issues: ManifestIssue[] };

/** Validates an untrusted prefab body: shape, single root first, unique ids, internal integrity. Never throws. */
export function parsePrefab(input: unknown, id: string, version: number): PrefabParseResult {
  const parsed = prefabBodySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, issues: parsed.error.issues.slice(0, 20).map((i) => ({ path: i.path.join('.'), message: `Campo inválido: ${i.message}` })) };
  }
  const { name, entities } = parsed.data;
  const dup = duplicates(entities.map((e) => e.id));
  if (dup.length) return { ok: false, issues: dup.slice(0, 20).map((d) => ({ path: d, message: `Id duplicado: ${d}` })) };
  const roots = entities.filter((e) => e.parentId === null);
  if (roots.length !== 1 || entities[0]!.parentId !== null) return { ok: false, issues: [{ path: 'entities', message: 'O prefab precisa de exatamente uma raiz, em primeiro lugar.' }] };
  const floorId = entities[0]!.floorId;
  if (entities.some((e) => e.floorId !== floorId)) return { ok: false, issues: [{ path: 'entities', message: 'Todas as entidades devem estar no mesmo andar.' }] };
  const state: WorldState = {
    id: 'prefab-check',
    revision: 0,
    settings: { structureConfidential: false },
    floors: [{ id: floorId, name: '', index: 0, elevation: 0, height: 3 }],
    regions: {},
    entities: Object.fromEntries(entities.map((e) => [e.id, e])),
  };
  const issues = validateWorld(state);
  if (issues.length) return { ok: false, issues: issues.slice(0, 20).map((i) => ({ path: i.entityId ?? '', message: i.message })) };
  return { ok: true, prefab: { format: 'prefab.v1', id, name, version, entities } };
}
