# Roadmap

Effort ranges are rough AI-assisted session estimates with high uncertainty. Each milestone must end with a
demonstrable output. Task details: `docs/BACKLOG.md`.

| ID | Milestone | Goal / demonstrable output | Depends on | Effort | Gate (acceptance) |
|---|---|---|---|---|---|
| M0 | Bootstrap | Docs, ADRs, monorepo scaffold, test tooling | — | 1 session | `pnpm test`/`typecheck` run; status docs exist |
| M1 | Risk spike | Two-floor house, Sims camera, cutaways, articulated cabinet + drawer with separate item, local projection per viewer | M0 | 1–3 sessions | VTT-012 checklist PASS; ADR-0001 confirmed or superseded |
| M2 | Multiplayer slice (core DONE 2026-12-06) | Server-authoritative WS, 1 GM + 2 players, independent cameras, open container, reveal region, filtered snapshots/deltas, persistence, reconnect | M1 | 3–6 sessions | Scenarios 1, 2, 6 (single scene) automated |
| M3 | Core authoring — DONE 2026-12-06 (gate: scenario 5 in `e2e/tests/scenario5.spec.ts`; lights, regions, prefab versions, movement) | Scene editor: place/move/rotate, grid snap, floors/rooms, walls/doors, prefabs, undo/redo, save/load, manifest export/import | M2 | 5–10 sessions | Scenario 5 |
| M4 | Asset pipeline — DONE 2026-12-06 for P0/P1 (scenario 4 PASS); thumbnails (P2) and VTT-070 price check open | `asset.v1` manifest, validation CLI, import wizard, GLB loading, articulated node config, reference assets, AI prompt guide | M3 | 4–8 sessions | Scenario 4 |
| M5 | Private playable MVP | Auth/campaigns/invites/lobby, GM tools (fog brush, NPCs, lighting), player HUD, inventory/clues/documents, TabletopPort mock + contract tests, deploy docs | M2–M4 | 6–12 sessions | Scenarios 1–6, 8 (mock) |
| M6 | Hardening | Benchmarks, threat model review, upload limits, recovery, accessibility, playtest fixes | M5 | 3–6 sessions | Measured perf report; security checklist PASS |
| M7 | Post-MVP | Rigs/animation, dynamic vision, audio/FX, real tabletop integration (when access exists) | M6 / access | open | Scenario 8 (real) |

Ordering rationale: M1–M2 attack the riskiest assumptions (secrecy with free camera, articulated containment,
sync) before investing in editor and pipeline. R11 real integration is gated by repository access (VTT-090) and
can move earlier if access arrives; its boundary (port + mock) is part of M5 regardless.

## Requirement coverage

| Req | Milestones |
|---|---|
| R1 Camera/world | M1 (core), M3 (structures), M6 (perf) |
| R2 Interactive objects | M1 (spike), M2 (authoritative), M3/M4 (authoring/import) |
| R3 GM controls | M2 (reveal/hide), M3 (prep editor), M5 (live tools) |
| R4 Fog/visibility | M1 (projection), M2 (enforced over network), M5 (brush fog, preview-as-player), M7 (dynamic FOV) |
| R5 Movement/characters | M2 (basic move), M5 (ownership, grid, measure), M7 (rigs, navmesh) |
| R6 Editor | M3 |
| R7 Asset pipeline | M4 |
| R8 Multiplayer/persistence | M2, M5, M6 |
| R9 UI/UX | M1 (viewport), M5 (full MVP screens), M6 (a11y) |
| R10 Immersion / rules boundary | M5 (simple lighting/ambience), M7 (FX/audio); rules → tabletop app |
| R11 Tabletop integration | M0 (ADR/spec), M5 (port + mock + contract tests), M7/when access (real) |
