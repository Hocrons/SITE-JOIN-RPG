import { isLightOn, MAX_SHADOW_LIGHTS, type LightingPreset, type ProjectedWorld } from '@vtt/world-core';

/** Scene light presets (VTT-037). */
export const ENVIRONMENTS: Record<LightingPreset, { background: string; ambient: number; hemisphere: number; sky: string; sun: number; sunColor: string }> = {
  outdoor: { background: '#0b0b0e', ambient: 0.25, hemisphere: 0.45, sky: '#8090a8', sun: 1.1, sunColor: '#ffffff' },
  indoor: { background: '#08080a', ambient: 0.12, hemisphere: 0.18, sky: '#6a6a70', sun: 0, sunColor: '#ffffff' },
  night: { background: '#05060a', ambient: 0.05, hemisphere: 0.12, sky: '#2a3550', sun: 0.18, sunColor: '#8fa6d8' },
};

/** Shadow budget: lights that request shadows, on the active floor first, at most MAX_SHADOW_LIGHTS. */
export function pickShadowLights(world: ProjectedWorld, floorIndex: number): Set<string> {
  const floorOf = new Map(world.floors.map((f) => [f.id, f.index]));
  const wanted = Object.values(world.entities)
    .filter((e) => e.components.light?.castShadow && isLightOn(e) && (floorOf.get(e.floorId) ?? Infinity) <= floorIndex)
    .sort((a, b) => Math.abs((floorOf.get(a.floorId) ?? 0) - floorIndex) - Math.abs((floorOf.get(b.floorId) ?? 0) - floorIndex) || a.id.localeCompare(b.id));
  return new Set(wanted.slice(0, MAX_SHADOW_LIGHTS).map((e) => e.id));
}

