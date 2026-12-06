import { describe, expect, it } from 'vitest';
import { createSampleHouse, projectWorld, SAMPLE_USERS } from '@vtt/world-core';
import { applyRoomMask, roomBoxAt, roomMaskPatched } from './room-mask';

describe('room light mask (VTT-037b)', () => {
  it('patches both point and spot light loops of this three version', () => {
    expect(roomMaskPatched).toBe(true);
    const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <lights_fragment_begin>' };
    applyRoomMask(shader as never);
    expect(shader.fragmentShader).toContain('vttRoomMask( pointLight.position )');
    expect(shader.vertexShader).toContain('vVttWorldPos =');
    expect(Object.keys(shader.uniforms)).toContain('vttRoomBox');
  });

  it('gives a lamp the box of its room (living room), padded, between its floor and the next', () => {
    const w = projectWorld(createSampleHouse(), { userId: SAMPLE_USERS.gm, role: 'gm' });
    const box = roomBoxAt(w, 'floor-0', -1, -3.4)!;
    expect(box).toMatchObject({ cx: -2.5, cz: 0, hx: 2.55, hz: 4.05, y0: -0.25 });
    expect(box.y1).toBeCloseTo(2.98);
    expect(roomBoxAt(w, 'floor-0', 20, 20)).toBeNull();
  });
});
