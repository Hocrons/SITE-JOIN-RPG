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
