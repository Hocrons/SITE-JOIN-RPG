/**
 * Scene from a floor plan (skill "cenario-de-imagem"): reads a small plan JSON written from an image (meters, x to
 * the right, z down = top view) and builds a scene manifest with the editor's own builders, so walls block movement
 * and give cover, doors open and rooms start hidden. The output is imported in the editor ("Importar JSON") and
 * published by the GM.
 *
 *   pnpm --filter @vtt/server scene:plan <plan.json> <out.scene.json>
 *
 * A prop with `asset` (an asset package folder, relative to the plan) is placed as that asset's prefab, exactly as
 * the editor places an imported asset; tokens (characters/creatures) with `asset` keep their plan data and take the
 * model's look. The GM imports the whole folder in the editor ("Importar pasta do cenário"): every model is uploaded
 * and the scene is pointed at the versions the server returns (`assetVersion` only matters for "Importar JSON").
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { z } from 'zod';
import { applyEdit, instantiatePrefab, placeAssetsInScene, nextFloor, prefabFromAsset, regionAt, validateWorld, type PrefabV1, worldToManifest, type EditOp, type Entity, type Point2, type WorldState } from '@vtt/world-core';
import { parseSceneManifest } from '@vtt/protocol';
import { validateAssetDir } from '../src/asset-validate.js';
import { lampOp, mapPieceOp, openingOp, roomOp, stairsOp, wallOp, type IdFactory } from '../../client/src/editor/build-tools.js';

const n = z.number().finite();
const pt = z.tuple([n, n]);
const rect = z.tuple([n, n, n, n]);
const SIZE = z.enum(['minusculo', 'pequeno', 'medio', 'grande', 'enorme', 'colossal']);
/** Player characters, NPCs, animals, monsters: a token on the map (procedural miniature until a 3D model replaces it). */
const token = (hiddenByDefault: boolean) =>
  z
    .object({
      at: pt,
      name: z.string().min(1).max(200).optional(),
      size: SIZE.default('medio'),
      sense: z.enum(['normal', 'penumbra', 'escuro']).default('normal'),
      color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
      rotationDeg: n.default(0),
      hidden: z.boolean().default(hiddenByDefault),
      notes: z.string().max(2000).optional(),
      /** Asset package folder (asset.json + model.glb, category character/creature), relative to the plan file. */
      asset: z.string().min(1).optional(),
      assetVersion: z.number().int().positive().default(1),
    })
    .strict();

/** Miniature bounds per book size (footprint of table 7.1, a bit inside the squares). */
const TOKEN_SIZE: Record<z.infer<typeof SIZE>, [number, number]> = {
  minusculo: [0.25, 0.4],
  pequeno: [0.4, 1.0],
  medio: [0.5, 1.7],
  grande: [2.2, 3.0],
  enorme: [3.6, 5.0],
  colossal: [7.5, 10.0],
};

const n3 = z.tuple([n, n, n]);
/** An item kept inside a model (drawer, cabinet, shelf): hidden from players while its doors/drawer are closed. */
const content = z
  .object({
    /** Item asset package folder, relative to the plan file. */
    asset: z.string().min(1),
    assetVersion: z.number().int().positive().default(1),
    name: z.string().min(1).max(200).optional(),
    /** Part node that holds it (e.g. "Drawer_Top"); omitted = the model itself (shelf, inside the cabinet). */
    in: z.string().min(1).optional(),
    /** Position in the model's own frame, m: x right, y up from the floor, z toward the model's front. */
    at: n3,
    rotationDeg: n.default(0),
    /** Name other props use to point at this item as their key (`lock.key`). */
    id: z.string().regex(/^[a-z0-9-]{1,40}$/).optional(),
  })
  .strict();
const lock = z
  .object({
    /** Part node to lock (e.g. "Door"); omitted = the model itself. */
    part: z.string().min(1).optional(),
    /** `contents[].id` of the item that opens it, anywhere in the plan; omitted = no key (the GM unlocks it). */
    key: z.string().min(1).optional(),
  })
  .strict();

