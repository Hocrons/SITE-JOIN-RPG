# Project status

Updated: 2026-12-06 (-03), session 2
Current milestone: M3 — Core authoring (slices 1–5 done); M2 core done; M1 spike gate VTT-012 still awaiting owner's manual run
Repository state: local Git `main`, no remote. Last commit: see `git log -1` ("Add networked client session…"). Working tree clean after commit.

## Current product state

Works today:
- `packages/world-core`: model, 7 validated commands, per-viewer `projectWorld`, `diffProjections`/`applyDelta`, integrity validation, sample house.
- `packages/protocol`: wire protocol v1 with strict zod validation of client messages.
- `apps/server`: Fastify + ws; dev login; `SceneRoom` per scene (serialized commands, per-viewer deltas, presence,
  idempotent request IDs, rate limit); SQLite persistence (write-through + audit) with restart recovery.
- `apps/client`: networked by default (`?user=<id>` per tab), auto-reconnect + re-login, status/presence in header;
  `?local=1` offline demo. 3D spike features from M1 (camera, cutaway, floors, articulated cabinet, focus).

- Scene editor v1 (GM): "Editar cena" loads a draft (`scene.v1`), inspector (name/position/rotation Y/hidden),
  move/rotate gizmos with grid snap (G/E), structure builder (walls, rooms + regions, doors, windows; keys 1–4), scene outliner (react-arborist) with region rename, prefab library (save/place/delete,
  server-stored per GM; placed/moved objects take the room's region), snapped floor-click placement, duplicate/delete, undo/redo (zustand + zundo), export/import JSON, draft autosave + recovery, publish (GM-only HTTP,
  409 on conflict with confirm-to-force). Players receive projected snapshots after publish.

Missing / prototype only:
- Auth is a dev stub (pick a user, no password) — never expose publicly. No campaigns/invites/lobby (VTT-050).
- Editor has no multi-select/grouping, stairs/new-floor authoring, wall joins, prefabs, hierarchy tree or floor/region editing yet (VTT-031..036).
- No optimistic preview (VTT-026b deferred). Event log shows only your own command results.
- Movement has no bounds/collision/floor change (VTT-028). No editor, asset import, fog brush yet.
- Real mouse interaction and real-GPU performance not verified by automation (VTT-012 manual).

## Active work
- M4 asset pipeline IN PROGRESS. Done: asset.v1 + validation + library API + GLB rendering + reference cabinet +
  minimal import panel; scenario 4 PASS (e2e). Next: VTT-043 wizard (manifest-less import, preview, part editing).
- Relevant files: packages/world-core/src/assets.ts, packages/protocol/src/asset-manifest.ts,
  apps/server/src/{asset-inspect,server,repository}.ts, apps/client/src/{scene/AssetMesh,editor/AssetPanel}.tsx,
  docs/specs/ASSET_PIPELINE.md

## Recent verified changes
- See docs/CHANGELOG.md "M3 slice 1–5" (2026-12-06).

## Validation (2026-12-06, M4 slice 1)
- PASS: `pnpm test` → world-core 44, protocol 6, client 22, server 18. `pnpm typecheck`, `pnpm build` (dev hooks absent from dist).
- PASS: `pnpm e2e` 32/32 (16 specs × Firefox + Chromium), incl. scenarios 1/2/3/4/5 and server restart/late server.
- NOT RUN: manual checklist VTT-012; manual use with a real mouse; performance budget (VTT-061).
- BLOCKED: none.

## Important decisions and constraints
- ADR-0008 Accepted: keep our own app (no Foundry/other VTT base). ADR-0007 reuse-first.
- Editor = local draft + GM-only HTTP publish; editor ops never go through the realtime socket (EDITOR.md).
- ADR-0002 projection is the only path for world data to clients (snapshots and deltas).
- ADR-0006 Accepted: Fastify + ws, SQLite via node:sqlite behind `WorldRepository`, dev auth only with `VTT_DEV_AUTH=1`.
- Role always from server-side membership; hidden/missing targets → identical `NOT_FOUND`.

## Blockers / open questions
- Owner: run VTT-012 checklist (docs/TESTING.md) and report FPS/issues; confirm A-02 (group size) and A-03 (map layout non-confidential by default).
- Owner: tabletop React repository access when available (VTT-090).

## Next session
1. Record VTT-012 results if provided (ADR-0001 → Accepted or superseded).
2. M4 slice 2 = VTT-043 wizard: import a bare GLB (dry run returns nodes) and build the manifest in the UI
   (category, license, parts with motion/axis/amount, containers), 3D preview with part test-open, scale/axis hints.
3. Then VTT-044 CLI (`validate`/dry-run using the same checks), VTT-046 prompt/style guide, VTT-070 generator survey.
4. Checks: `pnpm test && pnpm typecheck && pnpm build && pnpm e2e` (e2e ports 8797/5183 + 8798/5184).

## Deferred work
docs/BACKLOG.md: VTT-025b, VTT-026b, M7 section (VTT-080..092), Rejected (VTT-R01..R03).
