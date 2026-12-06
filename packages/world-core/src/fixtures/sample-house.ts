import { buildStairs } from '../builders.js';
import type { Components, Entity, EntityKind, FloorId, GmData, ProceduralVisual, Region, Vec3, WorldState } from '../model.js';

/**
 * Deterministic two-floor sample house used by the M1 spike and tests.
 * Procedural visuals are bottom-anchored: the mesh's base sits at the entity origin (+ optional offset).
 * All content is original placeholder material.
 */

export const SAMPLE_USERS = {
  gm: 'gm-1',
  playerA: 'player-a',
  playerB: 'player-b',
} as const;

const WALL_T = 0.15;
const DOOR_H = 2.1;

interface EntityInit {
  id: string;
  kind: EntityKind;
  name: string;
  floorId: FloorId;
  parentId?: string | null;
  slot?: string;
  position?: Vec3;
  rotationY?: number;
  visual?: ProceduralVisual;
  components?: Components;
  regionId?: string;
  gm?: Partial<GmData>;
  structure?: Entity['structure'];
  controlledBy?: string[];
  externalCharacterRef?: Entity['externalCharacterRef'];
}

function entity(init: EntityInit): Entity {
  const e: Entity = {
    id: init.id,
    kind: init.kind,
    name: init.name,
    floorId: init.floorId,
    parentId: init.parentId ?? null,
    transform: { position: init.position ?? [0, 0, 0], rotation: [0, init.rotationY ?? 0, 0], scale: [1, 1, 1] },
    components: init.components ?? {},
    gm: { hidden: false, ...init.gm },
  };
  if (init.slot !== undefined) e.slot = init.slot;
  if (init.visual) e.visual = init.visual;
  if (init.regionId) e.regionId = init.regionId;
  if (init.structure) e.structure = init.structure;
  if (init.controlledBy) e.controlledBy = init.controlledBy;
  if (init.externalCharacterRef) e.externalCharacterRef = init.externalCharacterRef;
  return e;
}

function box(size: Vec3, color: string, offset?: Vec3): ProceduralVisual {
  return offset ? { kind: 'procedural', shape: 'box', size, color, offset } : { kind: 'procedural', shape: 'box', size, color };
}

interface WallOpts {
  height: number;
  gaps?: Array<[number, number]>; // distances along the wall from `a`
  exteriorNormal?: Vec3;
  regionId?: string;
  color?: string;
}

/** Axis-aligned wall from a to b (XZ), split around door gaps with lintels above. */
function wall(idPrefix: string, floorId: FloorId, a: [number, number], b: [number, number], opts: WallOpts): Entity[] {
  const alongX = a[1] === b[1];
  const length = alongX ? Math.abs(b[0] - a[0]) : Math.abs(b[1] - a[1]);
  const dir = alongX ? Math.sign(b[0] - a[0]) : Math.sign(b[1] - a[1]);
  const color = opts.color ?? (opts.exteriorNormal ? '#6b625a' : '#8a8178');
  const pieces: Array<{ from: number; to: number; y: number; h: number }> = [];
  let cursor = 0;
  for (const [g0, g1] of [...(opts.gaps ?? [])].sort((x, y) => x[0] - y[0])) {
    if (g0 > cursor) pieces.push({ from: cursor, to: g0, y: 0, h: opts.height });
    pieces.push({ from: g0, to: g1, y: DOOR_H, h: opts.height - DOOR_H });
    cursor = g1;
  }
  if (cursor < length) pieces.push({ from: cursor, to: length, y: 0, h: opts.height });

  return pieces.map((p, i) => {
    const mid = (p.from + p.to) / 2;
    const len = p.to - p.from;
    const x = alongX ? a[0] + dir * mid : a[0];
    const z = alongX ? a[1] : a[1] + dir * mid;
    const init: EntityInit = {
      id: `${idPrefix}-${i}`,
      kind: 'structure',
      name: 'Parede',
      floorId,
      position: [x, p.y, z],
      rotationY: alongX ? 0 : Math.PI / 2,
      visual: box([len, p.h, WALL_T], color),
      structure: opts.exteriorNormal ? { role: 'wall', exteriorNormal: opts.exteriorNormal } : { role: 'wall' },
    };
    if (opts.regionId) init.regionId = opts.regionId;
    return entity(init);
  });
}

