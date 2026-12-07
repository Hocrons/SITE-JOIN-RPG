import { describe, expect, it } from 'vitest';
import { createSampleHouse, projectWorld, SAMPLE_USERS } from '@vtt/world-core';
import { Object3D, PerspectiveCamera, Vector3 } from 'three';
import { applyRoomMask, registerRoomLight, roomBoxAt, roomMaskPatched, updateRoomMaskUniforms } from './room-mask';

describe('room light mask (VTT-037b)', () => {
  it('patches both point and spot light loops of this three version', () => {
    expect(roomMaskPatched).toBe(true);
    const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <lights_fragment_begin>' };
    applyRoomMask(shader as never);
    expect(shader.fragmentShader).toContain('vttRoomMask( pointLight.position )');
    expect(shader.vertexShader).toContain('vVttWorldPos =');
    expect(Object.keys(shader.uniforms)).toContain('vttRoomBox');
    expect(shader.fragmentShader).not.toContain('viewMatrix * vec4(vttRoom'); // no per-fragment matrix product
  });

  it('uploads registered light positions in the view space of the camera being rendered', () => {
    const parent = new Object3D();
    const light = new Object3D();
    light.position.set(2, 3, -1);
    parent.add(light);
    const off = registerRoomLight(light, { cx: 0, cz: 0, hx: 1, hz: 1, ry: 0, y0: 0, y1: 3 });
    const cam = new PerspectiveCamera();
    cam.position.set(0, 10, 10);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: '#include <common>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <lights_fragment_begin>' };
    applyRoomMask(shader as never);
    updateRoomMaskUniforms(cam);
    const expected = new Vector3(2, 3, -1).applyMatrix4(cam.matrixWorldInverse);
    expect((shader.uniforms.vttRoomLightView!.value as Vector3[])[0]!.distanceTo(expected)).toBeLessThan(1e-9);
    expect(shader.uniforms.vttRoomCount!.value).toBe(1);
    off();
  });

  it('gives a lamp the box of its room (living room), padded, between its floor and the next', () => {
    const w = projectWorld(createSampleHouse(), { userId: SAMPLE_USERS.gm, role: 'gm' });
    const box = roomBoxAt(w, 'floor-0', -1, -3.4)!;
    expect(box).toMatchObject({ cx: -2.5, cz: 0, hx: 2.55, hz: 4.05, y0: -0.25 });
    expect(box.y1).toBeCloseTo(2.98);
    expect(roomBoxAt(w, 'floor-0', 20, 20)).toBeNull();
  });
});
