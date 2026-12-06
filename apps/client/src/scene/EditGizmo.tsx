import { useEffect, useState } from 'react';
import { useThree } from '@react-three/fiber';
import { TransformControls } from '@react-three/drei';
import type { Object3D } from 'three';
import type { Vec3 } from '@vtt/world-core';

export const GIZMO_SIZE = 0.8;

export interface GizmoSpec {
  entityId: string;
  mode: 'translate' | 'rotate';
  /** Grid step in meters and angle step in radians; null = free. */
  snap: { grid: number; angle: number } | null;
  /** Components the gizmo must not change (position Y, rotation X/Z); re-applied on release. */
  fixed: { y: number; rx: number; rz: number };
  /** Called once per drag end (one undo step). Return false to revert the visual transform. */
  onCommit(position: Vec3, rotationY: number): boolean;
}

/**
 * Editor transform gizmo (VTT-031) bound to an entity's scene node by name. Translate is limited to the floor plane
 * (X/Z; roots are bottom-anchored on their floor) and rotate to the Y axis. The node is mutated during the drag;
 * the draft is updated on release, and React props re-sync from the draft afterwards.
 */
export function EditGizmo({ spec }: { spec: GizmoSpec }) {
  const scene = useThree((s) => s.scene);
  const [target, setTarget] = useState<Object3D | null>(null);

  useEffect(() => {
    setTarget(scene.getObjectByName(spec.entityId) ?? null);
  }, [scene, spec.entityId]);

  if (!target) return null;
  const translate = spec.mode === 'translate';
  return (
    <TransformControls
      ref={(c: unknown) => {
        // Dev-only: expose the hovered axis so browser checks can find real handles.
        if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__vttGizmo = c;
      }}
      object={target}
      mode={spec.mode}
      showX={translate}
      showY={!translate}
      showZ={translate}
      size={GIZMO_SIZE}
      {...(spec.snap ? { translationSnap: spec.snap.grid, rotationSnap: spec.snap.angle } : {})}
      onMouseUp={() => {
        const before = target.userData.dragStart as { p: Vec3; ry: number } | undefined;
        const { y, rx, rz } = spec.fixed;
        target.position.y = y;
        target.rotation.set(rx, target.rotation.y, rz);
        const p = target.position;
        const ok = spec.onCommit([p.x, p.y, p.z], target.rotation.y);
        if (!ok && before) {
          target.position.set(...before.p);
          target.rotation.y = before.ry;
        }
      }}
      onMouseDown={() => {
        target.userData.dragStart = { p: [target.position.x, target.position.y, target.position.z], ry: target.rotation.y };
      }}
    />
  );
}
