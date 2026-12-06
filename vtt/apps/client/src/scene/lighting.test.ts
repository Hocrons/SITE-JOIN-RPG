import { describe, expect, it } from 'vitest';
import { createSampleHouse, projectWorld, SAMPLE_USERS } from '@vtt/world-core';
import { pickShadowLights } from './lighting';

describe('shadow budget (VTT-037)', () => {
  it('keeps at most MAX_SHADOW_LIGHTS, active floor first, only lights that are on and not above the view', () => {
    const s = createSampleHouse();
    for (const id of ['lamp-sala', 'lamp-escritorio', 'lamp-cozinha', 'lamp-corredor']) s.entities[id]!.components.light!.castShadow = true;
    const gm = projectWorld(s, { userId: SAMPLE_USERS.gm, role: 'gm' });
    expect([...pickShadowLights(gm, 0)].sort()).toEqual(['lamp-cozinha', 'lamp-escritorio']);
    expect(pickShadowLights(gm, 1).has('lamp-corredor')).toBe(true);
    expect(pickShadowLights(gm, 1).size).toBe(2);
    s.entities['lamp-corredor']!.components.switchable!.on = false;
    expect(pickShadowLights(projectWorld(s, { userId: SAMPLE_USERS.gm, role: 'gm' }), 1).has('lamp-corredor')).toBe(false);
  });
});
