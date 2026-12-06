# Project status

Updated: 2026-12-06 03:20 (-03)
Current milestone: M1 — Risk spike (M0 Bootstrap done)
Repository state: local Git `main`, no remote. Last commit: see `git log -1` ("Add R3F spike client…"). Working tree clean after commit.

## Current product state

Works today (local, single browser, no server):
- `packages/world-core`: world model, 7 validated commands, per-viewer `projectWorld` (secrecy choke point), integrity validation, sample two-floor house.
- `apps/client` spike: Sims-like camera (orbit/pan/zoom, presets Topo/Isométrica/Perspectiva, focus F), floor selector,
  roof toggle, automatic wall cutaway, articulated cabinet (hinged door + lockable sliding drawer with a separate letter),
  key/lock flow, collect into private inventory, GM region reveal/hide and entity hide, viewer switch Mestre/Jogador A/Jogador B.

Missing / prototype only:
- No server, network, persistence, auth. Authority is simulated in the browser (full state in client memory — not secure; spike only).
- Event log is shared across viewer switch (spike artefact).
- Mouse picking/orbit not verified by automation (only via dev hook); manual check pending (VTT-012).
- No editor, asset import, GLB loading, fog brush, characters beyond placeholder miniatures.

## Active work
- Task: VTT-011 (spike client) → VTT-012 (spike gate)
- Status: VTT-011 IN_PROGRESS (implementation complete; manual verification pending)
- Completed in this task: see CHANGELOG M0/M1.
- Remaining: owner runs manual checklist in docs/TESTING.md on real hardware (FPS on RTX 3060 and Iris Xe), then confirm ADR-0001.
- Relevant files: apps/client/src/{App.tsx,scene/*,session/local-session.ts}, packages/world-core/src/*

## Recent verified changes
- VTT-001/002 DONE; VTT-010 DONE (16 tests); VTT-011 implemented with screenshots in docs/progress/assets/.

## Validation
- PASS: `pnpm test` → world-core 16/16, client 4/4 (2026-12-06).
- PASS: `pnpm typecheck` (tsc 7.0.2, all packages). PASS: `pnpm build` (bundle 1.21 MB / 331 KB gzip — size warning, see RISKS).
- PASS (visual, headless Firefox 161 via puppeteer-core): GM iso with cutaway; player A key→drawer flow (LOCKED then unlocked);
  player B sees letter but not key/diary/kitchen props (44 vs GM 50 entities).
- NOT RUN: manual mouse interaction, real-GPU FPS, Chromium, iGPU. Headless "60 FPS" is vsync-capped and not a benchmark.
- BLOCKED: none.

## Important decisions and constraints
- ADR-0001 three.js + R3F (provisional until VTT-012); ADR-0002 server projection; ADR-0003 monorepo; ADR-0004 tabletop port; ADR-0005 GLB; ADR-0006 proposed (Fastify+ws+Postgres).
- Procedural visuals are bottom-anchored; root transforms relative to floor elevation; units meters, Y-up.

## Blockers / open questions
- Owner: confirm target group size (A-02) and whether map structure may be non-confidential by default (A-03).
- Owner: access to the existing React tabletop repository when available (VTT-090).

## Next session
1. If owner reported VTT-012 results: record them, set ADR-0001 Accepted/superseded. Otherwise proceed anyway with M2.
2. VTT-020: finalize ADR-0006 → then VTT-021 `packages/protocol` (zod v1 schemas + tests). Read docs/specs/MULTIPLAYER.md, ADR-0006.
3. Then VTT-022/023: `apps/server` (Fastify + ws) using world-core; per-viewer deltas by projection diff. Run `pnpm test && pnpm typecheck`.

## Deferred work
See docs/BACKLOG.md sections M7 / Rejected (VTT-080..092, VTT-R01..R03).