function floorSlab(id: string, floorId: FloorId, x0: number, x1: number, z0: number, z1: number, color: string, regionId?: string): Entity {
  const init: EntityInit = {
    id,
    kind: 'structure',
    name: 'Piso',
    floorId,
    position: [(x0 + x1) / 2, -0.1, (z0 + z1) / 2],
    visual: box([x1 - x0, 0.1, z1 - z0], color),
    structure: { role: 'floor' },
  };
  if (regionId) init.regionId = regionId;
  return entity(init);
}

function sampleStairs(floorId: FloorId, rise: number): Entity[] {
  const parts = buildStairs('stairs', floorId, [-4.4, -0.6], [-4.4, -3.6], rise, 'r-sala');
  if (typeof parts === 'string') throw new Error(parts);
  return parts;
}

function lamp(id: string, floorId: FloorId, position: Vec3, regionId: string, range: number, castShadow = false, effect?: 'flicker' | 'blink'): Entity {
  return entity({
    id,
    kind: 'prop',
    name: 'Luminária',
    floorId,
    position,
    regionId,
    visual: { kind: 'procedural', shape: 'lamp', size: [0.35, 1.7, 0.35], color: '#3a332b' },
    components: {
      light: { color: '#ffb36b', intensity: 6, range, height: 1.65, ...(castShadow ? { castShadow } : {}), ...(effect ? { effect } : {}) },
      switchable: { on: true },
    },
  });
}

