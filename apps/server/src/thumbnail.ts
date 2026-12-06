/** Thumbnails (assets and prefabs): small PNGs made by the GM's browser. Untrusted bytes, so checked strictly. */
export const MAX_THUMB_BYTES = 256 * 1024;
export const MAX_THUMB_PX = 512;

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** True for a PNG (signature + IHDR first) within the size and pixel limits. */
export function isValidThumbnail(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 33 || bytes.byteLength > MAX_THUMB_BYTES) return false;
  if (!SIGNATURE.every((b, i) => bytes[i] === b)) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (String.fromCharCode(...bytes.subarray(12, 16)) !== 'IHDR') return false;
  const w = view.getUint32(16);
  const h = view.getUint32(20);
  return w > 0 && h > 0 && w <= MAX_THUMB_PX && h <= MAX_THUMB_PX;
}
