import type { Entity, WorldState } from './model.js';
import { instantiatePrefab, type PrefabV1 } from './prefabs.js';

/**
 * Scene folder ("pasta do cenário", skill cenario-de-imagem): one folder with the scene and every 3D model, imported
 * in one go by the GM in the editor:
 *
 *   pasta/<nome>.scene.json            scene.v1 manifest (models referenced by asset id)
 *   pasta/assets/<id>/asset.json + model.glb (+ thumb.png optional)
 *
 * The editor uploads every model first; the server answers the version of each one (an identical file reuses its
 * version), and `remapAssetVersions` points the scene at those versions.
 */
export function remapAssetVersions(state: WorldState, versions: Record<string, number>): { state: WorldState; changed: number; unknown: string[] } {
  const entities = { ...state.entities };
  const unknown = new Set<string>();
  let changed = 0;
  for (const e of Object.values(entities)) {
    const v = e.visual;
    if (v?.kind !== 'asset') continue;
    const version = versions[v.assetId];
    if (version === undefined) {
      unknown.add(v.assetId);
      continue;
    }
    if (version === v.version && (!e.prefabRef || e.prefabRef.version === version)) continue;
    entities[e.id] = { ...e, visual: { ...v, version }, ...(e.prefabRef?.id === `asset-${v.assetId}` ? { prefabRef: { ...e.prefabRef, version } } : {}) };
    changed++;
  }
  return { state: { ...state, entities }, changed, unknown: [...unknown].sort() };
}

/**
 * Replaces each placeholder with an instance of its asset prefab, keeping what the plan decided: id, position,
 * facing, name, region, GM data (hidden, notes), and for tokens the size/senses/sheet link and control.
 * Returns the new state and the placements that could not be done (missing prefab or placeholder).
 */
export function placeAssetsInScene(
  state: WorldState,
  placements: Array<{ entityId: string; assetId: string }>,
  prefabs: Record<string, PrefabV1>,
): { state: WorldState; skipped: string[] } {
  const entities = { ...state.entities };
  const skipped: string[] = [];
  for (const { entityId, assetId } of placements) {
    const ph = entities[entityId];
    const prefab = prefabs[assetId];
    if (!ph || ph.parentId !== null || !prefab) {
      skipped.push(`${entityId} → ${assetId}`);
      continue;
    }
    const inst = instantiatePrefab(prefab, { rootId: entityId, floorId: ph.floorId, position: [...ph.transform.position], ...(ph.regionId ? { regionId: ph.regionId } : {}) });
    const root: Entity = inst[0]!;
    root.name = ph.name;
    root.transform = { ...root.transform, rotation: [...ph.transform.rotation] };
    root.gm = { ...ph.gm };
    if (root.kind === 'character' || ph.kind === 'character') {
      root.kind = 'character';
      root.components = { ...root.components, movable: {}, ...(ph.components.creature ? { creature: { ...ph.components.creature } } : {}) };
      if (ph.components.container && !root.components.container) root.components.container = { ...ph.components.container, slots: [...ph.components.container.slots] };
      if (ph.controlledBy) root.controlledBy = [...ph.controlledBy];
      if (ph.externalCharacterRef) root.externalCharacterRef = { ...ph.externalCharacterRef };
    }
    // the root keeps the placeholder id, so anything already inside it stays inside
    for (const e of inst) entities[e.id] = e;
  }
  return { state: { ...state, entities }, skipped };
}
