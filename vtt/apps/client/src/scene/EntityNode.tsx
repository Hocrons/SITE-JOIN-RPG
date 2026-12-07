import { memo, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Group, Quaternion, Vector3 } from 'three';
import { isLightOn, type ProjectedEntity, type ProjectedWorld, type Vec3 } from '@vtt/world-core';
import { ProceduralMesh, type MaterialLook } from './ProceduralMesh';
import { LightNode } from './LightNode';
import { AssetMesh } from './AssetMesh';
import { roomBoxAt } from './room-mask';
import { keepRendering, markShadowsDirty } from './frame-control';
import { shouldLowerWall, WALL_STUB_HEIGHT, type ViewSettings } from './view-settings';

export interface SceneContext {
  world: ProjectedWorld;
  childrenOf: Map<string, ProjectedEntity[]>;
  selectedId: string | null;
  /** Lights allowed to cast shadows this frame (budget MAX_SHADOW_LIGHTS). */
  shadowLights?: ReadonlySet<string>;
  /** Additional selected roots (editor multi-select). */
  extraSelected?: ReadonlySet<string> | undefined;
  view: ViewSettings;
  onSelect: (id: string | null, additive?: boolean) => void;
  onFloorClick: (entity: ProjectedEntity, point: Vec3) => void;
  /** Clicks on non-floor structure (walls), used by editor build tools. Point is floor-local. */
  onStructureClick?: ((entity: ProjectedEntity, point: Vec3) => void) | undefined;
  /** Right click (without dragging) on a floor or a thing: GM map menu (UI-1e). Point is floor-local. */
  onMapContextMenu?: ((hit: MapHit, native: MouseEvent) => void) | undefined;
}

export interface MapHit {
  /** Thing under the pointer (root or part); null on the bare floor. */
  entityId: string | null;
  floorId: string;
  point: Vec3;
}

const CLICK_DRAG_TOLERANCE_PX = 5;
const tmpPos = new Vector3();
const tmpAxis = new Vector3();
const tmpQuat = new Quaternion();

function lookFor(entity: ProjectedEntity, ctx: SceneContext): MaterialLook {
  const base = entity.visual?.kind === 'procedural' ? entity.visual.color : '#ff00ff';
  const look: MaterialLook = { color: base, opacity: 1, emissive: '#000000' };
  const isGm = ctx.world.viewer.role === 'gm';

  if (entity.structure?.role === 'floor') {
    const region = entity.regionId ? ctx.world.regions[entity.regionId] : undefined;
    if (!isGm && !region) look.color = '#121215'; // fog: layout known, contents withheld
    if (isGm && region && region.revealedTo !== 'all') {
      look.color = region.revealedTo?.length ? '#2c3340' : '#2b2233';
      // a GLB-dressed floor keeps its texture: tint it instead so the GM still sees the room is hidden
      if (entity.visual?.kind === 'asset') look.emissive = region.revealedTo?.length ? '#1a2333' : '#2a1438';
    }
  }
  if (isGm && entity.gm?.hidden) {
    look.opacity = 0.4;
    look.emissive = '#4b2a6b';
  }
  if (entity.id === ctx.selectedId) look.emissive = '#3a2606';
  else if (ctx.extraSelected?.has(entity.id)) look.emissive = '#2a2a06';
  return look;
}

