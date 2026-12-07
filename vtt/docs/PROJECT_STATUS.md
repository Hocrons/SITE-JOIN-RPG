# Project status

Updated: 2026-12-06 (-03), session 3 (Paratus integration)
Current milestone: M5 — Paratus integration (identity, campaigns, book map rules); M4 done; VTT-012 manual run pending
Repository: **moved** into github.com/Hocrons/SITE-JOIN-RPG, folder `vtt/`, branch `vtt-3d` (history kept via git subtree).
The old standalone repo (~/Projects/OP-table-top) is frozen; work only here. Site (Next.js + Supabase) is the repo root.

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
- Ceiling pendant lamps (2026-12-06): procedural shape `pendant`, `lampOp(..., { ceiling: true })` (light at floor
  height − 0.6 m, switchable); floor-plan generator `ceilingLights`. Not yet a button in the editor UI (only
  via `scene:plan` / imported JSON). Tests: build-tools unit PASS, full `pnpm test` PASS, typecheck PASS.

Missing / prototype only:
- Auth is a dev stub (pick a user, no password) — never expose publicly. No campaigns/invites/lobby (VTT-050).
- Editor has no multi-select/grouping, stairs/new-floor authoring, wall joins, prefabs, hierarchy tree or floor/region editing yet (VTT-031..036).
- No optimistic preview (VTT-026b deferred). Event log shows only your own command results.
- Movement has no bounds/collision/floor change (VTT-028). No editor, asset import, fog brush yet.
- Real mouse interaction and real-GPU performance not verified by automation (VTT-012 manual).

