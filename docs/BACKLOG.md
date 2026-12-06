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

- **VTT-020** Finalize ADR-0006 (server runtime/persistence) — M2 · P0
- **VTT-021** `packages/protocol` zod schemas v1 (command/ack/error/snapshot/delta) + tests — M2 · P0
- **VTT-022** Server: WS gateway, session rooms, per-scene command serialization — M2 · P0
- **VTT-023** Per-viewer delta computation (diff of projections) + tests incl. re-hide removal — M2 · P0
- **VTT-024** Dev auth stub (named test users, roles) and membership checks — M2 · P0
- **VTT-025** Persistence (WorldRepository + Postgres via Docker; node:sqlite for tests) and restart recovery — M2 · P0
- **VTT-026** Client network store: optimistic preview, ack/reject reconcile, reconnect resync — M2 · P0
- **VTT-027** Automated multiplayer tests: scenarios 1, 2, 6 on WS level (payload inspection) — M2 · P0
- **VTT-028** Basic character tokens: GM/owner move with validation — M2 · P1

## M3 — Core authoring (R6)

- **VTT-030** Editor command stack (undo/redo) separate from live commands — P0
- **VTT-031** Placement gizmos, grid snapping, multi-select, duplicate, group — P0
- **VTT-032** Floors/rooms/walls/doors/windows/stairs builder (modular pieces) — P0
- **VTT-033** Prefabs: definition vs defaults vs instance overrides, version policy — P0
- **VTT-034** Scene manifest `scene.v1` schema, export/import, validation errors, placeholders for missing assets — P0
- **VTT-035** Autosave + recovery — P1
- **VTT-036** Scene hierarchy panel, inspector, layers — P0
- **VTT-037** Lighting authoring (indoor/outdoor, limited shadow lights) — P1

## M4 — Asset pipeline (R7)

- **VTT-040** `asset.v1` manifest + validation (paths, sizes, budgets, licenses) — P0
- **VTT-042** GLB loader with articulated-node mapping (hinge/slide pivots, compartments, anchors) — P0
- **VTT-043** Import wizard UI (preview, scale, axes, nodes, behaviors, collision, warnings) — P0
- **VTT-044** CLI validator + Blender conversion script (dry-run, non-destructive) — P1
- **VTT-045** Procedural/licensed reference assets incl. working cabinet GLB — P0
- **VTT-046** AI asset prompt/style guide (static prop, hinged cabinet, humanoid, creature, modular wall, scene layout) — P1
- **VTT-070** Verify current external generators (Meshy, Tripo, others): formats, licenses, costs from official sources — P1

## M5 — Private playable MVP

- **VTT-041** Fog brush/shape tools mapped to regions/cells (R4) — P0
- **VTT-050** Auth, campaigns, memberships, invitations, lobby, scene switching — P0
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
- **VTT-061** Benchmark representative multi-floor scene (FPS, load, memory, network) on documented hardware — P0
- **VTT-062** Accessibility pass (focus, contrast, reduced motion, shortcuts help) — P1
- **VTT-063** Backup/restore and crash recovery drill — P1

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
