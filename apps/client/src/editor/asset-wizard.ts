import type { AssetCategory, AssetManifestV1, Vec3 } from '@vtt/world-core';

/** Import wizard model (VTT-043, docs/specs/ASSET_PIPELINE.md): a form that becomes an `asset.v1` manifest. */
export interface WizardNode {
  name: string;
  depth: number;
  /** Origin of the node in the asset frame = the pivot a part turns/slides around. */
  pivot: Vec3;
  size: Vec3;
}

export type AxisChoice = 'x' | 'y' | 'z' | '-x' | '-y' | '-z';

export interface PartForm {
  node: string;
  name: string;
  motion: 'none' | 'hinge' | 'slide';
  axis: AxisChoice;
  /** Degrees for hinges, meters for slides. */
  amount: number;
  container: boolean;
  locked: boolean;
}

export interface WizardForm {
  id: string;
  name: string;
  category: AssetCategory;
  dimensions: Vec3;
  licenseId: string;
  author: string;
  source: string;
  generator: string;
  rootContainer: boolean;
  description: string;
  /** Only nodes marked as parts. */
  parts: PartForm[];
}

export const LICENSE_CHOICES = ['CC0-1.0', 'CC-BY-4.0', 'CC-BY-SA-4.0', 'MIT', 'LicenseRef-own', 'LicenseRef-proprietary'] as const;

const r3 = (n: number) => Math.round(n * 1000) / 1000 || 0;

export function slugify(text: string): string {
  const s = text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\.glb$/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return s.length >= 3 ? s : `asset-${s || 'novo'}`;
}

/** Guesses a part from common node names (English/Portuguese, Blender suffixes ignored). */
export function guessPart(node: string): Omit<PartForm, 'node'> | null {
  const n = node.toLowerCase();
  if (/(door|porta|lid|tampa|hatch|alcap)/.test(n)) {
    return { name: /lid|tampa/.test(n) ? 'Tampa' : 'Porta', motion: 'hinge', axis: /lid|tampa/.test(n) ? 'x' : 'y', amount: -110, container: false, locked: false };
  }
  if (/(drawer|gaveta)/.test(n)) return { name: 'Gaveta', motion: 'slide', axis: 'z', amount: 0.3, container: true, locked: false };
  return null;
}

export function defaultForm(fileName: string, nodes: WizardNode[], size: Vec3): WizardForm {
  const base = fileName.replace(/\.glb$/i, '');
  const parts = nodes.flatMap((n) => {
    const g = guessPart(n.name);
    return g ? [{ node: n.name, ...g }] : [];
  });
  return {
    id: slugify(base),
    name: base.replace(/[-_]+/g, ' ').trim() || 'Novo asset',
    category: parts.length ? 'furniture' : 'prop',
    dimensions: size.map(r3) as Vec3,
    licenseId: 'LicenseRef-own',
    author: '',
    source: '',
    generator: '',
    rootContainer: false,
    description: '',
    parts,
  };
}

/** Immediate hints about units/axes before the server's full check (repair advice in pt-BR). */
export function sizeHints(size: Vec3): string[] {
  const [w, h, d] = size;
  const big = Math.max(w, h, d);
  const hints: string[] = [];
  if (big > 30) hints.push(`Maior lado com ${r3(big)} m: o modelo parece estar em centímetros. No Blender, aplique escala 0,01 (Ctrl+A → Scale) e exporte em metros.`);
  else if (big < 0.02) hints.push(`Maior lado com ${r3(big)} m: o modelo parece pequeno demais (milímetros?). Confira a unidade de exportação.`);
  if (d > h * 2.5 && d > w * 1.5 && h < 0.3) hints.push('Muito fundo e baixo: o modelo pode estar com Z para cima. Exporte com "+Y Up" (padrão glTF do Blender).');
  return hints;
}

const AXES: Record<AxisChoice, Vec3> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], '-x': [-1, 0, 0], '-y': [0, -1, 0], '-z': [0, 0, -1] };
export const axisVector = (a: AxisChoice): Vec3 => [...AXES[a]];

export function buildManifest(f: WizardForm): AssetManifestV1 {
  const parts = f.parts.map((p) => ({
    node: p.node,
    name: p.name.trim() || p.node,
    ...(p.motion !== 'none'
      ? { openable: { motion: p.motion, axis: axisVector(p.axis), openAmount: p.motion === 'hinge' ? r3((p.amount * Math.PI) / 180) : r3(p.amount) } }
      : {}),
    ...(p.container ? { container: { slots: ['inside'] } } : {}),
    ...(p.locked ? { lockable: { locked: true } } : {}),
  }));
  const license = {
    id: f.licenseId.trim(),
    author: f.author.trim(),
    ...(f.source.trim() ? { source: f.source.trim() } : {}),
    ...(f.generator.trim() ? { generator: f.generator.trim() } : {}),
  };
  const root = {
    ...(f.rootContainer ? { container: { slots: ['shelf'] } } : {}),
    ...(f.description.trim() ? { inspectable: { title: f.name.trim(), description: f.description.trim() } } : {}),
  };
  return {
    format: 'asset.v1',
    id: f.id,
    name: f.name.trim(),
    category: f.category,
    file: 'model.glb',
    dimensions: f.dimensions.map(r3) as Vec3,
    license,
    ...(parts.length ? { parts } : {}),
    ...(Object.keys(root).length ? { root } : {}),
  };
}

/** Preview of a part fully open: rotation (axis, radians) about its pivot or translation (m). */
export function openTransform(p: PartForm): { rotate?: { axis: Vec3; angle: number }; translate?: Vec3 } {
  if (p.motion === 'hinge') return { rotate: { axis: axisVector(p.axis), angle: (p.amount * Math.PI) / 180 } };
  if (p.motion === 'slide') return { translate: axisVector(p.axis).map((v) => r3(v * p.amount)) as Vec3 };
  return {};
}
