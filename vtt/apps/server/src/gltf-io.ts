import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization, KHRMaterialsEmissiveStrength, KHRTextureBasisu, KHRTextureTransform, KHRMaterialsUnlit } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

/**
 * glTF reader/writer that understands the extensions the client renders (asset-inspect ALLOWED_REQUIRED_EXTENSIONS),
 * including meshopt-compressed geometry (EXT_meshopt_compression) and KTX2 textures (KHR_texture_basisu), phase 3.
 */
export async function createGltfIO(): Promise<NodeIO> {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  return new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization, KHRMaterialsEmissiveStrength, KHRTextureBasisu, KHRTextureTransform, KHRMaterialsUnlit])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
}
