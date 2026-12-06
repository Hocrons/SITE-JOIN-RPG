# EDITOR spec (M3)

Status: **v1 specified 2026-12-06** — slice 1 (VTT-030 + VTT-034) implemented; gizmos/builder/prefabs pending.

## Model: draft → publish

- The GM edits a **local draft** (full `WorldState`, GM-only data included) in the browser. Live play keeps using
  live commands (`WorldCommand`); editor operations never travel over the realtime socket.
- **Load**: `GET /api/scenes/:sceneId/manifest` (GM only) returns the `scene.v1` manifest + current revision.
- **Edit**: pure `EditOp`s from `world-core` (`applyEdit`) mutate the draft immutably; each op re-runs `validateWorld`
  and is rejected (draft unchanged) if it introduces integrity issues.
- **Undo/redo**: draft history via `zustand` + `zundo` (ADR-0007), limit 100 steps, local to the editor session.
  Undo history is not persisted; leaving the editor discards it.
- **Publish**: `PUT /api/scenes/:sceneId/manifest` `{ manifest, baseRevision, force? }` (GM only). Server parses and
  validates, replaces the state with `revision = current + 1`, persists, audits `publishScene`, and sends every
  connected viewer a fresh **projected** snapshot (ADR-0002). If `baseRevision` ≠ current revision (e.g. players
  opened a drawer meanwhile) → `409 CONFLICT` unless `force: true` (GM confirms overwrite).
- **Autosave (VTT-035)**: unpublished drafts are written to the GM's browser storage (`vtt.draft.v1.<scene>.<user>`,
  debounced); opening the editor offers recovery; publish or discard clears it. Contains GM secrets: GM device only.
- **Export/Import**: the draft can be downloaded/uploaded as a `scene.v1` JSON file. Import replaces the draft (undoable).
  Exported files contain GM secrets: UI warns before download.

## `scene.v1` manifest

```jsonc
{ "format": "scene.v1", "sceneId": "...", "name": "...", "settings": {...},
  "floors": [Floor], "regions": [Region], "entities": [Entity] }
```

- Same shapes as `world-core` model; `revision` is not part of the file. Arrays (not maps) for stable diffs.
- Parsing: strict zod schema in `@vtt/protocol` (`parseSceneManifest`) → `validateWorld` → `WorldState`.
  Errors are returned as a list `{ path, message }` (pt-BR message for UI). Limits: ≤ 5,000 entities, ≤ 2 MB body.
- Missing asset references (`visual.kind = 'asset'`) are allowed and rendered as placeholders (M4).
- JSON Schema for external tools/AI: generate from zod (`z.toJSONSchema`) when M4 needs it.

## Edit operations (v1)

| Op | Effect |
|---|---|
| `addEntity { entity }` | Insert; id must be new |
| `updateEntity { id, patch }` | Shallow patch of `name`, `transform`, `visual`, `components`, `gm`, `regionId`, `floorId`, `structure`, `kind` |
| `removeEntity { id }` | Removes entity + descendants; drops dangling `coveredBy` / `keyItemId` references |
| `duplicateEntity { id, newId }` | Copies entity subtree with ids `newId` / `newId--<childId>`, offset +0.5 m X (roots only) |
| `replaceWorld { state }` | Whole draft replacement (import) |
| `addRegion { region }` | New fog region on an existing floor; id must be new |
| `updateRegion { id, patch }` / `updateFloor { id, patch }` | Rename (region also `revealedTo`) |
| `addFloor { floor }` | New floor; id and index must be new (UI stacks it on top: elevation = top + height) |
| `removeFloor { id }` | Only the highest floor, never the last one; removes its entities and regions |
| `batch { ops }` | Applies ops in order as **one** undo step; all-or-nothing |

## UI (v1, pt-BR)

GM-only "Editor" toggle. Editor panel: Publicar, Desfazer (Ctrl+Z), Refazer (Ctrl+Shift+Z / Ctrl+Y), Exportar,
Importar, Sair. Inspector for selected entity: name, position X/Y/Z, rotation Y (degrees), hidden; Duplicar,
Excluir (Delete). Viewport shows the draft (GM projection). Status line shows draft vs published revision.

## Structure builder (VTT-032 v1)

Pure generators in `world-core/src/builders.ts` produce ordinary entities with existing `structure` roles, so
projection, fog and cutaway keep working unchanged. Each tool action becomes one `batch` (one undo step).

- **Parede**: click A then B on the active floor (grid snap). One `box` segment of length |AB|, thickness 0.15 m,
  height = floor height, `rotationY = -atan2(dz, dx)` (any angle). "Externa" sets `exteriorNormal` pointing away
  from the centroid of the floor's slabs (cutaway uses it); otherwise interior (two-sided cutaway).
- **Cômodo**: click two corners → floor slab (top at floor elevation) + region assignment: a chosen existing region
  of that floor or a new region **hidden from players** by default (secrecy-safe default; GM reveals in play).
- **Porta / Janela**: click a full-height wall segment → replaced by side pieces + lintel (door 0.9 × 2.1 m) or
  sill + lintel (window 1.0 m, 0.9–2.1 m), centered on the click (snapped). Rejected if it does not fit (0.1 m margins)
  or the segment is already a lintel/sill.
- Input: a transparent build plane at the active floor elevation receives clicks; a marker shows the pending point.
- **Escada** (VTT-032b): click foot A then direction B (≥ 1 m) → root `structure.role = 'stairs'` (no visual) + one
  box per step (riser ≈ 0.18 m, total rise = floor height, width 1 m); root takes the region under A.
