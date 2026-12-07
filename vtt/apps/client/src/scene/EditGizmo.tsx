import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { TransformControls } from '@react-three/drei';
import { markShadowsDirty } from './frame-control';
import { Box3, Object3D, Vector3 } from 'three';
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
 * (X/Z; roots are bottom-anchored on their floor) and rotate to the Y axis. It drives a pivot lifted to the object's top. The node is mutated during the drag;
 * the draft is updated on release, and React props re-sync from the draft afterwards.
 */
/** Name of the invisible pivot the gizmo drives (dev probes use it to find handles). */
export const GIZMO_PIVOT = '__gizmo-pivot';
const MAX_LIFT_M = 2.5;

/** Height of the object's top above its origin, so the gizmo sits on top instead of under large objects (VTT-038). */
function liftOf(target: Object3D): number {
  const box = new Box3().setFromObject(target);
  const base = target.getWorldPosition(new Vector3()).y;
  return box.isEmpty() ? 0 : Math.min(MAX_LIFT_M, Math.max(0, box.max.y - base) + 0.05);
}

export function EditGizmo({ spec }: { spec: GizmoSpec }) {
  const scene = useThree((s) => s.scene);
  const [target, setTarget] = useState<Object3D | null>(null);
  const pivot = useMemo(() => Object.assign(new Object3D(), { name: GIZMO_PIVOT }), []);
  const drag = useRef({ active: false, lift: 0 });

  useEffect(() => {
    const obj = scene.getObjectByName(spec.entityId) ?? null;
    setTarget(obj);
    if (!obj?.parent) return;
    obj.parent.add(pivot);
    drag.current.lift = liftOf(obj);
    return () => void pivot.removeFromParent();
  }, [scene, spec.entityId, pivot]);

  // Dragging: the object follows the pivot. Idle: the pivot follows the object (draft re-syncs, undo, inspector).
  useFrame(() => {
    if (!target) return;
    const { active, lift } = drag.current;
    if (active) {
      target.position.set(pivot.position.x, pivot.position.y - lift, pivot.position.z);
      target.rotation.y = pivot.rotation.y;
      markShadowsDirty(); // the dragged object's shadow follows it (keeps frames coming while dragging)
    } else {
      pivot.position.set(target.position.x, target.position.y + lift, target.position.z);
      pivot.rotation.copy(target.rotation);
    }
  });

  if (!target) return null;
  const translate = spec.mode === 'translate';
  return (
    <TransformControls
      ref={(c: unknown) => {
        // Dev-only: expose the hovered axis so browser checks can find real handles.
        if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__vttGizmo = c;
      }}
      object={pivot}
      mode={spec.mode}
      showX={translate}
      showY={!translate}
      showZ={translate}
      size={GIZMO_SIZE}
      {...(spec.snap ? { translationSnap: spec.snap.grid, rotationSnap: spec.snap.angle } : {})}
      onMouseUp={() => {
        const before = target.userData.dragStart as { p: Vec3; ry: number } | undefined;
        target.position.set(pivot.position.x, pivot.position.y - drag.current.lift, pivot.position.z);
        target.rotation.y = pivot.rotation.y;
        drag.current.active = false;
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
        drag.current.active = true;
      }}
    />
  );
}
