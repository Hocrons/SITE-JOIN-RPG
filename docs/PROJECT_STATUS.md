# Project status

Updated: 2026-12-06 (-03), session 2
Current milestone: M3 — Core authoring (slices 1–2 done); M2 core done; M1 spike gate VTT-012 still awaiting owner's manual run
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
  move/rotate gizmos with grid snap (G/E), snapped floor-click placement, duplicate/delete, undo/redo (zustand + zundo), export/import JSON, publish (GM-only HTTP,
  409 on conflict with confirm-to-force). Players receive projected snapshots after publish.

Missing / prototype only:
- Auth is a dev stub (pick a user, no password) — never expose publicly. No campaigns/invites/lobby (VTT-050).
- Editor has no multi-select/grouping, structure builder, prefabs, hierarchy tree or floor/region editing yet (VTT-031..036).
- No optimistic preview (VTT-026b deferred). Event log shows only your own command results.
- Movement has no bounds/collision/floor change (VTT-028). No editor, asset import, fog brush yet.
- Real mouse interaction and real-GPU performance not verified by automation (VTT-012 manual).

## Active work
- Task: M3. VTT-030 v1, VTT-034 v1 DONE; VTT-031 partial (gizmos + snap done; multi-select/group pending). Next: VTT-032.
- Relevant files: packages/world-core/src/{editing,manifest}.ts, packages/protocol/src/scene-manifest.ts,
  apps/server/src/{server,room}.ts (manifest routes, publishState), apps/client/src/editor/*, docs/specs/EDITOR.md

## Recent verified changes
- See docs/CHANGELOG.md "M3 slice 1" and "M3 slice 2" (2026-12-06).

## Validation (2026-12-06, session 2)
- PASS: `pnpm test` → world-core 23, protocol 4, client 8, server 10. `pnpm typecheck`, `pnpm build` (bundle 1.36 MB, R-11).
- PASS: `tools/visual-check/gizmo-flow.mjs` 8/8 (real drags of translate arrow and rotate ring).
- PASS: `tools/visual-check/editor-flow.mjs` 8/8 (Firefox headless): edit X, Ctrl+Z/Ctrl+Shift+Z, Ctrl+D, publish,
  player B gets new snapshot without secrets (secrecy of publish also asserted in server tests).
- NOT RUN: manual checklist VTT-012; manual editor use with real mouse; Chromium.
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
2. Next: VTT-032 structure builder — write a short design note in EDITOR.md first (wall segments drawn on the grid,
   door/window openings, floor slabs per room/region, stairs), generating entities with existing `structure` roles so
   cutaway/projection keep working. Then VTT-036 (react-arborist hierarchy) and VTT-031b (multi-select/group).
3. Checks: `pnpm test && pnpm typecheck && pnpm build`; `pnpm dev` + `tools/visual-check/{editor,gizmo}-flow.mjs`.

## Deferred work
docs/BACKLOG.md: VTT-025b, VTT-026b, M7 section (VTT-080..092), Rejected (VTT-R01..R03).