const planSchema = z
  .object({
    name: z.string().min(1).max(200),
    lighting: z.enum(['outdoor', 'indoor', 'night']).default('indoor'),
    structureConfidential: z.boolean().default(true),
    /** Move the drawing so the rooms/walls are centered on the origin (the camera starts there). */
    center: z.boolean().default(true),
    /**
     * Dress floors and walls with GLB models (texture, dirt, details): each piece of structure gets the asset
     * `<style>-piso-WxHxD` / `<style>-parede-WxHxD` (cm) from `dir` when it exists; the rules still come from the
     * structure piece. Missing ones are listed in `<saida>.surfaces.json` for the Blender step.
     */
    surfaces: z.object({ style: z.string().regex(/^[a-z0-9-]{2,30}$/), dir: z.string().min(1).default('assets') }).strict().optional(),
    floors: z
      .array(
        z
          .object({
            name: z.string().min(1).max(200),
            height: n.min(2.2).max(10).default(3),
            rooms: z.array(z.object({ name: z.string().min(1).max(200), rect, hidden: z.boolean().default(true) }).strict()).default([]),
            walls: z.array(z.object({ points: z.array(pt).min(2), closed: z.boolean().default(false), exterior: z.boolean().default(false) }).strict()).default([]),
            doors: z.array(pt).default([]),
            windows: z.array(pt).default([]),
            stairs: z.array(z.object({ from: pt, to: pt }).strict()).default([]),
            lights: z.array(pt).default([]),
            ceilingLights: z.array(pt).default([]),
            difficultTerrain: z.array(z.object({ rect }).strict()).default([]),
            props: z
              .array(
                z
                  .object({
                    name: z.string().min(1).max(200),
                    at: pt,
                    size: z.tuple([n.positive(), n.positive(), n.positive()]).optional(),
                    rotationDeg: n.default(0),
                    color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#5b4a3a'),
                    hidden: z.boolean().default(false),
                    /** Asset package folder (asset.json + model.glb), relative to the plan file. */
                    asset: z.string().min(1).optional(),
                    assetVersion: z.number().int().positive().default(1),
                    /** Items inside (asset props only). */
                    contents: z.array(content).max(64).default([]),
                    /** Start locked (asset props only). */
                    lock: lock.optional(),
                  })
                  .strict()
                  .refine((p) => p.size || p.asset, { message: 'informe "size" (caixa) ou "asset" (modelo 3D)' })
                  .refine((p) => p.asset || (!p.contents.length && !p.lock), { message: '"contents" e "lock" só valem para objetos com "asset"' }),
              )
              .default([]),
            characters: z.array(token(false)).default([]),
            creatures: z.array(token(true)).default([]),
          })
          .strict(),
      )
      .min(1)
      .max(16),
  })
  .strict();
export type ScenePlan = z.input<typeof planSchema>;

const r3 = (v: number) => Math.round(v * 1000) / 1000;

