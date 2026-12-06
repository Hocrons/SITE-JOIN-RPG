import type { ProceduralVisual } from '@vtt/world-core';

export interface MaterialLook {
  color: string;
  opacity: number;
  emissive: string;
}

function Mat({ look }: { look: MaterialLook }) {
  return (
    <meshStandardMaterial
      color={look.color}
      emissive={look.emissive}
      emissiveIntensity={look.emissive === '#000000' ? 0 : 0.45}
      transparent={look.opacity < 1}
      opacity={look.opacity}
      depthWrite={look.opacity >= 1}
      roughness={0.85}
    />
  );
}

function Panel({ pos, size, look }: { pos: [number, number, number]; size: [number, number, number]; look: MaterialLook }) {
  return (
    <mesh position={pos} castShadow receiveShadow>
      <boxGeometry args={size} />
      <Mat look={look} />
    </mesh>
  );
}

/** Procedural placeholder meshes. All shapes are bottom-anchored at the origin (+ visual.offset). */
export function ProceduralMesh({ visual, look }: { visual: ProceduralVisual; look: MaterialLook }) {
  const [w, h, d] = visual.size;
  const [ox, oy, oz] = visual.offset ?? [0, 0, 0];
  const t = 0.03;

  let body: React.ReactNode;
  switch (visual.shape) {
    case 'openBox':
      body = (
        <>
          <Panel pos={[0, h / 2, -d / 2 + t / 2]} size={[w, h, t]} look={look} />
          <Panel pos={[-w / 2 + t / 2, h / 2, 0]} size={[t, h, d]} look={look} />
          <Panel pos={[w / 2 - t / 2, h / 2, 0]} size={[t, h, d]} look={look} />
          <Panel pos={[0, h - t / 2, 0]} size={[w, t, d]} look={look} />
          <Panel pos={[0, t / 2, 0]} size={[w, t, d]} look={look} />
        </>
      );
      break;
    case 'drawer': {
      const wall = h * 0.75;
      body = (
        <>
          <Panel pos={[0, t / 2, 0]} size={[w, t, d]} look={look} />
          <Panel pos={[-w / 2 + t / 2, wall / 2, 0]} size={[t, wall, d]} look={look} />
          <Panel pos={[w / 2 - t / 2, wall / 2, 0]} size={[t, wall, d]} look={look} />
          <Panel pos={[0, wall / 2, -d / 2 + t / 2]} size={[w, wall, t]} look={look} />
          <Panel pos={[0, h / 2, d / 2 - t / 2]} size={[w + 0.04, h, t * 1.2]} look={look} />
          <Panel pos={[0, h * 0.6, d / 2 + 0.015]} size={[0.14, 0.025, 0.025]} look={{ ...look, color: '#a08a5a' }} />
        </>
      );
      break;
    }
    case 'miniature':
      body = (
        <>
          <mesh position={[0, 0.025, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[w * 0.6, w * 0.6, 0.05, 24]} />
            <Mat look={{ ...look, color: '#222' }} />
          </mesh>
          <mesh position={[0, h / 2 + 0.05, 0]} castShadow>
            <capsuleGeometry args={[w * 0.35, h - w * 0.7 - 0.05, 6, 16]} />
            <Mat look={look} />
          </mesh>
        </>
      );
      break;
    case 'creature':
      body = (
        <>
          <mesh position={[0, h / 2, 0]} castShadow>
            <coneGeometry args={[w * 0.5, h, 7]} />
            <Mat look={look} />
          </mesh>
          {[-0.08, 0.08].map((x) => (
            <mesh key={x} position={[x, h * 0.78, w * 0.2]}>
              <sphereGeometry args={[0.035, 8, 8]} />
              <meshBasicMaterial color="#ff2a2a" transparent={look.opacity < 1} opacity={look.opacity} />
            </mesh>
          ))}
        </>
      );
      break;
    case 'key':
      body = (
        <>
          <Panel pos={[0, h / 2, 0]} size={[w, h, d * 0.4]} look={look} />
          <mesh position={[-w / 2, h / 2, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <torusGeometry args={[d * 0.5, d * 0.15, 6, 12]} />
            <Mat look={look} />
          </mesh>
        </>
      );
      break;
    default: // box, paper
      body = <Panel pos={[0, h / 2, 0]} size={[w, h, d]} look={look} />;
  }

  return <group position={[ox, oy, oz]}>{body}</group>;
}
