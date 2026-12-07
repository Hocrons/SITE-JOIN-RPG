import type { Components, Entity, EntityKind, Vec3 } from './model.js';
import type { PrefabV1 } from './prefabs.js';
import type { SizeCategory } from './map-rules.js';

/** `asset.v1` (docs/specs/ASSET_PIPELINE.md): a GLB plus its semantic description. Definitions only, no runtime state. */
export type AssetCategory = 'furniture' | 'prop' | 'item' | 'character' | 'creature' | 'architecture' | 'environment';
export const ASSET_CATEGORIES: readonly AssetCategory[] = ['furniture', 'prop', 'item', 'character', 'creature', 'architecture', 'environment'];

export interface AssetPart {
  node: string;
  name: string;
  openable?: Omit<NonNullable<Components['openable']>, 'isOpen'>;
  lockable?: { locked: boolean };
  container?: AssetContainer;
  inspectable?: { title: string; description: string };
}

/** A container in an asset; `coveredBy` names the part nodes (doors) that must be open to reach its contents. */
export interface AssetContainer {
  slots: string[];
  coveredBy?: string[];
}

export interface AssetManifestV1 {
  format: 'asset.v1';
  id: string;
  name: string;
  category: AssetCategory;
  file: string;
  dimensions: Vec3;
  license: { id: string; author: string; source?: string; generator?: string; notes?: string };
  parts?: AssetPart[];
  root?: { container?: AssetContainer; inspectable?: { title: string; description: string }; lockable?: { locked: boolean } };
}

/** Server inspection of a GLB (stored with each asset version). Positions in the asset frame (m, +Y up). */
export interface AssetReport {
  bytes: number;
  sha256: string;
  triangles: number;
  bounds: { min: Vec3; max: Vec3 };
  nodes: { name: string; parent: string | null; pivot: Vec3; size: Vec3; triangles: number }[];
  textures: { name: string; width: number; height: number }[];
  materials: number;
  warnings: string[];
}

/** Triangle budgets per category (warnings; initial targets to benchmark in VTT-061). */
export const ASSET_TRIANGLE_BUDGET: Record<AssetCategory, number> = {
  item: 5_000,
  prop: 5_000,
  furniture: 20_000,
  character: 50_000,
  creature: 50_000,
  architecture: 30_000,
  environment: 200_000,
};

const r3 = (n: number) => Math.round(n * 1000) / 1000 || 0;

/** Semantic checks of a manifest against its inspected GLB: errors block the upload, warnings are reported. */
export function checkAssetAgainstReport(m: AssetManifestV1, r: AssetReport): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings = [...r.warnings];
  const byName = new Map(r.nodes.map((n) => [n.name, n]));
  const partNodes = new Set<string>();
  for (const p of m.parts ?? []) {
    if (!byName.has(p.node)) errors.push(`Parte "${p.name}": o nó "${p.node}" não existe no GLB.`);
    if (partNodes.has(p.node)) errors.push(`O nó "${p.node}" aparece em duas partes.`);
    partNodes.add(p.node);
  }
  for (const p of m.parts ?? []) {
    for (let n = byName.get(p.node)?.parent ?? null; n; n = byName.get(n)?.parent ?? null) {
      if (partNodes.has(n)) errors.push(`A parte "${p.node}" está dentro da parte "${n}"; partes não podem ser aninhadas.`);
    }
  }
  const openableNodes = new Set((m.parts ?? []).filter((p) => p.openable).map((p) => p.node));
  const holders: [string, AssetContainer | undefined][] = [['raiz', m.root?.container], ...(m.parts ?? []).map((p): [string, AssetContainer | undefined] => [`parte "${p.name}"`, p.container])];
  for (const [who, c] of holders) {
    for (const node of c?.coveredBy ?? []) {
      if (!openableNodes.has(node)) errors.push(`Recipiente da ${who}: "${node}" não é uma parte que abre (porta/gaveta).`);
    }
  }
  const size = r.bounds.max.map((v, i) => v - r.bounds.min[i]!);
  m.dimensions.forEach((d, i) => {
    if (Math.abs(size[i]! - d) > Math.max(0.02, d * 0.1)) {
      warnings.push(`Dimensão ${'XYZ'[i]} do GLB (${r3(size[i]!)} m) difere da declarada (${d} m). Verifique escala/unidades.`);
    }
  });
  const budget = ASSET_TRIANGLE_BUDGET[m.category];
  if (r.triangles > budget) warnings.push(`${r.triangles} triângulos acima do orçamento de ${budget} para "${m.category}".`);
  if (r.materials > 8) warnings.push(`${r.materials} materiais: considere juntar (meta ≤ 8).`);
  for (const t of r.textures) if (Math.max(t.width, t.height) > 2048) warnings.push(`Textura "${t.name}" ${t.width}×${t.height} acima de 2048 px.`);
  const [minX, minY, minZ] = r.bounds.min;
  const [maxX, , maxZ] = r.bounds.max;
  if (Math.abs(minY) > 0.05) warnings.push(`A base do modelo está em Y=${r3(minY)} m; a origem deveria ficar no chão.`);
  if (Math.abs(minX + maxX) / 2 > 0.1 || Math.abs(minZ + maxZ) / 2 > 0.1) warnings.push('O modelo não está centrado na origem em X/Z.');
  return { errors, warnings };
}

