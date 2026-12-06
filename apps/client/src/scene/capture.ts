import { Box3, Vector3, type Camera, type Object3D, type Scene, type WebGLRenderer } from 'three';

/** Thumbnails (M4): square PNG crops of a rendered canvas, at most 256 px, small enough for the server limits. */
export const THUMB_PX = 256;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Square crop centered on `rect` (canvas pixels), padded and clamped to the canvas. Pure, for tests. */
export function squareCrop(rect: Rect, canvasW: number, canvasH: number, pad = 0.15): Rect {
  const side = Math.min(Math.max(rect.w, rect.h) * (1 + 2 * pad), canvasW, canvasH);
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const x = Math.min(Math.max(cx - side / 2, 0), canvasW - side);
  const y = Math.min(Math.max(cy - side / 2, 0), canvasH - side);
  return { x: Math.round(x), y: Math.round(y), w: Math.round(side), h: Math.round(side) };
}

export function cropToPng(source: HTMLCanvasElement, rect?: Rect): Promise<Blob | null> {
  const r = rect ?? squareCrop({ x: 0, y: 0, w: source.width, h: source.height }, source.width, source.height, 0);
  const out = document.createElement('canvas');
  out.width = THUMB_PX;
  out.height = THUMB_PX;
  const ctx = out.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  ctx.drawImage(source, r.x, r.y, r.w, r.h, 0, 0, THUMB_PX, THUMB_PX);
  return new Promise((res) => out.toBlob(res, 'image/png'));
}

/** Renders now and crops the screen area of `object` (synchronous read after render: no preserveDrawingBuffer). */
export function captureObject(gl: WebGLRenderer, scene: Scene, camera: Camera, object: Object3D): Promise<Blob | null> {
  const box = new Box3().setFromObject(object);
  if (box.isEmpty()) return Promise.resolve(null);
  const canvas = gl.domElement;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const cx of [box.min.x, box.max.x]) {
    for (const cy of [box.min.y, box.max.y]) {
      for (const cz of [box.min.z, box.max.z]) {
        const p = new Vector3(cx, cy, cz).project(camera);
        const px = ((p.x + 1) / 2) * canvas.width;
        const py = ((1 - p.y) / 2) * canvas.height;
        [x0, y0, x1, y1] = [Math.min(x0, px), Math.min(y0, py), Math.max(x1, px), Math.max(y1, py)];
      }
    }
  }
  gl.render(scene, camera);
  return cropToPng(canvas, squareCrop({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, canvas.width, canvas.height));
}

/** Set by the world viewport while it is mounted: captures the object of an entity id. */
export const viewportCapture: { current: ((entityId: string) => Promise<Blob | null>) | null } = { current: null };
