# Project status

Updated: 2026-12-06 (-03), end of session 1 (second increment)
Current milestone: M2 — Multiplayer slice (core done); M1 spike gate VTT-012 still awaiting owner's manual run
Repository state: local Git `main`, no remote. Last commit: see `git log -1` ("Add networked client session…"). Working tree clean after commit.

## Current product state

Works today:
- `packages/world-core`: model, 7 validated commands, per-viewer `projectWorld`, `diffProjections`/`applyDelta`, integrity validation, sample house.
- `packages/protocol`: wire protocol v1 with strict zod validation of client messages.
- `apps/server`: Fastify + ws; dev login; `SceneRoom` per scene (serialized commands, per-viewer deltas, presence,
  idempotent request IDs, rate limit); SQLite persistence (write-through + audit) with restart recovery.
- `apps/client`: networked by default (`?user=<id>` per tab), auto-reconnect + re-login, status/presence in header;
  `?local=1` offline demo. 3D spike features from M1 (camera, cutaway, floors, articulated cabinet, focus).

Missing / prototype only:
- Auth is a dev stub (pick a user, no password) — never expose publicly. No campaigns/invites/lobby (VTT-050).
- No optimistic preview (VTT-026b deferred). Event log shows only your own command results.
- Movement has no bounds/collision/floor change (VTT-028). No editor, asset import, fog brush yet.
- Real mouse interaction and real-GPU performance not verified by automation (VTT-012 manual).

## Active work
- Task: M2 wrap-up. VTT-020..027 DONE. Open in M2: VTT-028 (movement rules), VTT-029 (E2E suite), VTT-02A (server hardening).
- Relevant files: apps/server/src/*, apps/client/src/session/*, packages/protocol/src/index.ts, packages/world-core/src/delta.ts

## Recent verified changes
- See docs/CHANGELOG.md "M2 — 2026-12-06".

## Validation (2026-12-06)
- PASS: `pnpm test` → world-core 18, protocol 2, client 4, server 8 (server suite repeated 3× without flakes).
- PASS: `pnpm typecheck` (all 4 packages); `pnpm build` (client; bundle size warning, RISKS R-11).
- PASS (headless Firefox via `tools/visual-check/mp-*.mjs`): GM reveal reaches player B tab live (43→45 entities);
  player's GM command rejected; server killed+restarted → client Offline→Online, revision preserved, re-login;
  page opened with server down recovers once server starts (bug found and fixed this session).
- NOT RUN: manual checklist VTT-012 on owner hardware; Chromium; real-network latency; load with 6 players.
- BLOCKED: none.

## Important decisions and constraints
- ADR-0002 projection is the only path for world data to clients (snapshots and deltas).
- ADR-0006 Accepted: Fastify + ws, SQLite via node:sqlite behind `WorldRepository`, dev auth only with `VTT_DEV_AUTH=1`.
- Role always from server-side membership; hidden/missing targets → identical `NOT_FOUND`.

## Blockers / open questions
- Owner: run VTT-012 checklist (docs/TESTING.md) and report FPS/issues; confirm A-02 (group size) and A-03 (map layout non-confidential by default).
- Owner: tabletop React repository access when available (VTT-090).

## Next session
1. Record VTT-012 results if provided (ADR-0001 → Accepted or superseded).
2. Recommended next: start M3 core authoring with VTT-030 (editor command stack, undo/redo) + VTT-034 (scene manifest
   `scene.v1` schema/export/import). Write docs/specs/EDITOR.md first (currently a placeholder).
   Alternative quick wins before M3: VTT-028 (movement bounds/floor change) and VTT-02A (Origin allow-list, token expiry).
3. Checks: `pnpm test && pnpm typecheck && pnpm build`; multi-tab check via `pnpm dev` + tools/visual-check.

## Deferred work
docs/BACKLOG.md: VTT-025b, VTT-026b, M7 section (VTT-080..092), Rejected (VTT-R01..R03).
