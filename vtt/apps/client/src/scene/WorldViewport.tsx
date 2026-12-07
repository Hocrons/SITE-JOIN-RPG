import { useEffect, useMemo, useRef } from 'react';
import { addAfterEffect, Canvas, useFrame, useThree } from '@react-three/fiber';
import { CameraControls } from '@react-three/drei';
import type { ProjectedEntity, ProjectedWorld, Vec3 } from '@vtt/world-core';
import { ENVIRONMENTS, pickShadowLights } from './lighting';
import { applyRoomMask, updateRoomMaskUniforms } from './room-mask';
import { consumeShadowsDirty, keepRendering, markShadowsDirty } from './frame-control';
import { initialDprState, nextDpr } from './adaptive-resolution';
import { captureObject, viewportCapture } from './capture';
import { EntityNode, type MapHit, type SceneContext } from './EntityNode';
import { EditGizmo, GIZMO_SIZE, type GizmoSpec } from './EditGizmo';
import { DevProbe } from './DevProbe';
import { RulesOverlayMesh } from './RulesOverlayMesh';
import type { RulesOverlay } from '../rules/overlay';
import type { CameraPreset, ViewSettings } from './view-settings';

export interface FrameStats {
  fps: number;
  frameMs: number;
}

export interface WorldViewportProps {
  world: ProjectedWorld;
  view: ViewSettings;
  selectedId: string | null;
  extraSelected?: ReadonlySet<string>;
  onSelect: (id: string | null, additive?: boolean) => void;
  onFloorClick: (entity: ProjectedEntity, point: Vec3) => void;
  onStats?: (stats: FrameStats) => void;
  focus?: FocusRequest | null;
  /** Editor transform gizmo for the selected root entity (GM editor only). */
  gizmo?: GizmoSpec | null;
  onStructureClick?: SceneContext['onStructureClick'];
  /** Editor build mode: transparent click plane at the active floor (floor-local point) and pending-point markers. */
  buildPlane?: { onClick: (point: Vec3) => void } | null;
  markers?: Vec3[];
  /** Book map rules overlay (movement, range, ruler) on its floor. */
  rulesOverlay?: RulesOverlay | null;
  /** GM map menu: right click without dragging (right-drag still pans the camera). */
  onMapContextMenu?: (hit: MapHit, screen: { x: number; y: number }) => void;
}

const PRESETS: Record<CameraPreset, { pos: Vec3 }> = {
  top: { pos: [0, 19, 0.01] },
  iso: { pos: [11, 12, 11] },
  perspective: { pos: [6, 4.5, 11] },
};

export interface FocusRequest {
  target: Vec3;
  nonce: number;
}

function CameraRig({ view, elevation, focus }: { view: ViewSettings; elevation: number; focus: FocusRequest | null }) {
  const ref = useRef<CameraControls>(null);
  useEffect(() => {
    const [x, y, z] = PRESETS[view.preset].pos;
    void ref.current?.setLookAt(x, y + elevation, z, 0, elevation, 0, !view.reducedMotion);
  }, [view.preset, elevation, view.reducedMotion]);
  useEffect(() => {
    if (!focus || !ref.current) return;
    const [tx, ty, tz] = focus.target;
    // Keep the current viewing direction, move closer to the target.
    void ref.current.setLookAt(tx + 1.6, ty + 2.2, tz + 2.6, tx, ty + 0.5, tz, !view.reducedMotion);
  }, [focus, view.reducedMotion]);
  return <CameraControls ref={ref} makeDefault minDistance={3} maxDistance={40} maxPolarAngle={Math.PI / 2 - 0.05} />;
}

function StatsProbe({ onStats }: { onStats: (s: FrameStats) => void }) {
  const acc = useRef({ frames: 0, time: 0 });
  useFrame((_, delta) => {
    acc.current.frames += 1;
    acc.current.time += delta;
    if (acc.current.time >= 0.5) {
      const { frames, time } = acc.current;
      onStats({ fps: Math.round(frames / time), frameMs: Math.round((time / frames) * 1000 * 10) / 10 });
      acc.current = { frames: 0, time: 0 };
    }
  });
  return null;
}