/** Builds the world; throws with a pt-BR message naming the plan item that failed. */
export function buildSceneFromPlan(input: unknown, sceneId = 'cena-importada', prefabs: ReadonlyMap<string, PrefabV1> = new Map()): WorldState {
  const plan = centered(planSchema.parse(input));
  let seq = 0;
  const ids: IdFactory = (prefix) => `${prefix}-${(++seq).toString(36)}`;
  let state: WorldState = {
    id: sceneId,
    revision: 1,
    floors: [{ id: 'floor-0', name: plan.floors[0]!.name, index: 0, elevation: 0, height: plan.floors[0]!.height }],
    entities: {},
    regions: {},
    settings: { structureConfidential: plan.structureConfidential, lighting: plan.lighting },
  };
  const apply = (op: EditOp | string, what: string) => {
    if (typeof op === 'string') throw new Error(`${what}: ${op}`);
    const r = applyEdit(state, op);
    if (!r.ok) throw new Error(`${what}: ${r.message}`);
    state = r.state;
  };

  const keys = new Map<string, string>(); // contents[].id -> item entity id
  const locks: { what: string; target: string; key?: string }[] = [];

  plan.floors.forEach((f, fi) => {
    if (fi > 0) {
      const floor = { ...nextFloor(state, `floor-${fi}`, f.height), name: f.name };
      apply({ type: 'addFloor', floor }, `Andar "${f.name}"`);
    }
    const floorId = state.floors[fi]!.id;
    for (const room of f.rooms) {
      const regionId = ids('r');
      apply({ type: 'addRegion', region: { id: regionId, floorId, name: room.name, revealedTo: room.hidden ? [] : 'all' } }, `Cômodo "${room.name}"`);
      const [x0, z0, x1, z1] = room.rect;
      apply(roomOp(state, floorId, [x0, z0], [x1, z1], regionId, ids), `Piso de "${room.name}"`);
    }
    for (const [wi, w] of f.walls.entries()) {
      const pts = w.closed ? [...w.points, w.points[0]!] : w.points;
      for (let i = 0; i + 1 < pts.length; i++) apply(wallOp(state, floorId, pts[i]!, pts[i + 1]!, w.exterior, ids), `Parede ${wi + 1}, trecho ${i + 1}`);
    }
    const cut = (p: Point2, kind: 'door' | 'window', what: string) => {
      const wall = wallAt(state, floorId, p);
      if (!wall) throw new Error(`${what} em [${p.join(', ')}]: nenhuma parede inteira a menos de 0,3 m.`);
      apply(openingOp(state, wall.id, p, kind, null, ids), what);
    };
    f.doors.forEach((p, i) => cut(p, 'door', `Porta ${i + 1}`));
    f.windows.forEach((p, i) => cut(p, 'window', `Janela ${i + 1}`));
    f.stairs.forEach((s, i) => apply(stairsOp(state, floorId, s.from, s.to, ids), `Escada ${i + 1}`));
    f.lights.forEach((p, i) => apply(lampOp(state, floorId, p, ids).op, `Luz ${i + 1}`));
    f.ceilingLights.forEach((p, i) => apply(lampOp(state, floorId, p, ids, { ceiling: true }).op, `Lâmpada de teto ${i + 1}`));
    f.difficultTerrain.forEach((t, i) => {
      const [x0, z0, x1, z1] = t.rect;
      const { op, id } = mapPieceOp(state, floorId, [(x0 + x1) / 2, (z0 + z1) / 2], 'terrain', ids);
      apply(op, `Terreno difícil ${i + 1}`);
      const e = state.entities[id]!;
      apply({ type: 'updateEntity', id, patch: { visual: { ...e.visual, size: [r3(Math.abs(x1 - x0)), 0.02, r3(Math.abs(z1 - z0))] } as Entity['visual'] } }, `Terreno difícil ${i + 1}`);
    });
    f.props.forEach((p, i) => {
      if (p.asset) {
        const prefab = prefabs.get(p.asset);
        if (!prefab) throw new Error(`Objeto "${p.name}": asset "${p.asset}" não foi carregado.`);
        const rootId = ids('asset');
        const regionId = regionAt(state, floorId, p.at);
        const entities = instantiatePrefab(prefab, { rootId, floorId, position: [p.at[0], 0, p.at[1]], ...(regionId ? { regionId } : {}) });
        const root = entities[0]!;
        root.name = p.name;
        root.transform.rotation = [0, r3((-p.rotationDeg * Math.PI) / 180), 0];
        root.gm = { ...root.gm, hidden: p.hidden };
        apply({ type: 'batch', ops: entities.map((entity) => ({ type: 'addEntity' as const, entity })) }, `Objeto "${p.name}"`);
        const partOf = (node: string | undefined, what: string) => {
          if (!node) return root;
          const part = entities.find((e) => e.parentId === root.id && e.visual?.kind === 'asset' && e.visual.node === node);
          if (!part) throw new Error(`${what}: "${p.name}" não tem a parte "${node}".`);
          return part;
        };
        p.contents.forEach((c, ci) => {
          const what = `Objeto "${p.name}", conteúdo ${ci + 1}`;
          const holder = partOf(c.in, what);
          const slot = holder.components.container?.slots[0];
          if (!slot) throw new Error(`${what}: "${holder.name}" não guarda objetos.`);
          const itemPrefab = prefabs.get(c.asset);
          if (!itemPrefab) throw new Error(`${what}: asset "${c.asset}" não foi carregado.`);
          const placed = instantiatePrefab(itemPrefab, { rootId: ids('item'), floorId, position: [0, 0, 0] });
          const item = placed[0]!;
          const pivot = holder === root ? [0, 0, 0] : holder.transform.position;
          item.parentId = holder.id;
          item.slot = slot;
          item.transform.position = [r3(c.at[0] - pivot[0]!), r3(c.at[1] - pivot[1]!), r3(c.at[2] - pivot[2]!)];
          item.transform.rotation = [0, r3((-c.rotationDeg * Math.PI) / 180), 0];
          if (c.name) item.name = c.name;
          if (c.id) {
            if (keys.has(c.id)) throw new Error(`${what}: id "${c.id}" repetido.`);
            keys.set(c.id, item.id);
          }
          apply({ type: 'batch', ops: placed.map((entity) => ({ type: 'addEntity' as const, entity })) }, what);
        });
        if (p.lock) {
          const target = partOf(p.lock.part, `Objeto "${p.name}", tranca`);
          locks.push({ what: `Objeto "${p.name}", tranca`, target: target.id, ...(p.lock.key ? { key: p.lock.key } : {}) });
        }
        return;
      }
      const { op, id } = mapPieceOp(state, floorId, p.at, 'terrain', ids); // reuse region lookup, then turn into a prop
      apply(op, `Objeto "${p.name}"`);
      const { terrain: _t, ...components } = state.entities[id]!.components;
      apply(
        {
          type: 'updateEntity',
          id,
          patch: {
            name: p.name,
            components,
            visual: { kind: 'procedural', shape: 'box', size: p.size!, color: p.color },
            transform: { position: [p.at[0], 0, p.at[1]], rotation: [0, r3((-p.rotationDeg * Math.PI) / 180), 0], scale: [1, 1, 1] },
            gm: { hidden: p.hidden },
          },
        },
        `Objeto "${p.name}"`,
      );
    });
    const piece = (list: Array<z.output<ReturnType<typeof token>>>, kind: 'character' | 'creature', label: string) =>
      list.forEach((c, i) => {
        const what = `${label} ${i + 1}${c.name ? ` ("${c.name}")` : ''}`;
        const { op, id } = mapPieceOp(state, floorId, c.at, kind, ids);
        apply(op, what);
        const e = state.entities[id]!;
        const [w, h] = TOKEN_SIZE[c.size];
        const height = kind === 'creature' && c.size === 'medio' ? 2.1 : h;
        const visual = e.visual?.kind === 'procedural' ? { ...e.visual, size: [w, height, w] as [number, number, number], ...(c.color ? { color: c.color } : {}) } : e.visual!;
        apply(
          {
            type: 'updateEntity',
            id,
            patch: {
              ...(c.name ? { name: c.name } : {}),
              visual,
              transform: { ...e.transform, rotation: [0, r3((-c.rotationDeg * Math.PI) / 180), 0] },
              components: { ...e.components, creature: { size: c.size, ...(c.sense !== 'normal' ? { sense: c.sense } : {}) } },
              gm: { ...e.gm, hidden: c.hidden, ...(c.notes ? { notes: c.notes } : {}) },
            },
          },
          what,
        );
        if (c.asset) {
          // the placeholder decided name, facing, size, senses and secrecy; the model replaces only the look
          const prefab = prefabs.get(c.asset);
          if (!prefab) throw new Error(`${what}: asset "${c.asset}" não foi carregado.`);
          state = placeAssetsInScene(state, [{ entityId: id, assetId: c.asset }], { [c.asset]: prefab }).state;
        }
      });
    piece(f.characters, 'character', 'Personagem');
    piece(f.creatures, 'creature', 'Criatura');
  });

  for (const l of locks) {
    const keyItemId = l.key ? keys.get(l.key) : undefined;
    if (l.key && !keyItemId) throw new Error(`${l.what}: nenhum conteúdo com id "${l.key}".`);
    const e = state.entities[l.target]!;
    const lockable = { ...e.components.lockable, locked: true, ...(keyItemId ? { keyItemId } : {}) };
    apply({ type: 'updateEntity', id: e.id, patch: { components: { ...e.components, lockable } } }, l.what);
  }

  const issues = validateWorld(state);
  if (issues.length) throw new Error(`Cena inválida: ${issues.slice(0, 5).map((i) => i.message).join(' · ')}`);
  return state;
}