/** Memoized: re-renders only when its entity or the scene context changes (not on unrelated App renders). */
export const EntityNode = memo(function EntityNode({ entity, ctx }: { entity: ProjectedEntity; ctx: SceneContext }) {
  const outer = useRef<Group>(null);
  const articulated = useRef<Group>(null);
  const current = useRef(0);

  const openable = entity.components.openable;
  const isWall = entity.structure?.role === 'wall';
  const visual = entity.visual;
  const wallHeight = visual ? visual.size[1] : 1; // procedural box or GLB-dressed wall (same size)
  const isLintel = isWall && entity.transform.position[1] > 0;

  useFrame((state, delta) => {
    const k = ctx.view.reducedMotion ? 1 : 1 - Math.exp(-delta * 8);

    if (openable && articulated.current) {
      const target = openable.isOpen ? openable.openAmount : 0;
      const gap = target - current.current;
      // On-demand rendering: keep frames (and shadow redraws) coming only while the part is still moving.
      if (Math.abs(gap) > 1e-4) {
        current.current += gap * k;
        markShadowsDirty();
      } else current.current = target;
      tmpAxis.set(...openable.axis).normalize();
      if (openable.motion === 'hinge') {
        articulated.current.quaternion.copy(tmpQuat.setFromAxisAngle(tmpAxis, current.current));
      } else {
        articulated.current.position.copy(tmpAxis.multiplyScalar(current.current));
      }
    }

    if (isWall && outer.current && articulated.current) {
      outer.current.getWorldPosition(tmpPos);
      const cam = state.camera.position;
      const lower = shouldLowerWall(ctx.view.wallMode, { exteriorNormal: entity.structure?.exteriorNormal, rotationY: entity.transform.rotation[1] }, [tmpPos.x, tmpPos.y, tmpPos.z], [cam.x, cam.y, cam.z]);
      const targetScale = lower ? (isLintel ? 0.001 : Math.min(1, WALL_STUB_HEIGHT / wallHeight)) : 1;
      const s = articulated.current.scale;
      const gap = targetScale - s.y;
      if (Math.abs(gap) > 1e-3) {
        s.y += gap * k;
        keepRendering();
      } else if (s.y !== targetScale) {
        s.y = targetScale;
        markShadowsDirty(); // shadows follow once the wall settled (orbiting flips walls often: no per-frame redraw)
      }
      articulated.current.visible = s.y > 0.01;
    }
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > CLICK_DRAG_TOLERANCE_PX) return;
    if (entity.structure?.role === 'floor') {
      ctx.onFloorClick(entity, [e.point.x, e.point.y, e.point.z]);
    } else if (!entity.structure) {
      ctx.onSelect(entity.id, e.nativeEvent.shiftKey);
    } else if (ctx.onStructureClick) {
      const elevation = ctx.world.floors.find((f) => f.id === entity.floorId)?.elevation ?? 0;
      ctx.onStructureClick(entity, [e.point.x, e.point.y - elevation, e.point.z]);
    }
  };

  const handleRightUp = (e: ThreeEvent<PointerEvent>) => {
    if (e.nativeEvent.button !== 2 || !ctx.onMapContextMenu) return;
    const isFloor = entity.structure?.role === 'floor';
    if (entity.structure && !isFloor) return; // walls: let the floor behind answer
    e.stopPropagation();
    const elevation = ctx.world.floors.find((f) => f.id === entity.floorId)?.elevation ?? 0;
    ctx.onMapContextMenu({ entityId: isFloor ? null : entity.id, floorId: entity.floorId, point: [e.point.x, e.point.y - elevation, e.point.z] }, e.nativeEvent);
  };

  const children = ctx.childrenOf.get(entity.id) ?? [];
  const light = entity.components.light;
  const lightOn = isLightOn(entity);
  // Room the light stands in (roots only; parts/contents use their root's spot): masks light leaking through walls.
  const room = useMemo(
    () => (light && entity.parentId === null ? roomBoxAt(ctx.world, entity.floorId, entity.transform.position[0], entity.transform.position[2]) : null),
    [light, entity.parentId, entity.floorId, entity.transform.position, ctx.world],
  );
  const { position, rotation, scale } = entity.transform;

  return (
    <group ref={outer} position={position} rotation={rotation} scale={scale} name={entity.id}>
      <group ref={articulated}>
        {visual && (
          <group
            onClick={handleClick}
            onPointerUp={ctx.onMapContextMenu ? handleRightUp : undefined}
            onPointerOver={(e) => {
              if (!entity.structure) {
                e.stopPropagation();
                document.body.style.cursor = 'pointer';
              }
            }}
            onPointerOut={() => (document.body.style.cursor = '')}
          >
            {visual.kind === 'procedural' ? (
              <ProceduralMesh visual={visual} look={lookFor(entity, ctx)} glow={lightOn ? entity.components.light!.color : null} />
            ) : (
              <AssetMesh visual={visual} look={lookFor(entity, ctx)} />
            )}
          </group>
        )}
        {children.map((child) => (
          <EntityNode key={child.id} entity={child} ctx={ctx} />
        ))}
        {light && (
          // Always mounted (intensity 0 when off) so toggling does not change the light count / recompile shaders.
          <LightNode id={entity.id} light={light} on={lightOn} castShadow={ctx.shadowLights?.has(entity.id) ?? false} room={room} />
        )}
      </group>
    </group>
  );
});
