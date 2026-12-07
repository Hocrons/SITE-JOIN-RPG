import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization, KHRMaterialsEmissiveStrength, KHRTextureTransform, KHRMaterialsUnlit } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

/**
 * glTF reader/writer that understands the extensions the client renders (asset-inspect ALLOWED_REQUIRED_EXTENSIONS),
 * including meshopt-compressed geometry (EXT_meshopt_compression, desktop plan phase 3).
 */
export async function createGltfIO(): Promise<NodeIO> {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  return new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization, KHRMaterialsEmissiveStrength, KHRTextureTransform, KHRMaterialsUnlit])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
}
