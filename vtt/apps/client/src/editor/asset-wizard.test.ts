import { describe, expect, it } from 'vitest';
import { parseAssetManifest } from '@vtt/protocol';
import { buildManifest, defaultForm, guessPart, openTransform, sizeHints, slugify, type WizardNode } from './asset-wizard';

const nodes: WizardNode[] = [
  { name: 'Gaveteiro', depth: 0, pivot: [0, 0, 0], size: [0.9, 1.2, 0.45] },
  { name: 'Body', depth: 1, pivot: [0, 0, 0], size: [0.9, 1.2, 0.45] },
  { name: 'Door.001', depth: 1, pivot: [-0.43, 0.44, 0.225], size: [0.86, 0.74, 0.05] },
  { name: 'Drawer', depth: 1, pivot: [0, 0.06, -0.195], size: [0.87, 0.34, 0.42] },
];

describe('import wizard model (VTT-043)', () => {
  it('drafts a form from the file name and node names; the manifest passes the server schema', () => {
    const f = defaultForm('Gaveteiro Velho.glb', nodes, [0.90004, 1.2, 0.45]);
    expect(f).toMatchObject({ id: 'gaveteiro-velho', name: 'Gaveteiro Velho', category: 'furniture', dimensions: [0.9, 1.2, 0.45] });
    expect(f.parts.map((p) => [p.node, p.motion, p.container])).toEqual([['Door.001', 'hinge', false], ['Drawer', 'slide', true]]);
    f.author = 'Mestre';
    f.description = 'Range.';
    const m = buildManifest(f);
    expect(m.parts![0]!.openable).toEqual({ motion: 'hinge', axis: [0, 1, 0], openAmount: -1.92 });
    expect(m.parts![1]).toMatchObject({ container: { slots: ['inside'] }, openable: { motion: 'slide', axis: [0, 0, 1], openAmount: 0.3 } });
    expect(m.root).toEqual({ inspectable: { title: 'Gaveteiro Velho', description: 'Range.' } });
    expect(parseAssetManifest(m)).toMatchObject({ ok: true });
    expect(parseAssetManifest(buildManifest({ ...f, author: '' })).ok).toBe(false); // author required
  });

  it('slugs, guesses, hints units/axes and previews open transforms', () => {
    expect(slugify('Mesa de Jantar (Ç).glb')).toBe('mesa-de-jantar-c');
    expect(slugify('x')).toBe('asset-x');
    expect(guessPart('Tampa_Bau')).toMatchObject({ name: 'Tampa', motion: 'hinge', axis: 'x' });
    expect(guessPart('Body')).toBeNull();
    expect(sizeHints([90, 120, 45])[0]).toContain('centímetros');
    expect(sizeHints([0.9, 0.1, 1.9])[0]).toContain('Z para cima');
    expect(sizeHints([0.9, 1.2, 0.45])).toEqual([]);
    const p = { node: 'D', name: 'G', motion: 'slide' as const, axis: '-x' as const, amount: 0.25, container: false, locked: false };
    expect(openTransform(p)).toEqual({ translate: [-0.25, 0, 0] });
    expect(openTransform({ ...p, motion: 'hinge', axis: 'y', amount: 90 }).rotate!.angle).toBeCloseTo(Math.PI / 2);
  });
});