export function createSampleHouse(): WorldState {
  const F0 = 'floor-0';
  const F1 = 'floor-1';
  const H0 = 3;
  const H1 = 2.8;

  const regions: Region[] = [
    { id: 'r-sala', floorId: F0, name: 'Sala de estar', revealedTo: 'all' },
    { id: 'r-escritorio', floorId: F0, name: 'Escritório', revealedTo: 'all' },
    { id: 'r-cozinha', floorId: F0, name: 'Cozinha', revealedTo: [] },
    { id: 'r-corredor', floorId: F1, name: 'Corredor superior', revealedTo: [SAMPLE_USERS.playerA] },
    { id: 'r-quarto', floorId: F1, name: 'Quarto trancado', revealedTo: [] },
  ];

  const list: Entity[] = [
    // Ground floor structure
    floorSlab('slab-sala', F0, -5, 0, -4, 4, '#4a3f35', 'r-sala'),
    floorSlab('slab-escritorio', F0, 0, 5, -4, 0, '#3d342c', 'r-escritorio'),
    floorSlab('slab-cozinha', F0, 0, 5, 0, 4, '#5a5a52', 'r-cozinha'),
    ...wall('w0-north', F0, [-5, -4], [5, -4], { height: H0, exteriorNormal: [0, 0, -1] }),
    ...wall('w0-south', F0, [-5, 4], [5, 4], { height: H0, exteriorNormal: [0, 0, 1], gaps: [[2, 3.2]] }),
    ...wall('w0-west', F0, [-5, -4], [-5, 4], { height: H0, exteriorNormal: [-1, 0, 0] }),
    ...wall('w0-east', F0, [5, -4], [5, 4], { height: H0, exteriorNormal: [1, 0, 0] }),
    ...wall('w0-mid', F0, [0, -4], [0, 4], { height: H0, gaps: [[1.5, 2.5], [5.5, 6.5]] }),
    ...wall('w0-kitchen', F0, [0, 0], [5, 0], { height: H0 }),
    // Stairs: foot near the living-room middle, climbing north to the upper corridor (VTT-028).
    ...sampleStairs(F0, H0),

    // Lamps (VTT-037): switchable point lights; secrecy follows their room like any entity.
    lamp('lamp-sala', F0, [-1, 0, -3.4], 'r-sala', 9, true),
    lamp('lamp-escritorio', F0, [4.5, 0, -0.5], 'r-escritorio', 7, false, 'flicker'),
    lamp('lamp-cozinha', F0, [0.6, 0, 3.5], 'r-cozinha', 7),
    lamp('lamp-corredor', F1, [-2.5, 0, 3.4], 'r-corredor', 8, false, 'blink'),
    lamp('lamp-quarto', F1, [4.5, 0, 3.4], 'r-quarto', 6),

    // Upper floor structure
    floorSlab('slab-corredor', F1, -5, 0, -4, 4, '#3f362e', 'r-corredor'),
    floorSlab('slab-quarto', F1, 0, 5, -4, 4, '#433a31', 'r-quarto'),
    ...wall('w1-north', F1, [-5, -4], [5, -4], { height: H1, exteriorNormal: [0, 0, -1] }),
    ...wall('w1-south', F1, [-5, 4], [5, 4], { height: H1, exteriorNormal: [0, 0, 1] }),
    ...wall('w1-west', F1, [-5, -4], [-5, 4], { height: H1, exteriorNormal: [-1, 0, 0] }),
    ...wall('w1-east', F1, [5, -4], [5, 4], { height: H1, exteriorNormal: [1, 0, 0] }),
    ...wall('w1-mid', F1, [0, -4], [0, 4], { height: H1, gaps: [[3.5, 4.5]] }),
    entity({
      id: 'roof',
      kind: 'structure',
      name: 'Telhado',
      floorId: F1,
      position: [0, H1, 0],
      visual: box([10.6, 0.2, 8.6], '#2e2a28'),
      structure: { role: 'roof' },
    }),

    // Living room props
    entity({ id: 'table-sala', kind: 'prop', name: 'Mesa de centro', floorId: F0, position: [-2.5, 0, 0], visual: box([1.2, 0.45, 0.7], '#5c3d24'), regionId: 'r-sala' }),

    // Study: cabinet with hinged door (shelf compartment) and lockable sliding drawer
    entity({
      id: 'cabinet-1',
      kind: 'prop',
      name: 'Armário antigo',
      floorId: F0,
      position: [3.5, 0, -3.6],
      visual: { kind: 'procedural', shape: 'openBox', size: [1, 1.8, 0.45], color: '#4b3221' },
      components: {
        container: { slots: ['shelf'], coveredBy: ['cabinet-1-door'] },
        inspectable: { title: 'Armário antigo', description: 'Madeira escura, cheiro de mofo. Uma gaveta embaixo, uma porta em cima.' },
      },
      regionId: 'r-escritorio',
    }),
    entity({
      id: 'cabinet-1-shelf',
      kind: 'prop',
      name: 'Prateleira',
      floorId: F0,
      parentId: 'cabinet-1',
      position: [0, 0.37, 0],
      visual: box([0.94, 0.02, 0.42], '#3e2a1c'),
    }),
    entity({
      id: 'cabinet-1-door',
      kind: 'prop',
      name: 'Porta do armário',
      floorId: F0,
      parentId: 'cabinet-1',
      position: [-0.5, 0.38, 0.225],
      visual: box([1, 1.42, 0.025], '#5a3c27', [0.5, 0, 0.0125]),
      components: { openable: { motion: 'hinge', axis: [0, 1, 0], openAmount: -1.9, isOpen: false } },
    }),
    entity({
      id: 'cabinet-1-drawer',
      kind: 'prop',
      name: 'Gaveta',
      floorId: F0,
      parentId: 'cabinet-1',
      position: [0, 0.04, 0.01],
      visual: { kind: 'procedural', shape: 'drawer', size: [0.92, 0.3, 0.42], color: '#5a3c27' },
      components: {
        openable: { motion: 'slide', axis: [0, 0, 1], openAmount: 0.36, isOpen: false },
        lockable: { locked: true, keyItemId: 'item-key' },
        container: { slots: ['inside'] },
      },
    }),
    entity({
      id: 'item-key',
      kind: 'item',
      name: 'Chave pequena',
      floorId: F0,
      parentId: 'cabinet-1',
      slot: 'shelf',
      position: [0.25, 0.39, 0.02],
      visual: { kind: 'procedural', shape: 'key', size: [0.09, 0.015, 0.03], color: '#b08d3c' },
      components: { collectible: {}, inspectable: { title: 'Chave pequena', description: 'Latão gasto. Parece de uma gaveta.' } },
    }),
    entity({
      id: 'item-diary',
      kind: 'item',
      name: 'Diário',
      floorId: F0,
      parentId: 'cabinet-1',
      slot: 'shelf',
      position: [-0.2, 0.39, -0.05],
      visual: box([0.16, 0.04, 0.22], '#7a1f1f'),
      components: { collectible: {}, inspectable: { title: 'Diário', description: 'Páginas coladas por algo seco.' } },
      gm: { hidden: true, notes: 'Só revelar após teste de Investigação.' },
    }),
    entity({
      id: 'item-letter',
      kind: 'item',
      name: 'Carta manchada',
      floorId: F0,
      parentId: 'cabinet-1-drawer',
      slot: 'inside',
      position: [0, 0.035, 0], // rests on the drawer's 3 cm bottom panel
      visual: { kind: 'procedural', shape: 'paper', size: [0.21, 0.004, 0.297], color: '#d8cfb4' },
      components: {
        collectible: {},
        inspectable: { title: 'Carta manchada', description: '"Não abra o quarto de cima depois da meia-noite."' },
      },
    }),
    entity({ id: 'desk', kind: 'prop', name: 'Escrivaninha', floorId: F0, position: [1.6, 0, -3.3], visual: box([1.4, 0.75, 0.7], '#4e3524'), regionId: 'r-escritorio' }),

    // Kitchen (hidden region)
    entity({ id: 'counter', kind: 'prop', name: 'Balcão', floorId: F0, position: [3.5, 0, 3.5], visual: box([2.5, 0.9, 0.6], '#6d6d66'), regionId: 'r-cozinha' }),
    entity({
      id: 'item-photo',
      kind: 'item',
      name: 'Fotografia rasgada',
      floorId: F0,
      position: [2.4, 0, 1.8],
      visual: { kind: 'procedural', shape: 'paper', size: [0.15, 0.004, 0.1], color: '#c9c3b0' },
      components: { collectible: {}, inspectable: { title: 'Fotografia rasgada', description: 'Uma família sorrindo; um rosto foi arranhado.' } },
      regionId: 'r-cozinha',
    }),

    // Upper floor
    entity({ id: 'bed', kind: 'prop', name: 'Cama', floorId: F1, position: [3.2, 0, -2.5], visual: box([1.5, 0.5, 2.1], '#3b3f4a'), regionId: 'r-quarto' }),
    entity({
      id: 'creature-1',
      kind: 'character',
      name: 'Sombra',
      floorId: F1,
      position: [2.2, 0, 1.5],
      visual: { kind: 'procedural', shape: 'creature', size: [0.7, 2.1, 0.7], color: '#120d12' },
      regionId: 'r-quarto',
      gm: { hidden: true, notes: 'Ataca se a luz apagar.' },
    }),

    // Player characters
    entity({
      id: 'pc-a',
      kind: 'character',
      name: 'Agente Ana',
      floorId: F0,
      position: [-3, 0, 1.2],
      visual: { kind: 'procedural', shape: 'miniature', size: [0.5, 1.7, 0.5], color: '#3f6e8c' },
      components: { container: { slots: ['inventory'], private: true }, movable: {} },
      regionId: 'r-sala',
      controlledBy: [SAMPLE_USERS.playerA],
      externalCharacterRef: { system: 'tabletop-mock', id: 'sheet-001' },
    }),
    entity({
      id: 'pc-b',
      kind: 'character',
      name: 'Agente Bruno',
      floorId: F0,
      position: [-1.8, 0, 2.4],
      visual: { kind: 'procedural', shape: 'miniature', size: [0.5, 1.8, 0.5], color: '#8c5a3f' },
      components: { container: { slots: ['inventory'], private: true }, movable: {} },
      regionId: 'r-sala',
      controlledBy: [SAMPLE_USERS.playerB],
      externalCharacterRef: { system: 'tabletop-mock', id: 'sheet-002' },
    }),
  ];

  return {
    id: 'scene-sample-house',
    revision: 1,
    floors: [
      { id: F0, name: 'Térreo', index: 0, elevation: 0, height: H0 },
      { id: F1, name: 'Andar superior', index: 1, elevation: H0, height: H1 },
    ],
    entities: Object.fromEntries(list.map((e) => [e.id, e])),
    regions: Object.fromEntries(regions.map((r) => [r.id, r])),
    settings: { structureConfidential: false },
  };
}