/**
 * Embeddable 3D viewport (R11): depends only on projected state, local view settings and callbacks.
 * Candidate for extraction into `packages/viewport` (VTT-058).
 */
/** Lets the editor capture a thumbnail of an entity from the live view (M4). */
function CaptureBridge() {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    viewportCapture.current = (entityId) => {
      const obj = scene.getObjectByName(entityId);
      return obj ? captureObject(gl, scene, camera, obj) : Promise.resolve(null);
    };
    return () => {
      viewportCapture.current = null;
    };
  }, [gl, scene, camera]);
  return null;
}

/**
 * Refreshes the per-room light mask uniforms before each render (VTT-037b). `scene.onBeforeRender` runs after three
 * updated the camera being rendered (main view or a thumbnail capture), so view-space positions always match.
 */
function RoomMaskUpdater() {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    scene.onBeforeRender = (_r, _s, camera) => updateRoomMaskUniforms(camera);
    return () => {
      scene.onBeforeRender = () => {};
    };
  }, [scene]);
  return null;
}

/** Lowers/raises the canvas pixel ratio with the measured frame time (adaptive-resolution.ts). */
function AdaptiveResolution() {
  const setDpr = useThree((s) => s.setDpr);
  const get = useThree((s) => s.get);
  const max = Math.min(2, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1);
  const state = useRef(initialDprState(max));
  const last = useRef(0);
  const pending = useRef(false);
  // After each loop tick: was another frame already requested? Then the next interval is waiting, not idling.
  useEffect(() => addAfterEffect(() => void (pending.current = get().internal.frames > 0)), [get]);
  useFrame(() => {
    const now = performance.now();
    const ms = last.current ? now - last.current : Infinity;
    last.current = now;
    const dpr = nextDpr(state.current, ms, pending.current, max, now);
    if (dpr !== null) setDpr(dpr);
  });
  return null;
}

/** Shadow maps are redrawn only when a caster changed (`markShadowsDirty`), not on every frame. */
function ShadowUpdater() {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    markShadowsDirty();
  }, [gl]);
  useFrame(() => {
    if (consumeShadowsDirty()) gl.shadowMap.needsUpdate = true;
  });
  return null;
}