type Plan = z.output<typeof planSchema>;

/** Shifts every coordinate so the rooms' and walls' bounding box is centered on the origin (rounded to 0.25 m). */
function centered(plan: Plan): Plan {
  if (!plan.center) return plan;
  const xs: number[] = [];
  const zs: number[] = [];
  for (const f of plan.floors) {
    for (const r of f.rooms) xs.push(r.rect[0], r.rect[2]), zs.push(r.rect[1], r.rect[3]);
    for (const w of f.walls) for (const p of w.points) xs.push(p[0]), zs.push(p[1]);
  }
  if (!xs.length) return plan;
  const q = (v: number) => Math.round(v * 4) / 4;
  const dx = -q((Math.min(...xs) + Math.max(...xs)) / 2);
  const dz = -q((Math.min(...zs) + Math.max(...zs)) / 2);
  const P = (p: [number, number]): [number, number] => [r3(p[0] + dx), r3(p[1] + dz)];
  const R = (r: [number, number, number, number]): [number, number, number, number] => [r3(r[0] + dx), r3(r[1] + dz), r3(r[2] + dx), r3(r[3] + dz)];
  return {
    ...plan,
    floors: plan.floors.map((f) => ({
      ...f,
      rooms: f.rooms.map((r) => ({ ...r, rect: R(r.rect) })),
      walls: f.walls.map((w) => ({ ...w, points: w.points.map(P) })),
      doors: f.doors.map(P),
      windows: f.windows.map(P),
      stairs: f.stairs.map((s) => ({ from: P(s.from), to: P(s.to) })),
      lights: f.lights.map(P),
      ceilingLights: f.ceilingLights.map(P),
      difficultTerrain: f.difficultTerrain.map((t) => ({ rect: R(t.rect) })),
      props: f.props.map((p) => ({ ...p, at: P(p.at) })),
      characters: f.characters.map((c) => ({ ...c, at: P(c.at) })),
      creatures: f.creatures.map((c) => ({ ...c, at: P(c.at) })),
    })),
  };
}

