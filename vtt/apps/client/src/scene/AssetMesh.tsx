import { Component, Suspense, useEffect, useMemo, type ReactNode } from 'react';
import { useGLTF } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { ktx2Loader } from './ktx2';
import { Color, Matrix4, Mesh, MeshStandardMaterial, type Material, type Object3D } from 'three';
import type { AssetVisual } from '@vtt/world-core';
import type { MaterialLook } from './ProceduralMesh';
import { applyRoomMask } from './room-mask';
import { keepRendering, markShadowsDirty } from './frame-control';
import { queueBoundsTrees } from './bvh';

/** Bearer token for GLB requests (the server authorizes each file per viewer). Set by the network session. */
let assetToken: string | null = null;
export function setAssetToken(token: string | null): void {
  assetToken = token;
}
export const assetUrl = (v: Pick<AssetVisual, 'assetId' | 'version'>) =>
  `/api/assets/${encodeURIComponent(v.assetId)}/${v.version}/model.glb`;

/** Node by its glTF name: three strips '.', ':' etc. from `name` (Blender's "Door.001") but keeps the original. */
export function findGltfNode(root: Object3D, name: string): Object3D | undefined {
  let found: Object3D | undefined;
  root.traverse((o) => {
    if (!found && (o.userData.name === name || o.name === name)) found = o;
  });
  return found;
}

/** Clone of the GLB part this entity renders: one node moved to its pivot, or the file minus excluded parts. */
function buildObject(scene: Object3D, visual: AssetVisual): { obj: Object3D; materials: MeshStandardMaterial[] } {
  scene.updateMatrixWorld(true);
  let obj: Object3D;
  if (visual.node) {
    const src = findGltfNode(scene, visual.node);
    if (!src) throw new Error(`Nó ${visual.node} ausente`);
    obj = src.clone(true);
    const pivot = new Matrix4().makeTranslation(...src.getWorldPosition(src.position.clone()).toArray());
    obj.matrixAutoUpdate = false;
    obj.matrix.copy(pivot.invert().multiply(src.matrixWorld));
  } else {
    obj = scene.clone(true);
    for (const name of visual.exclude ?? []) findGltfNode(obj, name)?.removeFromParent();
  }
  // Per-instance materials: selection/hover tint and ghosting must not leak to other copies.
  const materials: MeshStandardMaterial[] = [];
  obj.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    o.castShadow = true;
    o.receiveShadow = true;
    const own = (m: Material) => {
      const c = m.clone() as MeshStandardMaterial;
      c.onBeforeCompile = applyRoomMask;
      materials.push(c);
      return c;
    };
    o.material = Array.isArray(o.material) ? o.material.map(own) : own(o.material);
  });
  return { obj, materials };
}

function LoadedAsset({ visual, look }: { visual: AssetVisual; look: MaterialLook }) {
  const gl = useThree((s) => s.gl);
  // meshopt decoder on (EXT_meshopt_compression from `pnpm asset optimize`) and KTX2 textures; no Draco (server).
  const gltf = useGLTF(assetUrl(visual), false, true, (loader) => {
    loader.setKTX2Loader(ktx2Loader(gl) as never); // three-stdlib GLTFLoader (drei): same KTX2Loader API
    if (assetToken) loader.setRequestHeader({ authorization: `Bearer ${assetToken}` });
  });
  const exclude = (visual.exclude ?? []).join('|');
  const built = useMemo(() => buildObject(gltf.scene, visual), [gltf.scene, visual.node, exclude]);
  useEffect(() => {
    markShadowsDirty(); // a model arrived (or changed part): redraw shadow maps once
    queueBoundsTrees(built.obj);
    return () => {
      built.materials.forEach((m) => m.dispose());
      markShadowsDirty();
    };
  }, [built]);
  useEffect(() => {
    const emissive = new Color(look.emissive);
    for (const m of built.materials) {
      if ('emissive' in m) m.emissive.copy(emissive);
      m.transparent = look.opacity < 1;
      m.opacity = look.opacity;
    }
    keepRendering(); // material edits are not React props: ask for the frame that shows them
  }, [built, look.emissive, look.opacity]);
  return <primitive object={built.obj} />;
}

/** Shown while loading and when a file is missing/forbidden/broken: never blocks the scene. */
export function AssetPlaceholder({ size, missing }: { size: AssetVisual['size']; missing?: boolean }) {
  return (
    <mesh position={[0, size[1] / 2, 0]}>
      <boxGeometry args={size} />
      <meshBasicMaterial color={missing ? '#ff3cac' : '#8a8a8a'} wireframe />
    </mesh>
  );
}

class AssetErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** GLB-backed visual (M4). Size-matched placeholder while loading or if the file cannot be used. */
export function AssetMesh({ visual, look }: { visual: AssetVisual; look: MaterialLook }) {
  // A part's placeholder would sit at its pivot; only roots show one.
  const placeholder = (missing: boolean) => (visual.node ? null : <AssetPlaceholder size={visual.size} missing={missing} />);
  return (
    <AssetErrorBoundary key={assetUrl(visual)} fallback={placeholder(true)}>
      <Suspense fallback={placeholder(false)}>
        <LoadedAsset visual={visual} look={look} />
      </Suspense>
    </AssetErrorBoundary>
  );
}
