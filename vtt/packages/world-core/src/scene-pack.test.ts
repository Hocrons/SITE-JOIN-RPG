import { describe, expect, it } from 'vitest';
import { createSampleHouse, SAMPLE_USERS } from './fixtures/sample-house.js';
import { placeAssetsInScene, remapAssetVersions } from './scene-pack.js';
import type { PrefabV1 } from './prefabs.js';
import { validateWorld } from './validate.js';

const prefab = (kind: 'prop' | 'character', hidden = false): PrefabV1 => ({
  format: 'prefab.v1',
  id: 'asset-x',
  version: 1,
  name: 'Modelo',
  entities: [
    {
      id: 'root',
      kind,
      name: 'Modelo',
      floorId: 'f',
      parentId: null,
      transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      visual: { kind: 'asset', assetId: 'asset-x', version: 2, size: [1, 1, 1] },
      components: kind === 'character' ? { movable: {}, creature: { size: 'medio' } } : {},
      gm: { hidden },
    },
  ],
} as unknown as PrefabV1);

describe('scene pack (folder import)', () => {
  it('points the scene at the versions the server gave to the uploaded models', () => {
    const s = createSampleHouse();
    s.entities['bed'] = { ...s.entities['bed']!, visual: { kind: 'asset', assetId: 'cama', version: 1, size: [1.5, 0.5, 2.1] }, prefabRef: { id: 'asset-cama', version: 1 } };
    s.entities['desk'] = { ...s.entities['bed']!, id: 'desk', visual: { kind: 'asset', assetId: 'mesa', version: 1, size: [1, 1, 1] } };
    const r = remapAssetVersions(s, { cama: 3 });
    expect(r.changed).toBe(1);
    expect(r.unknown).toEqual(['mesa']);
    expect(r.state.entities['bed']).toMatchObject({ visual: { version: 3 }, prefabRef: { version: 3 } });
    expect(remapAssetVersions(r.state, { cama: 3, mesa: 1 }).changed).toBe(0);
  });

  it('swaps placeholders for models, keeping the plan decisions and secrecy', () => {
    const s = createSampleHouse();
    const { state, skipped } = placeAssetsInScene(
      s,
      [
        { entityId: 'pc-a', assetId: 'agente' },
        { entityId: 'creature-1', assetId: 'monstro' },
        { entityId: 'nao-existe', assetId: 'agente' },
      ],
      { agente: prefab('character'), monstro: prefab('character', false) },
    );
    expect(skipped).toEqual(['nao-existe → agente']);
    const ana = state.entities['pc-a']!;
    expect(ana).toMatchObject({ name: 'Agente Ana', kind: 'character', controlledBy: [SAMPLE_USERS.playerA], visual: { kind: 'asset', assetId: 'asset-x' } });
    expect(ana.transform.position).toEqual(s.entities['pc-a']!.transform.position);
    expect(state.entities['creature-1']!.gm.hidden).toBe(true); // hidden placeholder stays hidden even if the model is not
    expect(validateWorld(state)).toEqual([]);
  });
});