/** Full-height wall piece whose segment passes within 0.3 m of `p`, with room for a 0.9 m opening. */
function wallAt(state: WorldState, floorId: string, p: Point2): Entity | undefined {
  const height = state.floors.find((f) => f.id === floorId)!.height;
  let best: { e: Entity; d: number } | undefined;
  for (const e of Object.values(state.entities)) {
    const v = e.visual;
    if (e.floorId !== floorId || e.structure?.role !== 'wall' || v?.kind !== 'procedural') continue;
    if (e.transform.position[1] > 0.01 || Math.abs(v.size[1] - height) > 0.01) continue;
    const a = -e.transform.rotation[1];
    const dx = p[0] - e.transform.position[0];
    const dz = p[1] - e.transform.position[2];
    const along = dx * Math.cos(a) + dz * Math.sin(a);
    const across = Math.abs(-dx * Math.sin(a) + dz * Math.cos(a));
    if (across > 0.3 || Math.abs(along) > v.size[0] / 2 - 0.5) continue;
    if (!best || across < best.d) best = { e, d: across };
  }
  return best?.e;
}

/** Loads every asset folder the plan references (validated like an upload) as the prefab the editor would place. */
async function loadPrefabs(plan: unknown, planDir: string): Promise<Map<string, PrefabV1>> {
  const out = new Map<string, PrefabV1>();
  const parsed = planSchema.safeParse(plan);
  if (!parsed.success) return out; // buildSceneFromPlan reports the schema errors
  const contents = parsed.data.floors.flatMap((f) => f.props.flatMap((p) => p.contents));
  for (const p of [...parsed.data.floors.flatMap((f) => [...f.props, ...f.characters, ...f.creatures]), ...contents]) {
    if (!p.asset || out.has(p.asset)) continue;
    const r = await validateAssetDir(resolve(planDir, p.asset));
    if (!r.ok) throw new Error(`Asset "${p.asset}" inválido: ${r.errors.join(' · ')}`);
    out.set(p.asset, prefabFromAsset(r.manifest, p.assetVersion, r.report));
  }
  return out;
}

export interface SurfaceSpec {
  id: string;
  kind: 'parede' | 'piso';
  /** Size of the structure piece (m), glTF order: [length/width, height, thickness/depth]. */
  size: [number, number, number];
  exterior: boolean;
  room?: string;
  entities: string[];
  ready: boolean;
}

/**
 * Swaps the look of every root wall/floor piece for its surface asset when `available(id)`; returns the full list
 * so the missing ones can be modelled. The structure role, size and transform stay, so movement, cover, cutaway
 * and secrecy are unchanged (editing openings in a dressed wall is not supported: regenerate instead).
 */
