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
- **VTT-029** Browser E2E suite with `@playwright/test` (Apache-2.0) — DONE · P1. `pnpm e2e`: Firefox + Chromium (real GPU via ANGLE/GL flags), own server :8797 + client :5183, dev-only `POST /api/dev/reset` (sample scene + empty sample prefab libraries). 15 specs incl. scenarios 1/2/3/5, server restart + late server (own server :8798 / client :5184), editor, gizmo, builder, lights, movement, prefabs. Evidence: 30/30 PASS 2026-12-06. All puppeteer flows ported; `tools/visual-check/` removed. Known: simulated HTML5 drag in react-arborist does not track the cursor (outliner drop rules unit-tested instead).
- **VTT-02A** Server hardening: `@fastify/helmet` + `@fastify/rate-limit`, WS Origin allow-list, dev-token expiry, idle room unloading, audit retention — P1 (feeds VTT-060).

- **VTT-02B** Adopt Biome for lint/format (TS 7-safe) — P2 · reuse: @biomejs/biome

## M3 — Core authoring (R6)

- **VTT-030** Editor command stack (undo/redo) separate from live commands — DONE (v1) · P0 · reuse: zustand + zundo. Evidence: `world-core/src/editing.test.ts` 4 PASS, `apps/client/src/editor/editor-store.test.ts` 2 PASS, `tools/visual-check/editor-flow.mjs` 8/8 PASS 2026-12-06. Ops: add/update/remove/duplicate/replaceWorld; draft→publish model (docs/specs/EDITOR.md).
- **VTT-031** Placement gizmos, grid snapping, multi-select, duplicate, group — DONE (v1) · P0 · reuse: drei TransformControls. Translate (X/Z) and rotate (Y) gizmos, snap 0.25 m / 15°, one undo step per drag, G/E tools, floor-click placement, duplicate; VTT-031b multi-select: Shift+click toggles extra roots (highlighted), gizmo moves/rotates the whole selection rigidly around the primary (each member re-takes the region under it), Ctrl+D / Del act on all — one undo step each. Evidence: `editor/group.test.ts` 2 PASS, `e2e/tests/{gizmo,multiselect}.spec.ts` PASS 2026-12-06. Not in v1: persistent named groups, box/marquee select, multi-select in the outliner.
- **VTT-032** Floors/rooms/walls/doors/windows/stairs builder — DONE · P0. Wall, room + region, door/window, stairs, add/remove floor (VTT-032b); VTT-032c: wall `ends` + corner snap/join, 'Fechar abertura' (stacked cuts), walls/stairs clickable in the editor. Evidence: `builders.test.ts` 9 PASS, `build-tools.test.ts` 4 PASS, `e2e/tests/{builder,editor-structure}.spec.ts` PASS. Not planned: curved walls, mitered corners.
- **VTT-033** Prefabs: definition, instances, versions — DONE · P0. Library per GM, place, save copy as new version, 'Atualizar cópias' with override policy (VTT-033b). Evidence: `prefabs.test.ts` 3 PASS, e2e outliner-prefab + prefab-update. Thumbnails DONE in M4 (viewport capture; copied from assets). Moved out: library shared across GMs → after campaign ownership (VTT-050).
- **VTT-034** Scene manifest `scene.v1` schema, export/import, validation — DONE · P0. Plus JSON Schema export (`docs/schemas/*.schema.json`, drift test in server). Moved out: render placeholders for missing assets → M4 (assets do not exist yet).
- **VTT-035** Autosave + recovery — DONE (v1) · P1. Unpublished drafts saved (debounced 0.8 s) to the GM's browser storage per scene+user; recover prompt on opening the editor; cleared on publish/discard. Evidence: `editor/autosave.test.ts` 2 PASS, `tools/visual-check/autosave-flow.mjs` 5/5 PASS.
- **VTT-036** Scene hierarchy panel, inspector, layers — DONE · P0 · reuse: react-arborist. Outliner select/rename/delete, regions list (rename, delete unused); VTT-036b: drag to reparent (`reparent` op; items into containers/inventories, objects out to a floor), editor layers (structure/furniture/items/characters). Evidence: `editing.test.ts` reparent, `scene-tree.test.ts` drop rules, `e2e/tests/editor-structure.spec.ts` (layers). dockview not adopted (decision in ADR-0007). NOT RUN: drag gesture with a real mouse.
- **VTT-038** Editor UX — DONE · P1. Duplicate beside original, part click selects root, lifted gizmo, autosave stale-draft fix, floor height (floors above shift), room region re-assignment with contents, 'Nova região' hidden, delete unused regions. Evidence: `builders.test.ts`, `autosave.test.ts`, `e2e/tests/editor-structure.spec.ts`.
- **VTT-039** Lazy-load editor code — DONE · P1. Outliner (react-arborist, 106 kB) is a separate chunk loaded only in the editor; main 1.38 MB (three/R3F dominate, R-11). Small editor panels stay in main to avoid a Suspense delay on first selection (measured ~1 s in headless).
- **VTT-037** Lighting authoring — DONE · P1. `light`/`switchable` components, `toggle` command (players, visibility-checked), scene presets outdoor/indoor/night, shadow budget 2, Luz tool + inspector; sample lamps replace hard-coded viewport lights. Evidence: world-core lights tests 2 PASS, `scene/lighting.test.ts`, `e2e/tests/lighting.spec.ts` (hidden lamp never reaches B) PASS. VTT-037b: per-room light mask (no leaks through walls without shadows), spot lights, flicker/blink effects; evidence `scene/room-mask.test.ts`, `scene/LightNode.test.ts`, lighting.spec (spot/effect edit reaches players), night screenshots checked. NOT RUN: real-mouse/visual check by the owner.

