import { ShaderChunk, Vector3, Vector4, type Camera, type Object3D, type WebGLProgramParametersWithUniforms } from 'three';
import { floorSlabsAt, type ProjectedWorld, type WorldState } from '@vtt/world-core';

/**
 * Per-room light masking (VTT-037b). three.js point/spot lights without shadows shine through walls; instead of paying
 * for shadow maps, every standard material is patched so a light only reaches fragments inside the oriented box of the
 * room (floor slab) it stands in. Lights are matched by position (not by three's internal light order), in view space:
 * the positions are transformed once per render on the CPU (`updateRoomMaskUniforms(camera)` from
 * `scene.onBeforeRender`, after three updated the camera), not once per fragment and light.
 */
export const MAX_ROOM_LIGHTS = 32;

export interface RoomBox {
  /** Slab center (world XZ), half sizes, rotation Y, and world Y range of the room. */
  cx: number;
  cz: number;
  hx: number;
  hz: number;
  ry: number;
  y0: number;
  y1: number;
}

const uniforms = {
  vttRoomCount: { value: 0 },
  /** Light positions in view space of the camera being rendered (three's light uniforms use the same space). */
  vttRoomLightView: { value: Array.from({ length: MAX_ROOM_LIGHTS }, () => new Vector3()) },
  vttRoomBox: { value: Array.from({ length: MAX_ROOM_LIGHTS }, () => new Vector4()) },
  vttRoomExtra: { value: Array.from({ length: MAX_ROOM_LIGHTS }, () => new Vector3()) },
};

const registry = new Map<Object3D, RoomBox>();
const tmp = new Vector3();

export function registerRoomLight(light: Object3D, room: RoomBox | null): () => void {
  if (room) registry.set(light, room);
  return () => void registry.delete(light);
}

/** Copies registered lights into the shared uniforms; call before each render with the camera being rendered. */
export function updateRoomMaskUniforms(camera: Camera): void {
  let i = 0;
  for (const [light, room] of registry) {
    if (i >= MAX_ROOM_LIGHTS) break;
    if (!light.parent) continue;
    light.updateWorldMatrix(true, false);
    uniforms.vttRoomLightView.value[i]!.copy(light.getWorldPosition(tmp)).applyMatrix4(camera.matrixWorldInverse);
    uniforms.vttRoomBox.value[i]!.set(room.cx, room.cz, room.hx, room.hz);
    uniforms.vttRoomExtra.value[i]!.set(room.y0, room.y1, room.ry);
    i++;
  }
  uniforms.vttRoomCount.value = i;
}

/** Room box of the floor slab under a floor-local point, in world coordinates; null outdoors. */
export function roomBoxAt(world: ProjectedWorld, floorId: string, x: number, z: number): RoomBox | null {
  const floor = world.floors.find((f) => f.id === floorId);
  const slab = floor ? floorSlabsAt(world as unknown as WorldState, floorId, [x, z])[0] : undefined;
  if (!floor || !slab?.visual) return null; // procedural slab or GLB-dressed slab: same size
  const PAD = 0.05; // includes the inner half of the surrounding walls, not their far faces
  return {
    cx: slab.transform.position[0],
    cz: slab.transform.position[2],
    hx: (slab.visual.size[0] * slab.transform.scale[0]) / 2 + PAD,
    hz: (slab.visual.size[2] * slab.transform.scale[2]) / 2 + PAD,
    ry: slab.transform.rotation[1],
    y0: floor.elevation - 0.25,
    // just under the floor above, so its ceiling face is lit but its top surface is not
    y1: floor.elevation + floor.height - 0.02,
  };
}

const FRAGMENT_HEADER = /* glsl */ `
#define VTT_MAX_ROOM_LIGHTS ${MAX_ROOM_LIGHTS}
uniform int vttRoomCount;
uniform vec3 vttRoomLightView[VTT_MAX_ROOM_LIGHTS];
uniform vec4 vttRoomBox[VTT_MAX_ROOM_LIGHTS];
uniform vec3 vttRoomExtra[VTT_MAX_ROOM_LIGHTS];
varying vec3 vVttWorldPos;
float vttRoomMask(vec3 lightViewPos) {
  for (int k = 0; k < VTT_MAX_ROOM_LIGHTS; k++) {
    if (k >= vttRoomCount) break;
    vec3 dl = vttRoomLightView[k] - lightViewPos;
    if (dot(dl, dl) < 0.0004) {
      vec4 b = vttRoomBox[k];
      vec3 e = vttRoomExtra[k];
      vec2 d = vVttWorldPos.xz - b.xy;
      float c = cos(e.z), s = sin(e.z);
      vec2 l = vec2(d.x * c - d.y * s, d.x * s + d.y * c);
      bool inside = abs(l.x) <= b.z && abs(l.y) <= b.w && vVttWorldPos.y >= e.x && vVttWorldPos.y <= e.y;
      return inside ? 1.0 : 0.0;
    }
  }
  return 1.0;
}
`;

/** `onBeforeCompile` for MeshStandardMaterial (and other lit built-ins). */
export function applyRoomMask(shader: WebGLProgramParametersWithUniforms): void {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vVttWorldPos;')
    .replace(
      '#include <project_vertex>',
      `#include <project_vertex>
  vec4 vttWp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    vttWp = instanceMatrix * vttWp;
  #endif
  vVttWorldPos = (modelMatrix * vttWp).xyz;`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${FRAGMENT_HEADER}`)
    .replace('#include <lights_fragment_begin>', ROOM_MASKED_LIGHTS);
}

// three's lights_fragment_begin with the mask applied after each point/spot light's info (kept in sync by a test).
// A light that does not reach the fragment (masked to another room, or beyond its range) skips its shadow lookup
// and the BRDF: lights are per room, so most fragments evaluate one or two of them, not all (desktop plan phase 2).
function maskLight(chunk: string, info: string, light: string): string {
  const call = `${info}( ${light}, geometryPosition, directLight );`;
  const at = chunk.indexOf(call);
  const brdf = chunk.indexOf('RE_Direct( directLight', at);
  if (at < 0 || brdf < 0) return chunk;
  const masked = `${call}\n\t\tdirectLight.color *= vttRoomMask( ${light}.position );\n\t\tdirectLight.visible = directLight.visible && any( greaterThan( directLight.color, vec3( 0.0 ) ) );`;
  return chunk.slice(0, at) + masked + chunk.slice(at + call.length, brdf) + 'if ( directLight.visible ) ' + chunk.slice(brdf);
}
const ROOM_MASKED_LIGHTS = maskLight(maskLight(ShaderChunk.lights_fragment_begin, 'getPointLightInfo', 'pointLight'), 'getSpotLightInfo', 'spotLight');

export const roomMaskPatched =
  ROOM_MASKED_LIGHTS.split('vttRoomMask').length === 3 && ROOM_MASKED_LIGHTS.split('if ( directLight.visible ) RE_Direct').length === 3;
