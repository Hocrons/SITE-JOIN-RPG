import type { Entity, Floor, Region, WorldSettings, WorldState } from './model.js';

/** File/interchange format for a whole scene (docs/specs/EDITOR.md). Contains GM-only data. */
export interface SceneManifestV1 {
  format: 'scene.v1';
  sceneId: string;
  name?: string;
  settings: WorldSettings;
  floors: Floor[];
  regions: Region[];
  entities: Entity[];
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export function worldToManifest(state: WorldState, name?: string): SceneManifestV1 {
  return clone({
    format: 'scene.v1',
    sceneId: state.id,
    ...(name ? { name } : {}),
    settings: state.settings,
    floors: [...state.floors].sort((a, b) => a.index - b.index),
    regions: Object.values(state.regions).sort((a, b) => a.id.localeCompare(b.id)),
    entities: Object.values(state.entities).sort((a, b) => a.id.localeCompare(b.id)),
  });
}

/** Converts a shape-validated manifest into world state. Call `validateWorld` on the result. */
export function manifestToWorld(manifest: SceneManifestV1, revision: number): WorldState {
  const m = clone(manifest);
  return {
    id: m.sceneId,
    revision,
    settings: m.settings,
    floors: m.floors,
    regions: Object.fromEntries(m.regions.map((r) => [r.id, r])),
    entities: Object.fromEntries(m.entities.map((e) => [e.id, e])),
  };
}