## M4 — Asset pipeline (R7)

- **VTT-040** `asset.v1` manifest + validation (paths, sizes, budgets, licenses) — DONE (v1) · P0 · reuse: @gltf-transform/core (MIT), @fastify/multipart (MIT); gltf-validator not adopted (unmaintained dev build). Strict zod schema (safe relative paths, SPDX license), GLB container/URI/extension/size checks, semantic checks vs nodes/bounds/budgets, dry run, content-addressed storage, per-viewer GLB delivery. Evidence: `assets.test.ts` (world-core 2, server 2), `asset-inspect.test.ts` 2, protocol asset test, e2e scenario4.
- **VTT-042** GLB loader with articulated-node mapping — DONE (v1) · P0. Parts = named nodes (origin = pivot) → child entities with openable/lockable/container; root hides part nodes (`exclude`); per-instance materials with room light mask; placeholder box when missing/forbidden. Remaining: anchors/sockets, compartments bounds, collision proxies (later slices).
- **VTT-043** Import wizard UI — DONE (v1) · P0. GLB-only wizard: browser preview (orbit, test-open parts), named-node list with part guesses, behaviors (hinge/slide, axis, amount, container, locked), license/provenance, unit/Z-up hints, server dry run, upload, asset.json download. Evidence: `asset-wizard.test.ts` 2, `AssetMesh.test.ts` (Blender names), `e2e/tests/asset-wizard.spec.ts`. Not done: in-browser scale/axis rewrite (hints only), collision setup, anchors/sockets.
- **VTT-044** CLI validator + Blender conversion script — DONE · P1 · reuse: @gltf-transform/functions (MIT). `pnpm asset validate <dir> [--json]` (server rules, symlink-escape check, exit codes), `pnpm asset optimize <dir> <out> [--dry-run]` (lossless dedup/weld/prune into a new folder, keeps part nodes, refuses in-place/overwrite). `tools/blender/convert_to_glb.py` (FBX/OBJ/glTF → GLB, --dry-run, --scale, --origin-floor, no overwrite). Evidence: `asset-validate.test.ts` 2 PASS, CLI smoke runs. NOT RUN: Blender script (Blender not installed).
- **VTT-045** Reference assets incl. working cabinet GLB — DONE · P0. 5 procedural CC0 packages in `assets/reference/` (cabinet door+drawer, chest lid locked, door with frame, table with top slot, collectible notebook); deterministic builder. Evidence: `asset-validate.test.ts` (all references valid, warning-free, CC0 + generator), screenshots of opened lid/door. External CC0 packs (Kenney/Quaternius) not imported yet.
- **VTT-046** AI asset prompt/style guide — DONE · P1. docs/specs/AI_ASSET_GUIDE.md: style guide, budgets, 6 copy-ready prompts (prop, hinged cabinet, humanoid, creature, modular wall, scene layout), Blender checklist.
- **VTT-070** External generator survey — PARTIAL (2026-12-06). Meshy/Tripo capabilities from official pages; prices/licenses and open-weights (TRELLIS.2, Hunyuan3D 2.1) from secondary sources — re-check vendor terms before paying. No accounts created, no generation run.

## M5 — Private playable MVP

- **VTT-090** Tabletop app discovery — DONE 2026-12-06: Paratus site (Next 15 + Supabase, repo SITE-JOIN-RPG); VTT moved into `vtt/`.
- **VTT-050a** Paratus identity bridge + campaign scenes + scene switcher + iframe hand-off — DONE 2026-12-06 (real Supabase run NOT RUN).
- **MAP-1** Book map rules module (movement, range, cover, flanking, size, darkness, jumps, falls) — DONE 2026-12-06 (docs/specs/MAP_RULES.md).
- **MAP-2** Client overlays + sheet link + editor tools — DONE 2026-12-06 (docs/specs/MAP_RULES.md)
- **MAP-3** Combat link: turn from the site's combat, server-checked move budget on the player's turn — DONE 2026-12-06
- **MAP-3b** Investida/corrida as explicit move actions (straight line, 2× / Atletismo) — P2
- **UI-1** New map interface (docs/specs/UI.md), owner request 2026-12-07, delivered in slices with screenshots:
  - **UI-1a/b/c** Theme + kit, canvas-first shell (tool rail, view dock, tabbed collapsible side panel, focus mode, toasts), editor reorganized — DONE 2026-12-07
  - **UI-1d** Command palette Ctrl+K (`cmdk`) over one action registry shared with shortcuts and menus — DONE 2026-12-07 (`ui/actions.ts`; tinykeys keeps the key handling, the registry shows the same keys)
  - **UI-1e** GM menus: map context menu, "Na mesa" token list, live GM-only `placeToken`/`removeToken`, regions revealed to real players — DONE 2026-12-07
- **MAP-4** Sync with 2D board (blocked squares, tokens) where a scene has both — P2
- **VTT-064** Postgres (Supabase) `WorldRepository` + Blob/Storage assets → stateless server (Container Apps) — P1
- **VTT-057b** GM-PC hosting: double-click packages (Windows/Linux), quick tunnel, site stores the address — DONE 2026-12-06 (Windows run NOT RUN)
- **VTT-057a** Azure VM deploy (alternative): Dockerfile, compose + Caddy, guide docs/DEPLOY_AZURE.md — DONE (deploy itself NOT RUN)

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
