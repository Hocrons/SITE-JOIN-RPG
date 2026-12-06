// Builds the reference GLB assets (VTT-045) procedurally: own work, CC0. Deterministic output.
// Run: pnpm --filter @vtt/server assets:reference
import { mkdirSync, writeFileSync } from 'node:fs';
import { Document, NodeIO, type Material, type Node } from '@gltf-transform/core';

type V3 = [number, number, number];

/** Appends an axis-aligned box (min corner + size) to position/normal/index arrays. */
function addBox(p: number[], n: number[], idx: number[], [x, y, z]: V3, [w, h, d]: V3): void {
  const faces: [V3, V3[]][] = [
    [[1, 0, 0], [[x + w, y, z + d], [x + w, y, z], [x + w, y + h, z], [x + w, y + h, z + d]]],
    [[-1, 0, 0], [[x, y, z], [x, y, z + d], [x, y + h, z + d], [x, y + h, z]]],
    [[0, 1, 0], [[x, y + h, z + d], [x + w, y + h, z + d], [x + w, y + h, z], [x, y + h, z]]],
    [[0, -1, 0], [[x, y, z], [x + w, y, z], [x + w, y, z + d], [x, y, z + d]]],
    [[0, 0, 1], [[x, y, z + d], [x + w, y, z + d], [x + w, y + h, z + d], [x, y + h, z + d]]],
    [[0, 0, -1], [[x + w, y, z], [x, y, z], [x, y + h, z], [x + w, y + h, z]]],
  ];
  for (const [normal, quad] of faces) {
    const base = p.length / 3;
    for (const v of quad) p.push(...v), n.push(...normal);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

function meshNode(doc: Document, name: string, translation: V3, parts: { mat: Material; boxes: [V3, V3][] }[]): Node {
  const buffer = doc.getRoot().listBuffers()[0]!;
  const mesh = doc.createMesh(name);
  for (const { mat, boxes } of parts) {
    const p: number[] = [];
    const n: number[] = [];
    const idx: number[] = [];
    for (const [min, size] of boxes) addBox(p, n, idx, min, size);
    const acc = (type: 'VEC3' | 'SCALAR', arr: Float32Array | Uint16Array) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer);
    mesh.addPrimitive(
      doc
        .createPrimitive()
        .setAttribute('POSITION', acc('VEC3', new Float32Array(p)))
        .setAttribute('NORMAL', acc('VEC3', new Float32Array(n)))
        .setIndices(acc('SCALAR', new Uint16Array(idx)))
        .setMaterial(mat),
    );
  }
  return doc.createNode(name).setTranslation(translation).setMesh(mesh);
}

async function gaveteiro(out: string): Promise<void> {
  const doc = new Document();
  doc.createBuffer();
  const wood = doc.createMaterial('Madeira').setBaseColorFactor([0.24, 0.13, 0.07, 1]).setRoughnessFactor(0.85);
  const brass = doc.createMaterial('Latão').setBaseColorFactor([0.62, 0.48, 0.2, 1]).setMetallicFactor(0.8).setRoughnessFactor(0.4);
  const W = 0.9, H = 1.2, D = 0.45, T = 0.02;
  const x0 = -W / 2, z0 = -D / 2;
  // Carcass: open front, divider at 0.42 m between the drawer bay (below) and the door bay (above).
  const body = meshNode(doc, 'Body', [0, 0, 0], [
    {
      mat: wood,
      boxes: [
        [[x0, 0, z0], [T, H, D]], // left side
        [[W / 2 - T, 0, z0], [T, H, D]], // right side
        [[x0, H - T, z0], [W, T, D]], // top
        [[x0 + T, 0, z0], [W - 2 * T, 0.05, D]], // plinth/bottom
        [[x0 + T, 0.42, z0], [W - 2 * T, T, D - T]], // divider
        [[x0 + T, 0.78, z0], [W - 2 * T, T, D - 0.04]], // inner shelf
        [[x0 + T, 0, z0], [W - 2 * T, H - T, T]], // back
      ],
    },
  ]);
  // Door: pivot on the left hinge line at the front; swings outwards with a negative Y rotation.
  const doorW = W - 2 * T, doorH = H - T - 0.44;
  const door = meshNode(doc, 'Door', [x0 + T, 0.44, D / 2], [
    { mat: wood, boxes: [[[0, 0, 0], [doorW, doorH, T]]] },
    { mat: brass, boxes: [[[doorW - 0.07, doorH / 2 - 0.06, T], [0.02, 0.12, 0.025]]] },
  ]);
  // Drawer: pivot at its closed position (bottom center); slides along +Z. Open top tray so contents show.
  const dw = W - 2 * T - 0.01, dd = D - T - 0.03, dh = 0.3;
  const drawer = meshNode(doc, 'Drawer', [0, 0.06, z0 + T + 0.01], [
    {
      mat: wood,
      boxes: [
        [[-dw / 2, 0, 0], [dw, 0.012, dd]], // bottom
        [[-dw / 2, 0, 0], [T, dh * 0.8, dd]],
        [[dw / 2 - T, 0, 0], [T, dh * 0.8, dd]],
        [[-dw / 2, 0, 0], [dw, dh * 0.8, T]], // back
        [[-dw / 2 - 0.004, 0, dd], [dw + 0.008, dh + 0.04, T]], // front panel
      ],
    },
    { mat: brass, boxes: [[[-0.07, dh * 0.55, dd + T], [0.14, 0.025, 0.025]]] },
  ]);
  const root = doc.createNode('Gaveteiro').addChild(body).addChild(door).addChild(drawer);
  doc.createScene('Scene').addChild(root);
  doc.getRoot().getAsset().generator = 'Ordem VTT reference builder (VTT-045)';
  writeFileSync(out, await new NodeIO().writeBinary(doc));
}

function newDoc(): { doc: Document; wood: Material; brass: Material } {
  const doc = new Document();
  doc.createBuffer();
  doc.getRoot().getAsset().generator = 'Ordem VTT reference builder (VTT-045)';
  const wood = doc.createMaterial('Madeira').setBaseColorFactor([0.24, 0.13, 0.07, 1]).setRoughnessFactor(0.85);
  const brass = doc.createMaterial('Latão').setBaseColorFactor([0.62, 0.48, 0.2, 1]).setMetallicFactor(0.8).setRoughnessFactor(0.4);
  return { doc, wood, brass };
}

async function save(doc: Document, root: Node, out: string): Promise<void> {
  doc.createScene('Scene').addChild(root);
  // Shared helper materials a model does not use would show up in the report.
  for (const m of doc.getRoot().listMaterials()) if (m.listParents().every((p) => p === doc.getRoot())) m.dispose();
  writeFileSync(out, await new NodeIO().writeBinary(doc));
}

/** Chest 0.9 × 0.55 × 0.5 m: open box body + lid hinged on the back top edge (axis X, opens upwards). */
async function bau(out: string): Promise<void> {
  const { doc, wood, brass } = newDoc();
  const W = 0.9, H = 0.45, D = 0.5, T = 0.03, LH = 0.1;
  const x0 = -W / 2, z0 = -D / 2;
  const body = meshNode(doc, 'Body', [0, 0, 0], [
    {
      mat: wood,
      boxes: [
        [[x0, 0, z0], [W, T, D]],
        [[x0, 0, z0], [T, H, D]],
        [[W / 2 - T, 0, z0], [T, H, D]],
        [[x0, 0, z0], [W, H, T]],
        [[x0, 0, D / 2 - T], [W, H, T]],
      ],
    },
    { mat: brass, boxes: [[[-0.04, H - 0.08, D / 2], [0.08, 0.06, 0.015]]] },
  ]);
  // Lid: pivot on the back top edge; geometry extends towards +Z (front).
  const lid = meshNode(doc, 'Lid', [0, H, z0], [
    { mat: wood, boxes: [[[x0, 0, 0], [W, LH, D]]] },
    { mat: brass, boxes: [[[x0 + 0.04, 0.02, -0.01], [W - 0.08, 0.03, 0.01]]] },
  ]);
  await save(doc, doc.createNode('Bau').addChild(body).addChild(lid), out);
}

/** Dining table 1.4 × 0.76 × 0.8 m, static (no parts). */
async function mesa(out: string): Promise<void> {
  const { doc, wood } = newDoc();
  const W = 1.4, H = 0.76, D = 0.8, L = 0.06, TOP = 0.04;
  const legs: [V3, V3][] = [
    [[-W / 2 + 0.05, 0, -D / 2 + 0.05], [L, H - TOP, L]],
    [[W / 2 - 0.05 - L, 0, -D / 2 + 0.05], [L, H - TOP, L]],
    [[-W / 2 + 0.05, 0, D / 2 - 0.05 - L], [L, H - TOP, L]],
    [[W / 2 - 0.05 - L, 0, D / 2 - 0.05 - L], [L, H - TOP, L]],
  ];
  const table = meshNode(doc, 'Mesa', [0, 0, 0], [{ mat: wood, boxes: [[[-W / 2, H - TOP, -D / 2], [W, TOP, D]], ...legs] }]);
  await save(doc, table, out);
}

/** Interior door with frame, 1.0 × 2.1 × 0.12 m; the leaf hinges on the left and swings towards +Z. */
async function porta(out: string): Promise<void> {
  const { doc, wood, brass } = newDoc();
  const FW = 1.0, FH = 2.1, FD = 0.12, F = 0.06, LT = 0.04;
  const frame = meshNode(doc, 'Frame', [0, 0, 0], [
    {
      mat: wood,
      boxes: [
        [[-FW / 2, 0, -FD / 2], [F, FH, FD]],
        [[FW / 2 - F, 0, -FD / 2], [F, FH, FD]],
        [[-FW / 2, FH - F, -FD / 2], [FW, F, FD]],
      ],
    },
  ]);
  const lw = FW - 2 * F - 0.01, lh = FH - F - 0.01;
  const leaf = meshNode(doc, 'Door', [-FW / 2 + F + 0.005, 0, -LT / 2], [
    { mat: wood, boxes: [[[0, 0, 0], [lw, lh, LT]]] },
    { mat: brass, boxes: [[[lw - 0.1, 1.0, LT], [0.07, 0.03, 0.04]]] },
  ]);
  await save(doc, doc.createNode('Porta').addChild(frame).addChild(leaf), out);
}

/** Small notebook (collectible item), 0.15 × 0.025 × 0.21 m. */
async function caderno(out: string): Promise<void> {
  const { doc } = newDoc();
  const cover = doc.createMaterial('Capa').setBaseColorFactor([0.35, 0.08, 0.07, 1]).setRoughnessFactor(0.9);
  const paper = doc.createMaterial('Papel').setBaseColorFactor([0.85, 0.8, 0.66, 1]).setRoughnessFactor(0.95);
  const book = meshNode(doc, 'Caderno', [0, 0, 0], [
    { mat: cover, boxes: [[[-0.075, 0, -0.105], [0.15, 0.004, 0.21]], [[-0.075, 0.021, -0.105], [0.15, 0.004, 0.21]], [[-0.075, 0, -0.105], [0.006, 0.025, 0.21]]] },
    { mat: paper, boxes: [[[-0.069, 0.004, -0.1], [0.14, 0.017, 0.2]]] },
  ]);
  await save(doc, book, out);
}

const builders: Record<string, (out: string) => Promise<void>> = {
  'gaveteiro-antigo': gaveteiro,
  'bau-antigo': bau,
  'mesa-de-jantar': mesa,
  'porta-de-madeira': porta,
  'caderno-de-notas': caderno,
};
for (const [id, build] of Object.entries(builders)) {
  const dir = new URL(`../../../assets/reference/${id}/`, import.meta.url);
  mkdirSync(dir, { recursive: true });
  await build(new URL('model.glb', dir).pathname);
  console.log(`assets/reference/${id}/model.glb`);
}
