import { createHash } from 'node:crypto';
import { getBounds, NodeIO, type Node as GNode } from '@gltf-transform/core';
import type { AssetReport, Vec3 } from '@vtt/world-core';

/** Required glTF extensions the client can render (docs/specs/ASSET_PIPELINE.md). */
export const ALLOWED_REQUIRED_EXTENSIONS = new Set([
  'KHR_materials_emissive_strength',
  'KHR_texture_transform',
  'KHR_materials_unlit',
  'KHR_mesh_quantization',
]);
export const MAX_ASSET_NODES = 512;
export const MAX_TEXTURE_PX = 4096;

export type InspectResult = { ok: true; report: AssetReport } | { ok: false; errors: string[] };

interface GltfJson {
  asset?: { version?: string };
  buffers?: { uri?: string }[];
  images?: { uri?: string; mimeType?: string }[];
  nodes?: { name?: string }[];
  extensionsRequired?: string[];
  extensionsUsed?: string[];
}

/** Reads the JSON chunk of a GLB without resolving anything; undefined if the container is malformed. */
function glbJson(bytes: Uint8Array): GltfJson | undefined {
  if (bytes.byteLength < 20) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2) return undefined; // 'glTF', v2
  if (view.getUint32(8, true) !== bytes.byteLength) return undefined;
  const len = view.getUint32(12, true);
  if (view.getUint32(16, true) !== 0x4e4f534a || 20 + len > bytes.byteLength) return undefined; // 'JSON'
  try {
    return JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + len))) as GltfJson;
  } catch {
    return undefined;
  }
}

const r3 = (n: number) => Math.round(n * 1000) / 1000 || 0;
const v3 = (v: ArrayLike<number>): Vec3 => [r3(v[0]!), r3(v[1]!), r3(v[2]!)];

function nodeTriangles(node: GNode): number {
  let n = 0;
  for (const prim of node.getMesh()?.listPrimitives() ?? []) {
    if (prim.getMode() !== 4) continue; // TRIANGLES only; strips/fans are rare in exports
    const idx = prim.getIndices();
    n += Math.floor((idx ? idx.getCount() : (prim.getAttribute('POSITION')?.getCount() ?? 0)) / 3);
  }
  return n;
}

/**
 * Structural validation + inspection of an untrusted GLB (VTT-040). Rejects external/data URIs (the reader must never
 * touch the filesystem or network), unsupported required extensions and oversized content. Never throws.
 */
export async function inspectGlb(bytes: Uint8Array): Promise<InspectResult> {
  const json = glbJson(bytes);
  if (!json) return { ok: false, errors: ['Arquivo não é um GLB (glTF 2.0 binário) válido.'] };
  const errors: string[] = [];
  if (!json.asset?.version?.startsWith('2.')) errors.push('Versão glTF não suportada (precisa ser 2.x).');
  if ((json.buffers ?? []).some((b) => b.uri !== undefined) || (json.images ?? []).some((i) => i.uri !== undefined)) {
    errors.push('O GLB referencia arquivos externos ou URIs; exporte com tudo embutido (buffers e texturas).');
  }
  if ((json.images ?? []).some((i) => i.mimeType !== 'image/png' && i.mimeType !== 'image/jpeg')) errors.push('Texturas devem ser PNG ou JPEG.');
  const unsupported = (json.extensionsRequired ?? []).filter((e) => !ALLOWED_REQUIRED_EXTENSIONS.has(e));
  if (unsupported.length) errors.push(`Extensões obrigatórias não suportadas: ${unsupported.join(', ')}.`);
  if ((json.nodes?.length ?? 0) > MAX_ASSET_NODES) errors.push(`Nós demais (${json.nodes!.length} > ${MAX_ASSET_NODES}).`);
  const names = (json.nodes ?? []).map((n) => n.name ?? '');
  const dup = names.filter((n, i) => n && names.indexOf(n) !== i);
  if (dup.length) errors.push(`Nomes de nó repetidos: ${[...new Set(dup)].slice(0, 5).join(', ')}.`);
  if (errors.length) return { ok: false, errors };

  try {
    const doc = await new NodeIO().readBinary(bytes);
    const root = doc.getRoot();
    const scene = root.getDefaultScene() ?? root.listScenes()[0];
    if (!scene) return { ok: false, errors: ['O GLB não tem cena.'] };
    const warnings: string[] = [];
    const unused = (json.extensionsUsed ?? []).filter((e) => !ALLOWED_REQUIRED_EXTENSIONS.has(e));
    if (unused.length) warnings.push(`Extensões ignoradas pelo VTT: ${unused.join(', ')}.`);
    const nodes: AssetReport['nodes'] = [];
    let triangles = 0;
    scene.traverse((node) => {
      const t = nodeTriangles(node);
      triangles += t;
      const parent = node.getParentNode();
      if (!node.getName()) return; // unnamed nodes cannot be parts
      const b = getBounds(node);
      const size: Vec3 = Number.isFinite(b.min[0]) ? v3([b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]]) : [0, 0, 0];
      nodes.push({ name: node.getName(), parent: parent?.getName() || null, pivot: v3(node.getWorldTranslation()), size, triangles: t });
    });
    const textures: AssetReport['textures'] = [];
    for (const tex of root.listTextures()) {
      const [w, h] = tex.getSize() ?? [0, 0];
      if (Math.max(w, h) > MAX_TEXTURE_PX) errors.push(`Textura "${tex.getName() || '?'}" ${w}×${h} acima do limite de ${MAX_TEXTURE_PX} px.`);
      textures.push({ name: tex.getName() || tex.getURI() || `tex-${textures.length}`, width: w, height: h });
    }
    if (errors.length) return { ok: false, errors };
    const b = getBounds(scene);
    if (!Number.isFinite(b.min[0])) return { ok: false, errors: ['O GLB não tem geometria.'] };
    return {
      ok: true,
      report: {
        bytes: bytes.byteLength,
        sha256: createHash('sha256').update(bytes).digest('hex'),
        triangles,
        bounds: { min: v3(b.min), max: v3(b.max) },
        nodes,
        textures,
        materials: root.listMaterials().length,
        warnings,
      },
    };
  } catch (err) {
    return { ok: false, errors: [`GLB inválido: ${(err as Error).message.slice(0, 200)}`] };
  }
}