export function dressSurfaces(state: WorldState, style: string, available: (id: string) => boolean): { state: WorldState; specs: SurfaceSpec[] } {
  const cm = (n: number) => Math.round(n * 100);
  const specs = new Map<string, SurfaceSpec>();
  const entities = { ...state.entities };
  for (const e of Object.values(state.entities)) {
    const role = e.structure?.role;
    const v = e.visual;
    if ((role !== 'wall' && role !== 'floor') || e.parentId !== null || v?.kind !== 'procedural') continue;
    const kind = role === 'wall' ? 'parede' : 'piso';
    const id = `${style}-${kind}-${v.size.map(cm).join('x')}`;
    const spec = specs.get(id) ?? { id, kind, size: [...v.size], exterior: !!e.structure?.exteriorNormal, entities: [], ready: available(id), ...(e.regionId && state.regions[e.regionId] ? { room: state.regions[e.regionId]!.name } : {}) };
    spec.entities.push(e.id);
    specs.set(id, spec);
    if (spec.ready) entities[e.id] = { ...e, visual: { kind: 'asset', assetId: id, version: 1, size: [...v.size] } };
  }
  return { state: { ...state, entities }, specs: [...specs.values()] };
}

async function main(): Promise<void> {
  const [planPath, outPath] = process.argv.slice(2);
  if (!planPath || !outPath) {
    console.error('Uso: pnpm --filter @vtt/server scene:plan <planta.json> <saida.scene.json>');
    process.exit(2);
  }
  let state: WorldState;
  try {
    const input: unknown = JSON.parse(readFileSync(planPath, 'utf8'));
    state = buildSceneFromPlan(input, undefined, await loadPrefabs(input, dirname(resolve(planPath))));
  } catch (e) {
    const msg = e instanceof z.ZodError ? e.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n') : (e as Error).message;
    console.error(`ERRO na planta:\n${msg}`);
    process.exit(1);
  }
  const plan = JSON.parse(readFileSync(planPath, 'utf8')) as { name: string };
  const surf = planSchema.parse(plan).surfaces;
  let surfaceNote = '';
  if (surf) {
    const dir = resolve(dirname(resolve(planPath)), surf.dir);
    const dressed = dressSurfaces(state, surf.style, (id) => existsSync(resolve(dir, id, 'asset.json')));
    state = dressed.state;
    const listPath = outPath.replace(/(\.scene)?\.json$/i, '') + '.surfaces.json';
    writeFileSync(listPath, JSON.stringify(dressed.specs, null, 2));
    const missing = dressed.specs.filter((s) => !s.ready).length;
    surfaceNote = `\npisos/paredes com modelo: ${dressed.specs.length - missing} de ${dressed.specs.length}` + (missing ? ` (faltam ${missing}: lista em ${listPath})` : '');
    const issues = validateWorld(state);
    if (issues.length) {
      console.error(`ERRO: cena inválida depois de vestir pisos/paredes: ${issues.slice(0, 5).map((i) => i.message).join(' · ')}`);
      process.exit(1);
    }
  }
  const manifest = worldToManifest(state, plan.name);
  const check = parseSceneManifest(manifest);
  if (!check.ok) {
    console.error(`ERRO: o manifesto gerado não passou na validação:\n${check.issues.map((i) => `${i.path} ${i.message}`).join('\n')}`);
    process.exit(1);
  }
  writeFileSync(outPath, JSON.stringify(manifest, null, 2));
  const all = Object.values(state.entities);
  const count = (pred: (e: Entity) => boolean) => all.filter(pred).length;
  const xs = all.map((e) => e.transform.position[0]);
  const zs = all.map((e) => e.transform.position[2]);
  console.log(
    `OK: ${outPath}\n` +
      `andares ${state.floors.length} · cômodos ${Object.keys(state.regions).length} · paredes ${count((e) => e.structure?.role === 'wall')} · ` +
      `recortes de porta/janela ${new Set(all.map((e) => e.structure?.opening?.cut).filter(Boolean)).size} · entidades ${all.length}\n` +
      `área aproximada: x ${Math.min(...xs).toFixed(1)}..${Math.max(...xs).toFixed(1)} m · z ${Math.min(...zs).toFixed(1)}..${Math.max(...zs).toFixed(1)} m` +
      surfaceNote,
  );
}

if (process.argv[1] && /scene-from-plan\.ts$/.test(process.argv[1])) void main();
