# Backlog

Statuses: TODO · IN_PROGRESS · BLOCKED · DONE · DEFERRED · REJECTED. Keep IDs stable.
Format: `ID | status | milestone | priority | deps` then acceptance criteria (AC), refs, evidence.
Tasks listed without an explicit status are **TODO**.

## M0 — Bootstrap

- **VTT-001** Persistent project memory (CLAUDE.md, status, roadmap, backlog, ADRs, specs) — DONE · M0 · P0
  - AC: files from brief structure exist; R1–R11 mapped (ROADMAP coverage table). Evidence: commit "Bootstrap project docs".
- **VTT-002** Monorepo scaffold (pnpm, TS strict, vitest, Vite client) — DONE · M0 · P0
  - AC: `pnpm install`, `pnpm typecheck`, `pnpm test`, `pnpm build` succeed. Evidence: 2026-12-06 runs PASS (20 tests).

## M1 — Risk spike

- **VTT-010** world-core model, commands and projection — DONE · M1 · P0 · deps VTT-002
  - Evidence: `packages/world-core/src/world-core.test.ts` 16 PASS (incl. payload-leak and double-collect).
  - Known limits: no proximity/reach checks for interactions; `move` has no collision/floor-bounds validation (→ VTT-028/054).
  - AC: model types; commands open/close/collect/move/setHidden/revealRegion/setLocked with validation;
    `projectWorld` hides GM-hidden, unrevealed-region and closed-container contents and strips `gm`; unit tests incl. double-collect.
  - Refs: `packages/world-core`, `docs/specs/VISIBILITY.md`.
- **VTT-011** Client spike: two-floor house, Sims camera, cutaways, articulated cabinet/drawer — IN_PROGRESS · M1 · P0 · deps VTT-010
  - Done: all AC features implemented; headless screenshots verify rendering, cutaway, articulation, per-viewer filtering.
  - Remaining: real mouse picking/orbit/drag NOT verified (automation used the dev hook) → covered by VTT-012 manual run.
  - AC: orbit/pan/zoom + presets (top/iso/perspective) with smooth transition; floor selector hides upper floors;
    roof toggle; auto wall cutaway facing camera; cabinet door hinge + drawer slide animate; item inside drawer moves
    with it and is a separate entity; click to open/close/collect; viewer switch (GM / Jogador A / Jogador B) renders projected state only.
- **VTT-012** Spike gate review — M1 · P0 · deps VTT-011
  - AC: manual checklist in `docs/TESTING.md` executed on owner hardware (FPS observed, interactions OK); ADR-0001 status updated.

## M2 — Multiplayer slice

- **VTT-020** Finalize ADR-0006 (server runtime/persistence) — DONE · P0. Evidence: ADR-0006 Accepted 2026-12-06.
- **VTT-021** `packages/protocol` zod schemas v1 + tests — DONE · P0. Evidence: `packages/protocol/src/protocol.test.ts` 2 PASS (malformed/unknown/non-finite/extra-key rejection).
- **VTT-022** Server: Fastify + ws gateway, `SceneRoom`, per-scene serialized commands — DONE · P0. Files: `apps/server/src/{server,room}.ts`.
- **VTT-023** Per-viewer deltas (diff of projections) — DONE · P0. Evidence: `packages/world-core/src/delta.test.ts` (reveal + re-hide removal).
- **VTT-024** Dev auth stub + server-side membership roles — DONE · P0 (dev only; `VTT_DEV_AUTH=1`). Real auth → VTT-050.
- **VTT-025** Persistence: `WorldRepository` + SQLite (`node:sqlite`), write-through, audit log, restart recovery — DONE · P0. Evidence: server test "restart preserves state"; manual E2E restart.
- **VTT-025b** PostgreSQL adapter — DEFERRED: only when hosted multi-campaign deployment needs it (ADR-0006).
- **VTT-026** Client network session: snapshot/deltas, ack/error log, auto-reconnect + re-login, presence — DONE · P0. Evidence: `tools/visual-check/mp-*.mjs` runs 2026-12-06.
- **VTT-026b** Optimistic local preview with reconcile — DEFERRED: discrete commands ack in ms locally; revisit if remote latency hurts UX (VTT-061).
- **VTT-027** Automated multiplayer tests at WS level: scenarios 1, 2, 3, 6, reconnect, persistence, authz, idempotency, rate limit — DONE · P0. Evidence: `apps/server/src/server.test.ts` 8 PASS ×3 runs.
- **VTT-028** Character movement rules — DONE (v1) · P1. Spec: docs/specs/MOVEMENT.md. Players: destination on known (visible) floor, 0.25 m clearance from walls, straight path not crossing walls (lintels pass), region follows the token; `useStairs` command (reach 1.5 m, landing validated, inventory follows), click a step in play mode, view follows. GM places freely. Evidence: `world-core/src/movement.test.ts` 3 PASS, server ws test (stairs hide A from B), `e2e/tests/movement.spec.ts` PASS 2026-12-06. Not in v1: pathfinding, furniture/door-leaf collision, speed limits (tabletop engine).
- **VTT-029** Browser E2E suite with `@playwright/test` (Apache-2.0, 1.65), Firefox — DONE (v1) · P1. `pnpm e2e` starts its own server (:8797, fresh SQLite in `e2e/.tmp/`) + client (:5183); dev-only `POST /api/dev/reset` restores the sample scene before each test. 9 specs: multiplayer reveal/authz (scenario 3), editor edit/undo/redo/duplicate/publish, lazy outliner + autosave, gizmo translate/rotate drags, builder room/wall/door, floors + stairs, multi-select, outliner + prefab secrecy, scenario 5. Evidence: 9/9 PASS 2026-12-06 (twice; builder spec 3× stable). Remaining: port spike/server-restart puppeteer flows (scenarios 1/2 restart, late server) and Chromium project.
- **VTT-02A** Server hardening: `@fastify/helmet` + `@fastify/rate-limit`, WS Origin allow-list, dev-token expiry, idle room unloading, audit retention — P1 (feeds VTT-060).

