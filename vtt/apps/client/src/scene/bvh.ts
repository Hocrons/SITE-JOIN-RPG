import { BufferGeometry, Mesh, type Object3D } from 'three';
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from 'three-mesh-bvh';

/**
 * Pointer picking with bounding volume hierarchies (three-mesh-bvh, MIT; desktop plan phase 2). r3f raycasts the
 * scene on every pointer move; without a BVH that tests every triangle of every mesh whose bounding sphere the ray
 * crosses. Trees are built per shared GLB geometry, in idle time, so loading a scene never stalls a frame; until a
 * geometry has its tree the normal raycast is used.
 */
BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
Mesh.prototype.raycast = acceleratedRaycast;

const MIN_TRIANGLES = 64; // tiny meshes: a tree costs more than it saves
const queue: BufferGeometry[] = [];
const queued = new WeakSet<BufferGeometry>();
let scheduled = false;

const idle: (cb: (d: { timeRemaining(): number }) => void) => void =
  typeof requestIdleCallback === 'function' ? (cb) => requestIdleCallback(cb, { timeout: 2000 }) : (cb) => setTimeout(() => cb({ timeRemaining: () => 8 }), 50);

function drain(deadline: { timeRemaining(): number }): void {
  while (queue.length && deadline.timeRemaining() > 2) {
    const g = queue.shift()!;
    if (!g.boundsTree && g.attributes.position) g.computeBoundsTree();
  }
  scheduled = queue.length > 0;
  if (scheduled) idle(drain);
}

/** Queue BVH builds for every mesh geometry under `root` (geometries are shared by all copies of a GLB). */
export function queueBoundsTrees(root: Object3D): void {
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const g = o.geometry as BufferGeometry;
    const tris = (g.index ? g.index.count : (g.attributes.position?.count ?? 0)) / 3;
    if (g.boundsTree || queued.has(g) || tris < MIN_TRIANGLES) return;
    queued.add(g);
    queue.push(g);
  });
  if (!scheduled && queue.length) {
    scheduled = true;
    idle(drain);
  }
}