export function WorldViewport({ world, view, selectedId, extraSelected, onSelect, onFloorClick, onStats, focus = null, gizmo = null, onStructureClick, buildPlane = null, markers = [], rulesOverlay = null, onMapContextMenu }: WorldViewportProps) {
  const rightDown = useRef<{ x: number; y: number } | null>(null);
  const childrenOf = useMemo(() => {
    const map = new Map<string, ProjectedEntity[]>();
    for (const e of Object.values(world.entities)) {
      if (e.parentId === null) continue;
      const list = map.get(e.parentId) ?? [];
      list.push(e);
      map.set(e.parentId, list);
    }
    return map;
  }, [world]);

  const floors = [...world.floors].sort((a, b) => a.index - b.index);
  const topIndex = floors[floors.length - 1]?.index ?? 0;
  const activeFloor = floors.find((f) => f.index === view.floorIndex) ?? floors[0];

  const shadowLights = useMemo(() => pickShadowLights(world, view.floorIndex), [world, view.floorIndex]);
  // Anything in the world, the floor shown, the roof or the shadow budget changed: shadows must be redrawn.
  useEffect(() => markShadowsDirty(), [world, view.floorIndex, view.showRoof, shadowLights, world.settings.lighting]);
  // View settings drive per-frame animations (wall cutaway, reduced motion): start them with a frame.
  useEffect(() => keepRendering(), [view, selectedId, extraSelected]);
  const mapMenu = onMapContextMenu
    ? (hit: MapHit, ne: MouseEvent) => {
        const d = rightDown.current;
        rightDown.current = null;
        if (!d || Math.hypot(ne.clientX - d.x, ne.clientY - d.y) > 5) return; // it was a pan
        onMapContextMenu(hit, { x: ne.clientX, y: ne.clientY });
      }
    : undefined;
  // Callbacks change identity on every App render: keep the latest in a ref and hand stable wrappers to the scene,
  // so `ctx` (and every memoized EntityNode) only changes when what the scene shows changes.
  const latest = useRef({ onSelect, onFloorClick, onStructureClick, mapMenu });
  latest.current = { onSelect, onFloorClick, onStructureClick, mapMenu };
  const hasStructureClick = !!onStructureClick;
  const hasMapMenu = !!mapMenu;
  const ctx: SceneContext = useMemo(
    () => ({
      world,
      childrenOf,
      selectedId,
      extraSelected,
      shadowLights,
      view,
      onSelect: (id, additive) => latest.current.onSelect(id, additive),
      onFloorClick: (e, p) => latest.current.onFloorClick(e, p),
      onStructureClick: hasStructureClick ? (e, p) => latest.current.onStructureClick?.(e, p) : undefined,
      onMapContextMenu: hasMapMenu ? (hit: MapHit, ne: MouseEvent) => latest.current.mapMenu?.(hit, ne) : undefined,
    }),
    [world, childrenOf, selectedId, extraSelected, shadowLights, view, hasStructureClick, hasMapMenu],
  );
  const env = ENVIRONMENTS[world.settings.lighting ?? 'outdoor'];
  const elevation = activeFloor?.elevation ?? 0;

  return (
    <Canvas
      frameloop="demand"
      shadows
      dpr={Math.min(2, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1)}
      camera={{ position: [11, 12, 11], fov: 45 }}
      // three-mesh-bvh: nearest hit per mesh is enough for pointer events (bvh.ts)
      raycaster={{ firstHitOnly: true } as never}
      onPointerMissed={() => onSelect(null)}
      onPointerDown={(e) => {
        if (e.button === 2) rightDown.current = { x: e.clientX, y: e.clientY };
      }}
      onContextMenu={(e) => {
        if (onMapContextMenu) e.preventDefault();
      }}
    >
      <RoomMaskUpdater />
      <ShadowUpdater />
      <AdaptiveResolution />
      <CaptureBridge />
      <color attach="background" args={[env.background]} />
      <fog attach="fog" args={[env.background, 22, 55]} />
      <ambientLight intensity={env.ambient} />
      <hemisphereLight args={[env.sky, '#21180f', env.hemisphere]} />
      <directionalLight
        position={[8, 16, 6]}
        color={env.sunColor}
        intensity={env.sun}
        castShadow={env.sun > 0}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
      />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.12, 0]} receiveShadow>
        <planeGeometry args={[80, 80]} />
        <meshStandardMaterial onBeforeCompile={applyRoomMask} color="#161a14" roughness={1} />
      </mesh>

      {floors.map((floor) => {
        const visible = floor.index <= view.floorIndex;
        const roots = Object.values(world.entities).filter(
          (e) => e.parentId === null && e.floorId === floor.id && (e.structure?.role !== 'roof' || (view.showRoof && view.floorIndex === topIndex)),
        );
        return (
          <group key={floor.id} position={[0, floor.elevation, 0]} visible={visible}>
            {visible && roots.map((e) => <EntityNode key={e.id} entity={e} ctx={ctx} />)}
            {visible && rulesOverlay?.floorId === floor.id && <RulesOverlayMesh overlay={rulesOverlay} />}
          </group>
        );
      })}

      {buildPlane && (
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, elevation + 0.002, 0]}
          onClick={(e) => {
            if (e.delta > 5) return;
            e.stopPropagation();
            buildPlane.onClick([e.point.x, 0, e.point.z]);
          }}
        >
          <planeGeometry args={[80, 80]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
      {buildPlane && <gridHelper args={[40, 160, '#5a4a30', '#2a2620']} position={[0, elevation + 0.003, 0]} />}
      {markers.map((m, i) => (
        <mesh key={i} position={[m[0], elevation + 0.05, m[2]]}>
          <sphereGeometry args={[0.08, 12, 8]} />
          <meshBasicMaterial color="#ffd27a" />
        </mesh>
      ))}
      {import.meta.env.DEV && <DevProbe gizmoSize={GIZMO_SIZE} />}
      {gizmo && <EditGizmo key={gizmo.entityId} spec={gizmo} />}
      <CameraRig view={view} elevation={activeFloor?.elevation ?? 0} focus={focus} />
      {onStats && <StatsProbe onStats={onStats} />}
    </Canvas>
  );
}
