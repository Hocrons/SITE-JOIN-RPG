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

## UI (v1, pt-BR)

GM-only "Editor" toggle. Editor panel: Publicar, Desfazer (Ctrl+Z), Refazer (Ctrl+Shift+Z / Ctrl+Y), Exportar,
Importar, Sair. Inspector for selected entity: name, position X/Y/Z, rotation Y (degrees), hidden; Duplicar,
Excluir (Delete). Viewport shows the draft (GM projection). Status line shows draft vs published revision.

## Later (not v1)

VTT-031 gizmos (drei TransformControls) + grid snap; VTT-032 structure builder; VTT-033 prefabs; VTT-035 autosave of
drafts; VTT-036 hierarchy tree (react-arborist) + dockview; floor/region editing ops.
