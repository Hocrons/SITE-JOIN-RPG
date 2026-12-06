import { describe, expect, it } from 'vitest';
import { parseClientMessage } from './index.js';

const ok = (m: unknown) => parseClientMessage(JSON.stringify(m)).ok;

describe('parseClientMessage', () => {
  it('accepts valid messages', () => {
    expect(ok({ v: 1, type: 'hello', token: 'a'.repeat(32), sceneId: 'scene-sample-house' })).toBe(true);
    expect(ok({ v: 1, type: 'command', requestId: 'r-1', command: { type: 'open', entityId: 'cabinet-1-door' } })).toBe(true);
    expect(ok({ v: 1, type: 'command', requestId: 'r-2', command: { type: 'move', entityId: 'pc-a', position: [1, 0, 2] } })).toBe(true);
    expect(ok({ v: 1, type: 'command', requestId: 'r-3', command: { type: 'setRegionRevealed', regionId: 'r', revealedTo: ['player-a'] } })).toBe(true);
  });

  it('rejects malformed, unknown, oversized-id and non-finite input', () => {
    expect(parseClientMessage('{not json').ok).toBe(false);
    expect(ok({ v: 2, type: 'ping' })).toBe(false);
    expect(ok({ v: 1, type: 'command', requestId: 'r', command: { type: 'deleteWorld' } })).toBe(false);
    expect(ok({ v: 1, type: 'command', requestId: 'r', command: { type: 'open', entityId: '../etc/passwd' } })).toBe(false);
    expect(ok({ v: 1, type: 'command', requestId: 'r', command: { type: 'open', entityId: 'x'.repeat(200) } })).toBe(false);
    expect(ok({ v: 1, type: 'command', requestId: 'r', command: { type: 'move', entityId: 'pc-a', position: [1, 0] } })).toBe(false);
    // JSON cannot carry NaN/Infinity; 1e400 parses to Infinity
    expect(parseClientMessage('{"v":1,"type":"command","requestId":"r","command":{"type":"move","entityId":"pc-a","position":[1e400,0,0]}}').ok).toBe(false);
    expect(ok({ v: 1, type: 'command', requestId: 'r', command: { type: 'open', entityId: 'a', extra: true } })).toBe(false);
  });
});

import { createSampleHouse, worldToManifest } from '@vtt/world-core';
import { parseSceneManifest } from './index.js';

describe('parseSceneManifest', () => {
  it('accepts the sample house and round-trips', () => {
    const s = createSampleHouse();
    const r = parseSceneManifest(JSON.parse(JSON.stringify(worldToManifest(s))), s.revision);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state).toEqual(s);
  });

  it('rejects bad shape, duplicates and integrity errors', () => {
    const m = worldToManifest(createSampleHouse());
    expect(parseSceneManifest({ ...m, format: 'scene.v2' }).ok).toBe(false);
    expect(parseSceneManifest({ ...m, extra: 1 }).ok).toBe(false);
    expect(parseSceneManifest({ ...m, entities: [...m.entities, m.entities[0]] }).ok).toBe(false);
    const orphan = { ...m, entities: m.entities.map((e) => (e.id === 'item-letter' ? { ...e, parentId: 'ghost' } : e)) };
    const r = parseSceneManifest(orphan);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues[0]?.path).toBe('item-letter');
    expect(parseSceneManifest('not an object').ok).toBe(false);
  });
});

import { extractPrefab, type PrefabV1 } from '@vtt/world-core';
import { parsePrefab } from './index.js';

describe('parsePrefab', () => {
  it('accepts an extracted prefab and rejects broken ones', () => {
    const p = extractPrefab(createSampleHouse(), 'cabinet-1', { id: 'pf', name: 'Armário', version: 1 }) as PrefabV1;
    const body = { name: p.name, entities: p.entities };
    const ok = parsePrefab(JSON.parse(JSON.stringify(body)), 'pf', 3);
    expect(ok.ok && ok.prefab.version).toBe(3);
    expect(parsePrefab({ ...body, entities: [...p.entities.slice(1), p.entities[0]] }, 'pf', 1).ok).toBe(false); // root not first
    expect(parsePrefab({ ...body, entities: p.entities.map((e, i) => (i === 1 ? { ...e, parentId: 'ghost' } : e)) }, 'pf', 1).ok).toBe(false);
    expect(parsePrefab({ ...body, entities: p.entities.map((e, i) => (i === 0 ? { ...e, regionId: 'r-x' } : e)) }, 'pf', 1).ok).toBe(false);
    expect(parsePrefab({ name: '', entities: p.entities }, 'pf', 1).ok).toBe(false);
  });
});