- **VTT-02B** Adopt Biome for lint/format (TS 7-safe) — P2 · reuse: @biomejs/biome

## M3 — Core authoring (R6)

- **VTT-030** Editor command stack (undo/redo) separate from live commands — DONE (v1) · P0 · reuse: zustand + zundo. Evidence: `world-core/src/editing.test.ts` 4 PASS, `apps/client/src/editor/editor-store.test.ts` 2 PASS, `tools/visual-check/editor-flow.mjs` 8/8 PASS 2026-12-06. Ops: add/update/remove/duplicate/replaceWorld; draft→publish model (docs/specs/EDITOR.md).
- **VTT-031** Placement gizmos, grid snapping, multi-select, duplicate, group — DONE (v1) · P0 · reuse: drei TransformControls. Translate (X/Z) and rotate (Y) gizmos, snap 0.25 m / 15°, one undo step per drag, G/E tools, floor-click placement, duplicate; VTT-031b multi-select: Shift+click toggles extra roots (highlighted), gizmo moves/rotates the whole selection rigidly around the primary (each member re-takes the region under it), Ctrl+D / Del act on all — one undo step each. Evidence: `editor/group.test.ts` 2 PASS, `e2e/tests/{gizmo,multiselect}.spec.ts` PASS 2026-12-06. Not in v1: persistent named groups, box/marquee select, multi-select in the outliner.
- **VTT-032** Floors/rooms/walls/doors/windows/stairs builder (modular pieces) — DONE (v1) · P0. Wall (any angle, exterior/interior), room slab + region (new = hidden), door/window openings; VTT-032b: '+ Andar' (stacked floor, ops `addFloor`), 'Remover andar mais alto' (op `removeFloor`, cascades its entities/regions, undoable), Escada tool (5): straight stairs A→B rising the floor height, one child per step (~0.18 m riser), root takes the room region. Evidence: `world-core/src/builders.test.ts` 5 PASS, `editor/build-tools.test.ts` 3 PASS, `e2e/tests/builder.spec.ts` 2 PASS. Remaining → VTT-032c (P2): wall corner joins, editing/removing openings, stair walking between floors (VTT-028), renaming new floors' default region.
- **VTT-033** Prefabs: definition vs defaults vs instance overrides, version policy — DONE (v1) · P0. Extract/instantiate (local part ids, refs remapped, `prefabRef` stripped for players), per-user server library `GET/PUT/DELETE /api/prefabs` (GM-only, versioned), editor 'Salvar como prefab' + panel + Colocar. VTT-033b: saving a placed copy offers 'nova versão' of its prefab; panel 'Atualizar cópias (N)' rebuilds older copies (keeps root transform/name/region/GM data, parts' open/locked/GM state, foreign contents; one undo step). Evidence: `prefabs.test.ts` 3 PASS, `e2e/tests/{outliner-prefab,prefab-update}.spec.ts` PASS 2026-12-06. Remaining (P2): thumbnails, library shared across users.
- **VTT-034** Scene manifest `scene.v1` schema, export/import, validation errors, placeholders for missing assets — DONE (v1) · P0. Evidence: `protocol` parseSceneManifest tests 2 PASS; server GM-only GET/PUT `/api/scenes/:id/manifest` tests 2 PASS (404 uniform, 409 conflict/force, filtered snapshots). Remaining: asset placeholders render (M4), JSON Schema export via `z.toJSONSchema`.
- **VTT-035** Autosave + recovery — DONE (v1) · P1. Unpublished drafts saved (debounced 0.8 s) to the GM's browser storage per scene+user; recover prompt on opening the editor; cleared on publish/discard. Evidence: `editor/autosave.test.ts` 2 PASS, `tools/visual-check/autosave-flow.mjs` 5/5 PASS.
- **VTT-036** Scene hierarchy panel, inspector, layers — PARTIAL (v1) · P0 · reuse: react-arborist (adopted). Done: outliner floors → objects → parts/contents, structure grouped, select sync, rename (F2/Enter, incl. floors), delete (Del/Backspace), region list rename. Evidence: `editor/scene-tree.test.ts`, outliner-prefab-flow 9/9. Remaining → VTT-036b (P2): dockview layout, layers/visibility toggles, drag reparenting. Known: first click after scrolling an unfocused tree lands on the wrong row (react-arborist scrolls to focused node on focus).
- **VTT-038** Editor UX — P1. Done: duplicate beside original; part click selects root; gizmo lifted to the object's top via a pivot (max 2.5 m) so it is not buried under large objects (`e2e/tests/gizmo.spec.ts` drags the lifted handles). Fixed 2026-12-06: autosave cleared the local draft only 0.8 s after publish, so a reload right after publishing offered a stale draft (now cleared at once; pending drafts flushed on `pagehide`; `autosave.test.ts`). Remaining: region editing ops (assign/re-split), floor height/elevation editing.
- **VTT-039** Lazy-load editor code — DONE · P1. Outliner (react-arborist, 106 kB) is a separate chunk loaded only in the editor; main 1.38 MB (three/R3F dominate, R-11). Small editor panels stay in main to avoid a Suspense delay on first selection (measured ~1 s in headless).
- **VTT-037** Lighting authoring (indoor/outdoor, limited shadow lights) — P1

## M4 — Asset pipeline (R7)

- **VTT-040** `asset.v1` manifest + validation (paths, sizes, budgets, licenses) — P0 · reuse: gltf-validator, glTF-Transform
- **VTT-042** GLB loader with articulated-node mapping (hinge/slide pivots, compartments, anchors) — P0
- **VTT-043** Import wizard UI (preview, scale, axes, nodes, behaviors, collision, warnings) — P0
- **VTT-044** CLI validator + Blender conversion script (dry-run, non-destructive) — P1 · reuse: @gltf-transform/cli, Blender bpy
- **VTT-045** Reference assets incl. working cabinet GLB — P0 · reuse: Kenney/Quaternius/Poly Haven CC0 (verify each)
- **VTT-046** AI asset prompt/style guide (static prop, hinged cabinet, humanoid, creature, modular wall, scene layout) — P1
- **VTT-070** Verify current external generators (Meshy, Tripo, others): formats, licenses, costs from official sources — P1

## M5 — Private playable MVP

- **VTT-041** Fog brush/shape tools mapped to regions/cells (R4) — P0
- **VTT-050** Auth, campaigns, memberships, invitations, lobby, scene switching — P0 · reuse: better-auth or tabletop app identity (decide after VTT-090); drizzle/kysely
- **VTT-051** GM live tools: spawn/move NPCs/creatures, lock/unlock, lighting changes, pause/resume, confirm risky edits — P0
- **VTT-052** Preview-as-player (uses projection) — P0
- **VTT-053** Player HUD, contextual interactions, inventory, clue/document viewer — P0
- **VTT-054** Movement: grid/free, click-to-move, distance measurement, floor change — P1
- **VTT-055** TabletopPort v1 + mock adapter + contract tests (link character, turn update, check request) — P0 (R11)
- **VTT-056** Simple ambience: GM-controlled music/sfx, mist — P2
- **VTT-057** Deployment docs + Docker compose for private hosting (no provisioning) — P1
- **VTT-058** Extract embeddable `packages/viewport` React package — P1 (R11)

## M6 — Hardening

- **VTT-060** Threat model review + security tests (fog leakage, authz, uploads, rate limits) — P0
- **VTT-061** Benchmark representative multi-floor scene (FPS, load, memory, network) on documented hardware — P0 · reuse: r3f-perf, three-mesh-bvh, drei Instances/Detailed
- **VTT-062** Accessibility pass (focus, contrast, reduced motion, shortcuts help) — P1
- **VTT-063** Backup/restore and crash recovery drill — P1 · reuse: Litestream (verify) for SQLite → S3

## M7 — Post-MVP / deferred

- **VTT-080** Skeletal rigs, animation clips, equipment sockets — DEFERRED (revisit after MVP playtests)
- **VTT-081** Dynamic FOV / wall occlusion / light-based visibility, exploration history — DEFERRED
- **VTT-082** Advanced FX: rain, smoke, particles, flashlights, spatial audio — DEFERRED
- **VTT-083** NavMesh pathfinding and collisions — DEFERRED (only if movement playtests demand)
- **VTT-084** First-person mode evaluation — DEFERRED (brief: future only)
- **VTT-085** i18n beyond pt-BR — DEFERRED (UI strings centralized meanwhile)
- **VTT-090** Tabletop app discovery (repo, backend, auth, schemas) — BLOCKED: needs owner-provided repository access
- **VTT-091** Real TabletopPort adapter + E2E integrated scenario 8 — BLOCKED by VTT-090
- **VTT-092** Licensing/IP review for public distribution (Ordem Paranormal trademarks) — DEFERRED until public release planning

## Rejected

- **VTT-R01** Built-in rules engine/character sheets/dice/initiative — REJECTED (owned by tabletop app; R10/R11)
- **VTT-R02** User-supplied executable scripts in assets/behaviors — REJECTED (security; declarative components instead)
- **VTT-R03** Native AI generation inside the product — REJECTED for MVP (brief: external tools)
