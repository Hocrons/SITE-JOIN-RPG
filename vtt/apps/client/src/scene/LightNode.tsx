import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Object3D, type PointLight, type SpotLight } from 'three';
import type { LightSource } from '@vtt/world-core';
import { registerRoomLight, type RoomBox } from './room-mask';
import { keepRendering } from './frame-control';

const RAD = Math.PI / 180;

/** Effect multiplier at time t (seconds). Deterministic per seed; client-only, not synchronized (VTT-037b). */
export function effectFactor(effect: LightSource['effect'], t: number, seed: number): number {
  if (!effect || effect === 'steady') return 1;
  if (effect === 'flicker') {
    // candle/old bulb: sum of incommensurate sines, 0.55–1.0
    const n = Math.sin(t * 7.3 + seed) * 0.5 + Math.sin(t * 13.1 + seed * 2.1) * 0.3 + Math.sin(t * 23.7 + seed * 3.7) * 0.2;
    return 0.775 + 0.225 * n;
  }
  // blink: mostly on, short dark gaps at irregular moments (~every 2–5 s)
  const cycle = 3.2 + (seed % 1.7);
  const phase = ((t + seed) % cycle) / cycle;
  const off = phase > 0.9 || (phase > 0.82 && phase < 0.84);
  return off ? 0.05 : 1;
}

const seedOf = (id: string) => [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7) / 97;

interface LightNodeProps {
  id: string;
  light: LightSource;
  on: boolean;
  castShadow: boolean;
  room: RoomBox | null;
}

/** Point or spot light of an entity (local +Z forward for spots), masked to its room, with optional effect. */
export function LightNode({ id, light, on, castShadow, room }: LightNodeProps) {
  const ref = useRef<PointLight | SpotLight>(null);
  const seed = useMemo(() => seedOf(id), [id]);
  const target = useMemo(() => new Object3D(), []);
  const spot = light.kind === 'spot';
  const pitch = (light.pitch ?? 30) * RAD;

  useEffect(() => {
    const obj = ref.current;
    if (!obj) return;
    return registerRoomLight(obj, room);
  }, [room, spot]);

  useFrame(({ clock }) => {
    const obj = ref.current;
    if (!obj) return;
    obj.intensity = on ? light.intensity * effectFactor(light.effect, clock.elapsedTime, seed) : 0;
    // On-demand rendering: only a lit flickering/blinking light needs continuous frames.
    if (on && light.effect && light.effect !== 'steady') keepRendering();
  });

  if (spot) {
    return (
      <>
        <primitive object={target} position={[0, light.height - Math.sin(pitch), Math.cos(pitch)]} />
        <spotLight
          ref={ref as React.Ref<SpotLight>}
          position={[0, light.height, 0]}
          target={target}
          color={light.color}
          intensity={on ? light.intensity : 0}
          distance={light.range}
          angle={(light.angle ?? 30) * RAD}
          penumbra={0.35}
          decay={1.6}
          castShadow={castShadow}
          shadow-mapSize={[512, 512]}
          shadow-bias={-0.002}
        />
      </>
    );
  }
  return (
    <pointLight
      ref={ref as React.Ref<PointLight>}
      position={[0, light.height, 0]}
      color={light.color}
      intensity={on ? light.intensity : 0}
      distance={light.range}
      decay={1.6}
      castShadow={castShadow}
      shadow-mapSize={[512, 512]}
      shadow-bias={-0.002}
    />
  );
}
