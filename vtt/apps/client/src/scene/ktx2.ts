import type { WebGLRenderer } from 'three';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';

/**
 * One KTX2 loader for the whole app (KHR_texture_basisu textures from `pnpm asset optimize --ktx2`). It keeps a
 * pool of transcoder workers; three locates the Basis transcoder with `new URL(..., import.meta.url)`, so Vite ships
 * it with the build. `detectSupport` picks the GPU's native format (BC on desktop GPUs, ETC/ASTC on mobile).
 */
let loader: KTX2Loader | null = null;

export function ktx2Loader(renderer: WebGLRenderer): KTX2Loader {
  if (!loader) {
    loader = new KTX2Loader().setWorkerLimit(2);
    loader.detectSupport(renderer);
  }
  return loader;
}