## Active work
- DESK-1 desktop app (owner request 2026-12-07, players + GM, Arch/Win10/Win11, AppImage + NSIS): Electron shell
  `apps/desktop` that opens the Paratus site on the dedicated GPU, plus a performance pass. Plan in 5 phases
  (0 spike · 1 benchmark VTT-061 · 2 renderer · 3 asset compression · 4 full app: host mode, updates, packaging, CI ·
  5 docs/ADR). **Phase 0 DONE on Linux** (Arch, Wayland, Iris Xe + RTX 3060 Mobile, proprietary driver):
  automatic mode renders on the RTX (PRIME offload env + relaunch); NVIDIA offload under Wayland crashes the GPU
  process unless the window goes through XWayland (`--ozone-platform=x11`, passed on the relaunch command line);
  "integrada" preference renders on the Iris Xe; Electron 45's Node 24 has `node:sqlite` (host mode can run in-app).
  Windows 10/11 path written (force_high_performance_gpu + per-exe UserGpuPreferences): **NOT RUN** (owner's PC).
  Check: `cd apps/desktop && pnpm start -- --smoke=/tmp/gpu.png` writes `/tmp/gpu.json` (renderer + plan).
  Test zip for the owner: `dist-local/Mapa3D-Desktop-teste-windows.zip` (`node apps/desktop/scripts/pack-test.mjs win32 <site>`).
  **Phase 1 DONE** (`PERF=1 [PERF_GPU=dedicada] pnpm --filter @vtt/e2e exec playwright test perf-bench --project=chromium`,
  uncapped, necroterio/hd: 111 entities, 51 MB GLB, 322 draw calls, 1.99 M triangles, 6 programs, 132 textures).
  Baseline rendered FPS idle/orbiting: Iris Xe 43/41 (p95 141 ms), RTX 3060 224/206.
  **Phase 2a DONE** (render on demand + shadow maps only when casters change + room mask O(L) in view space):
  idle 0 frames rendered (was 43–224/s), idle frame 165 calls/1.0 M tris, orbiting Iris Xe 48, RTX 289.
  e2e Chromium 25/25 PASS; Firefox 24/25 (gm-table failed once under load, PASSES alone ×2 and without the change).
  Then: shadows redrawn once a lowered wall settles (orbit RTX 316). Bottleneck on the Iris Xe found with
  `PERF_EXPERIMENTS` (JS run in the page): per-pixel lighting (half resolution 185 FPS, no point lights 303), not
  textures. Lights that do not reach a fragment (other room / out of range) now skip shadow lookup + BRDF: Iris
  orbit 50 → 61. **Phase 3 DONE (partial)**: `pnpm asset optimize` caps textures by category + lossless meshopt
  (necroterio HD 52 → 34 MB, now the scenario's assets; originals in `hd/assets-original`, gitignored); server
  accepts `EXT_meshopt_compression`, client decodes it. KTX2 NOT done (needs `toktx` installed: owner approval).
  Full e2e 50/50 PASS (Chromium + Firefox), unit + typecheck PASS.
  **Phase 2b DONE**: BVH picking (raycast 0.97 → 0.12 ms), adaptive pixel ratio (Iris on a 2× screen orbiting
  25 → 38 FPS; `PERF_DPR=2`), stats store + stable ctx + memo EntityNode. Measured and NOT done: shared
  materials/instancing (165 calls/frame, fill-rate bound, no gain), bundle split (client comes from the per-session
  tunnel origin: no cross-session cache; editor ~60 KB), browser GLB cache (same reason: per-origin storage) →
  the desktop app will serve client + models locally (phase 4). KTX2 `--ktx2` opt-in (numbers in ASSET_PIPELINE).
  KTX-Software 4.4.2 tools installed in `~/.local/opt/ktx-software-4.4.2` (owner approved, sha1 checked).
  Next: Phase 4 (full app).
- UI-1 new map interface (owner request 2026-12-07, docs/specs/UI.md). Slice 1 (UI-1a/b/c) DONE: dark-glass
  theme, tool rail, view dock, tabbed collapsible side panel, focus mode, toasts, editor reorganized. UI-1d Ctrl+K palette DONE. UI-1e GM menus DONE (live `placeToken`/`removeToken`, context menu, "Na mesa" list).
- Paratus integration (2026-12-06): Supabase identity bridge (`/api/auth/paratus`, mesa = campaign, VTT ids
  `paratus-gm:<mesa>` / `paratus-pc:<personagem>`), campaign scenes + scene switcher, iframe hand-off
  (site `/mapa3d`, `src/components/Mapa3D.tsx`), book map rules module (docs/specs/MAP_RULES.md), Docker image +
  compose/Caddy for an Azure VM (docs/DEPLOY_AZURE.md, now the alternative).
- Hosting decided by the owner: **GM's own PC** (docs/LOCAL_HOST.md). Double-click packages (Windows/Linux) with
  portable Node + Cloudflare quick tunnel; launcher `apps/server/src/local-host.ts`, builder
  `scripts/package-local.ts`, CI `.github/workflows/mapa3d-pacotes.yml`; site stores `mesas.vtt_url`
  (migration 0041) and shows on/off.
- MAP-2 DONE (rules on screen + editor tools) and MAP-3 DONE (site combat turn, server-checked movement budget),
  docs/specs/MAP_RULES.md. Next: VTT-064 Postgres (Supabase) persistence.
- M4 DONE 2026-12-06 (scenario 4 PASS; thumbnails done). Owner action: VTT-070 price/terms check before buying.
  Next milestone: M5 private playable MVP (plan: docs/progress/m5-plan.md).
- Relevant files: packages/world-core/src/assets.ts, packages/protocol/src/asset-manifest.ts,
  apps/server/src/{asset-inspect,server,repository}.ts, apps/client/src/{scene/AssetMesh,editor/AssetPanel}.tsx,
  docs/specs/ASSET_PIPELINE.md

## Recent verified changes
- See docs/CHANGELOG.md "M3 slice 1–5" (2026-12-06).

## Validation (2026-12-06, Paratus integration)
- PASS (after MAP-3): `pnpm test` → world-core 65, protocol 6, client 34, server 28. `pnpm typecheck`, `pnpm build`.
- `pnpm e2e` 37/38 in the full run: `prefab-update` (Chromium) failed once under load and PASSES alone (flaky, not
  related to MAP-2/3); new `map-rules` and `combat-turn` specs PASS on both browsers.
- PASS: site `npx tsc --noEmit`, eslint on changed files, `next build` (dummy env); Docker image build + smoke
  (health, CSP frame-ancestors, dev login absent, bad Paratus token → 401); compose + Caddyfile validate.
- PASS: Linux package end-to-end with a real quick tunnel (health, config, CSP, WebSocket, clean shutdown);
  migrations 0001–0041 (main 0001–0040 + 0041_mapa3d_servidor, renumbered from 0039 on 2026-12-06) + `supabase/test/test_mapa3d.sql` on Docker Postgres 16.
- NOT RUN: Windows package execution (no Windows here); real Supabase login end-to-end (needs deployed VTT + site env); Azure deploy; VTT-012 manual checklist.

## Important decisions and constraints
- ADR-0008 Accepted: keep our own app (no Foundry/other VTT base). ADR-0007 reuse-first.
- Editor = local draft + GM-only HTTP publish; editor ops never go through the realtime socket (EDITOR.md).
- ADR-0002 projection is the only path for world data to clients (snapshots and deltas).
- ADR-0006 Accepted: Fastify + ws, SQLite via node:sqlite behind `WorldRepository`, dev auth only with `VTT_DEV_AUTH=1`.
- Role always from server-side membership; hidden/missing targets → identical `NOT_FOUND`.

## Blockers / open questions
- Identity decided by the owner: use the Paratus site (Supabase) identity.
- Owner: run VTT-012 checklist (docs/TESTING.md) and report FPS/issues; confirm A-02 (group size) and A-03 (map layout non-confidential by default).
- 2026-12-07: repo variables set; tag `mapa3d-v1` built the packages (pre-release https://github.com/Hocrons/SITE-JOIN-RPG/releases/tag/mapa3d-v1; config.json checked: production site URL, Supabase base URL, publishable key).
- 2026-12-07: `mapa3d-v2` published (self-update). Real update test PASS on Linux: a v1-tagged package found v2 on GitHub, verified and installed it, and started the tunnel. Windows: NOT RUN.
- Owner: run migration 0041 in Supabase; merge `vtt-3d` into `main` (production has no `/mapa3d` yet, 404); test on the GM's Windows PC.

## Next session
0. UI-1 done; collect owner feedback on the new interface (screenshots sent 2026-12-07).
1. Record VTT-012 results if provided (ADR-0001 → Accepted or superseded).
2. VTT-064: Postgres (Supabase) `WorldRepository` (interface is sync today → async refactor) + assets in Storage.
4. Checks: `pnpm test && pnpm typecheck && pnpm build && pnpm e2e` (e2e ports 8797/5183 + 8798/5184).

## Deferred work
docs/BACKLOG.md: VTT-025b, VTT-026b, M7 section (VTT-080..092), Rejected (VTT-R01..R03).