- **Andares**: '+ Andar' stacks a floor; 'Remover andar mais alto' (confirm, undoable).
- **Multi-seleção** (VTT-031b): Shift+click toggles extra roots; the gizmo applies the primary's translation and
  rotation to all (rigid, about the primary); every moved root re-takes the region under it; Ctrl+D/Del on all; one
  undo step each. Inspector edits only the primary.
- Not in v1: wall joins/corners mitering, editing an existing opening, curved walls, walking stairs (VTT-028).

## Outliner (VTT-036 v1)

react-arborist tree: floors → root objects (sorted by name) → parts/contents; walls/slabs grouped in "Estrutura (N)".
Selection syncs with the viewport. Rename: F2/Enter (entities and floors, `updateFloor`); delete: Del/Backspace (one
`batch`). Region list below renames regions (`updateRegion`). No drag reparenting in v1.

## Prefabs (VTT-033 v1)

- `prefab.v1` = `{ id, name, version, entities }`, root first at origin; region/control/character links stripped;
  external `keyItemId` dropped. Stored per user on the server (`prefabs` table), GM-only routes, version +1 per save.
- Placing (tool "Colocar"): copies with ids `obj-…` / `obj-…--<localId>`; root gets `prefabRef {id, version}`
  (stripped from player projections). Instances are stamps: later prefab versions do not change them (VTT-033b).
- Secrecy rule (also for gizmo moves and floor-click placement): a moved/placed root takes the region of the floor
  slab under it (`regionAt`), so objects never keep a stale revealed region inside a hidden room.

- **Versions (VTT-033b)**: parts are stored by local id (`root--door` → `door`), so a placed copy can be saved back
  as **a new version of its prefab** (confirm on 'Salvar como prefab'). The panel then shows 'Atualizar cópias (N)':
  older copies are rebuilt from the new definition in one undo step (`replaceWorld`). Kept per copy: root transform,
  floor, name, region, GM data; per part with the same local id: open/locked state and GM data. Contents added after
  placement stay (moved to the root spot if their holder part was removed). Removed parts disappear and references
  to them are cleared.

## Lighting (VTT-037)

- Components `light { color, intensity 0–100, range ≤ 50 m, height ≤ 20 m, castShadow? }` and `switchable { on }`;
  a light shines when it has no switchable or the switch is on. Scene preset `settings.lighting`:
  `outdoor` (default, sun) · `indoor` (no sun) · `night` (dim moon).
- Live command `toggle { entityId, on }`: anyone who can see the lamp. Lamps in unrevealed rooms are never projected
  to players, so hidden rooms stay dark for them (secrecy via ADR-0002, not the renderer).
- Shadow budget: at most `MAX_SHADOW_LIGHTS` (2) lights cast shadows, active floor first; others still light.
  Point lights stay mounted with intensity 0 when off (no shader recompile on toggle).
- **Room mask (VTT-037b)**: lit materials are patched (`scene/room-mask.ts`, `onBeforeCompile` on three's
  `lights_fragment_begin`) so a root's light only reaches fragments inside the box of the floor slab it stands in
  (up to just under the next floor). No shadow maps needed to stop leaks through walls; lights outdoors or on
  parts are unmasked. A unit test fails if a three upgrade changes the patched chunk.
- `light.kind`: `point` (default) or `spot` (cone along the entity's local +Z, `angle` 5–80°, `pitch` below
  horizontal ±90°). `light.effect`: `steady` · `flicker` · `blink`, animated client-side (not synchronized).
- Editor: tool **Luz (6)** places a floor lamp in the room under the click; inspector edits light fields,
  interruptor, sombra, 'Adicionar/Remover luz'; toolbar 'Iluminação da cena'.

## Floors, regions and openings (VTT-038, VTT-032c)

- 'Pé-direito' of the active floor (`updateFloor { height }`, 2–20 m): every floor above shifts by the delta. Walls and
  stairs keep their own heights.
- Inspector 'Região': on a room floor it moves the room **and every root standing on it** to the chosen region
  (`assignRoomRegionOps`); 'Nova região' creates one hidden from players. Unused regions can be deleted
  (`removeRegion`, refused while anything uses them).
- Walls store logical `ends`; new wall ends within 0.2 m of an existing end snap onto it, and walls extend half a
  thickness past each end so corners close. `ends` follow transform edits.
- Each door/window cut tags its pieces with `opening.cut` (earlier cuts stacked in `prev`). 'Fechar abertura' on any
  piece merges the side pieces back, removes lintel/sill and returns the wall to its previous cut.
- In the editor, clicking a wall or stairs (outside build tools) selects it.

## Outliner drag and layers (VTT-036b)

- Drag in the outliner (`reparent` op): an **item** onto a container (first slot) or a character (inventory), or
  any non-structure object onto a floor row (loose, at its current world spot, region of the room under it).
  Structures and characters do not move in the hierarchy. Empty containers are drop targets.
- 'Camadas visíveis no editor': hide structure / furniture / items / characters in the editor view only.
- Docked/floating panels (dockview) were not adopted: the fixed side panels cover v1; revisit with M5 GM tools.

## JSON Schema (VTT-034)

`pnpm --filter @vtt/protocol schema` writes `docs/schemas/{scene,prefab}.v1.schema.json` from the zod schemas;
a server test fails when the committed copies drift.

## Later

Prefab thumbnails (with M4 asset thumbnails); prefab library shared across GMs (needs campaign ownership, VTT-050);
stair walking animation; curved walls; per-wall height edits when a floor height changes.
