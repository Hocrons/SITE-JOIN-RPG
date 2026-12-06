import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, Object3D, type InstancedMesh } from 'three';
import { Line } from '@react-three/drei';
import type { RulesOverlay } from '../rules/overlay';

const COLORS = { 1: '#3fbf6f', 2: '#d9a441', difficult: '#8a5a2b' } as const;
const Y = 0.025;

/** Book-rule overlays on the active floor: reachable squares, range rings and the ruler (floor-local meters). */
export function RulesOverlayMesh({ overlay }: { overlay: RulesOverlay }) {
  const ref = useRef<InstancedMesh>(null);
  const count = overlay.cells.length;
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const o = new Object3D();
    const c = new Color();
    overlay.cells.forEach((cell, i) => {
      o.position.set((cell.cell[0] + 0.5) * 1.5, Y, (cell.cell[1] + 0.5) * 1.5);
      o.rotation.set(-Math.PI / 2, 0, 0);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, c.set(COLORS[cell.band]));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [overlay.cells]);

  const rings = useMemo(
    () =>
      overlay.rings.map((r) => {
        const [x0, z0, x1, z1] = r.rect;
        return { kind: r.kind, points: [[x0, Y, z0], [x1, Y, z0], [x1, Y, z1], [x0, Y, z1], [x0, Y, z0]] as [number, number, number][] };
      }),
    [overlay.rings],
  );

  return (
    <group renderOrder={10}>
      {count > 0 && (
        <instancedMesh key={count} ref={ref} args={[undefined, undefined, count]} raycast={() => null}>
          <planeGeometry args={[1.38, 1.38]} />
          <meshBasicMaterial transparent opacity={0.35} depthWrite={false} />
        </instancedMesh>
      )}
      {rings.map((r, i) => (
        <Line key={i} points={r.points} color={r.kind === 'range' ? '#e0e0ff' : '#8f8fbf'} lineWidth={r.kind === 'range' ? 2.5 : 1.5} dashed={r.kind === 'double'} dashSize={0.4} gapSize={0.3} raycast={() => null} />
      ))}
      {overlay.ruler && (
        <Line
          points={[
            [overlay.ruler.from[0], Y + 0.01, overlay.ruler.from[1]],
            [overlay.ruler.to[0], Y + 0.01, overlay.ruler.to[1]],
          ]}
          color="#ffd27a"
          lineWidth={3}
          raycast={() => null}
        />
      )}
    </group>
  );
}
