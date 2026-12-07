import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three';

/**
 * Dev-only automation helper (not rendered in production builds): projects points near an entity to page
 * coordinates, scaled like drei/three TransformControls handles, so browser checks can drag real gizmos.
 */
export function DevProbe({ gizmoSize }: { gizmoSize: number }) {
  const { scene, camera, gl } = useThree();
  useEffect(() => {
    const probe = {
      /** Page coords of a world point. */
      point(world: [number, number, number]) {
        const p = new Vector3(...world).project(camera);
        const rect = gl.domElement.getBoundingClientRect();
        return { x: rect.left + ((p.x + 1) / 2) * rect.width, y: rect.top + ((1 - p.y) / 2) * rect.height };
      },
      /** Average ms of one pointer raycast over the whole scene (what r3f does on every pointer move), 7×7 screen grid. */
      pickMs() {
        const ray = new Raycaster() as Raycaster & { firstHitOnly?: boolean };
        ray.firstHitOnly = true; // same setting as the Canvas raycaster
        const t0 = performance.now();
        let n = 0;
        for (let i = 0; i < 7; i++)
          for (let j = 0; j < 7; j++, n++) {
            ray.setFromCamera(new Vector2(-0.9 + (i * 1.8) / 6, -0.9 + (j * 1.8) / 6), camera);
            ray.intersectObjects(scene.children, true);
          }
        return Math.round(((performance.now() - t0) / n) * 100) / 100;
      },
      /** Renderer and scene, for benchmark experiments (dev only). */
      gl,
      scene,
      camera: () => camera.position.toArray().map((n) => Math.round(n * 100) / 100),
      /** Renderer counters of the last frame + totals (benchmark VTT-061, e2e/tests/perf-bench.spec.ts). */
      perf() {
        const ctx = gl.getContext();
        const dbg = ctx.getExtension('WEBGL_debug_renderer_info');
        return {
          frame: gl.info.render.frame,
          calls: gl.info.render.calls,
          triangles: gl.info.render.triangles,
          geometries: gl.info.memory.geometries,
          textures: gl.info.memory.textures,
          programs: gl.info.programs?.length ?? 0,
          dpr: gl.getPixelRatio(),
          size: [gl.domElement.width, gl.domElement.height],
          gpu: dbg ? String(ctx.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : String(ctx.getParameter(ctx.RENDERER)),
        };
      },
      /** Page coords of entity origin + `local` (in gizmo handle units, world axes). */
      handle(entityId: string, local: [number, number, number]) {
        const obj = scene.getObjectByName(entityId);
        if (!obj) return null;
        const origin = obj.getWorldPosition(new Vector3());
        const fov = camera instanceof PerspectiveCamera ? camera.fov : 45;
        const factor = origin.distanceTo(camera.position) * Math.min((1.9 * Math.tan((Math.PI * fov) / 360)) / camera.zoom, 7);
        const k = (factor * gizmoSize) / 4;
        const p = origin.clone().add(new Vector3(...local).multiplyScalar(k)).project(camera);
        const rect = gl.domElement.getBoundingClientRect();
        return { x: rect.left + ((p.x + 1) / 2) * rect.width, y: rect.top + ((1 - p.y) / 2) * rect.height };
      },
    };
    (window as unknown as Record<string, unknown>).__vttProbe = probe;
  }, [scene, camera, gl, gizmoSize]);
  return null;
}