const KIND: Record<AssetCategory, EntityKind> = {
  furniture: 'prop',
  prop: 'prop',
  item: 'item',
  // Tokens: move under the book map rules; linking to a sheet happens on the placed entity (inspector).
  character: 'character',
  creature: 'character',
  architecture: 'prop',
  environment: 'prop',
};

/**
 * Builds a placeable prefab from an asset version: the root renders the GLB without its part nodes; each part is a
 * child entity placed at its node pivot, rendering only that node, with the manifest's behaviors.
 */
/** Book size category (table 7.1) guessed from a model's bounds; the GM can change it in the inspector. */
export function sizeFromDimensions([w, h, d]: readonly number[]): SizeCategory {
  const side = Math.max(w ?? 0, d ?? 0);
  if (side > 4.5) return 'colossal';
  if (side > 3) return 'enorme';
  if (side > 1.5) return 'grande';
  if ((h ?? 0) < 0.6) return 'minusculo';
  if ((h ?? 0) < 1.2) return 'pequeno';
  return 'medio';
}

export function prefabFromAsset(m: AssetManifestV1, version: number, r: AssetReport): PrefabV1 {
  const parts = m.parts ?? [];
  const nodes = new Map(r.nodes.map((n) => [n.name, n]));
  const base = { floorId: 'f', transform: { position: [0, 0, 0] as Vec3, rotation: [0, 0, 0] as Vec3, scale: [1, 1, 1] as Vec3 }, gm: { hidden: false } };
  const partId = new Map(parts.map((p, i) => [p.node, `part-${i + 1}`]));
  const container = (c: AssetContainer): NonNullable<Components['container']> => {
    const cover = (c.coveredBy ?? []).flatMap((node) => partId.get(node) ?? []);
    return { slots: [...c.slots], ...(cover.length ? { coveredBy: cover } : {}) };
  };
  const rootComponents: Components = {};
  if (m.root?.container) rootComponents.container = container(m.root.container);
  if (m.root?.inspectable) rootComponents.inspectable = { ...m.root.inspectable };
  if (m.root?.lockable) rootComponents.lockable = { locked: m.root.lockable.locked };
  if (m.category === 'item') rootComponents.collectible = {};
  const token = m.category === 'character' || m.category === 'creature';
  if (token) {
    rootComponents.movable = {};
    rootComponents.creature = { size: sizeFromDimensions(m.dimensions) };
    if (m.category === 'character' && !rootComponents.container) rootComponents.container = { slots: ['inventory'], private: true };
  }
  const root: Entity = {
    ...base,
    id: 'root',
    kind: KIND[m.category],
    name: m.name,
    parentId: null,
    visual: { kind: 'asset', assetId: m.id, version, size: [...m.dimensions], ...(parts.length ? { exclude: parts.map((p) => p.node) } : {}) },
    components: rootComponents,
    // Secrecy-safe default: a placed monster starts hidden from players.
    ...(m.category === 'creature' ? { gm: { hidden: true } } : {}),
  };
  const children = parts.map((p, i): Entity => {
    const n = nodes.get(p.node)!;
    const components: Components = {};
    if (p.openable) components.openable = { ...p.openable, axis: [...p.openable.axis], isOpen: false };
    if (p.lockable) components.lockable = { locked: p.lockable.locked };
    if (p.container) components.container = container(p.container);
    if (p.inspectable) components.inspectable = { ...p.inspectable };
    return {
      ...base,
      transform: { ...base.transform, position: n.pivot.map(r3) as Vec3 },
      id: `part-${i + 1}`,
      kind: 'prop',
      name: p.name,
      parentId: 'root',
      visual: { kind: 'asset', assetId: m.id, version, node: p.node, size: n.size.map(r3) as Vec3 },
      components,
    };
  });
  return { format: 'prefab.v1', id: `asset-${m.id}`, name: m.name, version, entities: [root, ...children] };
}

// world-core has no DOM/Node typings; TextDecoder exists in every target runtime (browsers, Node ≥ 11).
declare const TextDecoder: { new (): { decode(bytes: Uint8Array): string } };

export interface GltfJson {
  asset?: { version?: string };
  buffers?: { uri?: string }[];
  images?: { uri?: string; mimeType?: string }[];
  nodes?: { name?: string }[];
  extensionsRequired?: string[];
  extensionsUsed?: string[];
}

/** Reads the JSON chunk of a GLB without resolving anything (pure; client and server); undefined if malformed. */
export function readGlbJson(bytes: Uint8Array): GltfJson | undefined {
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

/** True if the GLB pulls anything from outside the file (external or data URIs): such files are refused. */
export function glbHasExternalRefs(json: GltfJson): boolean {
  return (json.buffers ?? []).some((b) => b.uri !== undefined) || (json.images ?? []).some((i) => i.uri !== undefined);
}
