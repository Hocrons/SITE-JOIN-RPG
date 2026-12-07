# Changelog

Verified changes only, grouped by milestone/date.

## Map interface, GM menus (UI-1e, 2026-12-07)

- Live GM-only commands `placeToken` / `removeToken` (world-core, protocol, server room path): creatures start
  hidden and never reach players until revealed; removal drops carried items where the token stood.
- "Mesa" tab: "Na mesa" token list with filters and focus/reveal/hide/remove; add character/creature by clicking
  the floor; fog regions revealed to all, hidden, or to named real players (test buttons "Só A" removed).
- Right click on the map (GM, play mode): add character/creature/campaign sheet here, measure from here; on a
  token/object: focus, reveal/hide, measure, remove (confirmed). Ctrl+K gains "Adicionar personagem/criatura".
- Editor tools 7/8 reuse the shared `tokenEntity` builder.
- Tests: unit PASS (world-core 74, protocol 7, client 46, server 40), typecheck PASS, build PASS; e2e full suite
  Firefox + Chromium 49 PASS, 3 FAIL: `builder` firefox (page reloaded because a source file was edited during
  the run; PASS on rerun) and the other session's temporary `tmp-open.spec.ts` (×2, not part of this change).
  `gm-table.spec.ts` PASS on both browsers.

## Map interface, command palette (UI-1d, 2026-12-07)

- Ctrl+K / "Buscar ação": every map action by name (camera, walls, floors, panel tabs, focus mode, ruler, go to a
  character, GM: edit scene, reveal/hide regions; editor: tools, undo/redo). Word filter ignoring accents.
- Collapsed side panel hides its content (stays mounted for the rules overlay).
- Tests: client unit 45 PASS; e2e `ui-shell.spec.ts` 2/2 PASS (chromium).

## Map interface, slice 1 (UI-1a/b/c, 2026-12-07)

- Canvas-first "dark glass" shell: tool rail (play: select/ruler/focus/edit; editor: tools 1–9), view dock
  (floors, camera, walls, roof, options), tabbed collapsible/resizable side panel (play: Seleção, Regras, Mesa,
  Personagem, Registro; editor: Propriedades, Cena, Biblioteca, Registro), focus mode (`\`), toasts, combat
  banner, contextual tool chip; "Efeito vidro" can be switched off; layout remembered per browser.
- Ruler: clicking a character/object measures from it (the old e2e only passed because of the target report).
- Dev reset now clears the live combat (it leaked from combat-turn into later e2e tests); e2e `openAs` closes the
  previous test's browser contexts (suite 13.8 → 4.3 min); new `openTab` helper.
- Libraries (ADR-0007): Radix primitives, react-resizable-panels, lucide-react, cmdk, Inter (versions older than
  pnpm's minimum release age).
- Tests: unit PASS (world-core 68, protocol 6, client 39, server 36), typecheck PASS, build PASS; e2e Firefox +
  Chromium 41 PASS, 1 FAIL once (`gizmo` chromium, page navigated mid-test; 3/3 PASS when repeated alone) —
  recorded as flaky.

## Paratus — GM program self-update (2026-12-07)

- Fixed starter `sistema/iniciar.mjs` updates the app from this repo's `mapa3d-vN` releases (checksum, safe
  paths, Node minimum), keeps two updates, rolls back a version that does not start; offline keeps the installed
  one. Unit tests PASS; Linux package run PASS (simulated v2 ran; broken v2 rolled back to the bundled app).

## Paratus — scene from an image (2026-12-06)

- Editor "Importar pasta do cenário": one folder (scene + `assets/<id>/` packages) uploads every model and imports
  the scene pointed at the server versions (`remapAssetVersions`); identical re-uploads reuse the version; a folder
  of models only fills the library. Plan tokens (characters/creatures) accept `asset` too. Unit + e2e
  `scene-folder.spec.ts` PASS (Firefox + Chromium).

- Skill `cenario-de-imagem` (repo `.claude/skills/`): image → plan JSON → `pnpm --filter @vtt/server scene:plan`
  (editor builders, centered, hidden rooms by default) → editor "Importar JSON"; optional Blender props (GLB +
  asset.json). Unit tests + e2e `scene-from-plan.spec.ts` PASS. Blender part NOT RUN (Blender not installed).
- Tokens in plans (size, senses, color, facing, hidden, GM notes) for players, NPCs, animals and monsters; skill
  stage 6 models characters/creatures in Blender. Assets of category character/creature now place as tokens
  (creatures hidden). Unit + related e2e PASS (scenario4 failed once in a parallel run, PASS alone).

## Paratus — map rules on screen and combat (2026-12-06)

- MAP-2: "Regras do mapa" panel (movement squares with the sheet's deslocamento, range rings, target report with
  cover/flanking/elevation/darkness, ruler); editor tools Personagem/Criatura/Terreno difícil; inspector links a
  site sheet, size and darkness senses. Unit + e2e PASS.
- MAP-3: site combat turn → GM-only `syncCombat`; server enforces turn and 2× deslocamento budget per turn for
  players. Unit + e2e PASS.

## M0/M1 — 2026-12-06

- VTT-001: Project memory and architecture docs, ADR-0001..0006. (docs)
- VTT-002: pnpm monorepo, TypeScript 7 strict, vitest, Vite 8 client. `pnpm test`/`typecheck`/`build` PASS.
- VTT-010: `@vtt/world-core` — world model, commands (open/close/collect/move/setHidden/setRegionRevealed/setLocked),
  per-viewer projection, integrity validation, sample house. 16 unit tests PASS. Fixed region-ID leak found by tests.
- VTT-011 (partial): R3F spike client with camera presets/focus, floors, roof, wall cutaway, articulated cabinet
  and drawer, viewer switch. Verified by headless screenshots; manual checklist on owner hardware pending (VTT-012).

## M2 — 2026-12-06

- VTT-020: ADR-0006 accepted (Fastify + ws, SQLite via node:sqlite, dev auth stub).
- VTT-021: `@vtt/protocol` v1 — strict zod schemas for hello/command/ping; typed server messages. 2 tests PASS.
- VTT-023: `diffProjections`/`applyDelta` in world-core (re-hide produces removes). 2 tests PASS.
- VTT-022/024/025: `@vtt/server` — SceneRoom (serialized commands, per-viewer deltas, presence), dev login, membership
  roles, SQLite write-through persistence + audit, idempotency cache, token-bucket rate limit, 64 KiB frame cap.
- VTT-027: WS integration suite (scenarios 1, 2, 3, 6, reconnect, restart persistence, authz, idempotency, rate limit). 8 PASS.
- VTT-026: client network session (snapshot/deltas, auto-reconnect with re-login, presence, status), `?user=`/`?local=1`,
  Vite proxy, `pnpm dev` runs server + client. Fixed: client never retried when the server was down at page load.

## M3 slice 1 — 2026-12-06

- ADR-0008 accepted: keep our own app (existing VTTs evaluated). docs/specs/EDITOR.md v1 written (draft → publish).
- VTT-034: `worldToManifest`/`manifestToWorld` (world-core) + strict `parseSceneManifest` (protocol, ≤5,000 entities,
  duplicate-id and integrity checks). Server GM-only `GET/PUT /api/scenes/:id/manifest` (2 MB limit, uniform 404,
  409 on stale `baseRevision` unless `force`, fresh projected snapshots to all viewers, audit `publishScene`).
- VTT-030: world-core `applyEdit` (add/update/remove with reference cleanup/duplicate subtree/replaceWorld, rejects
  integrity breaks); client draft store with zustand + zundo (100 steps); editor UI (toolbar, inspector, floor-click
  placement, export/import JSON with secrecy warning). Shortcuts migrated to tinykeys.
- Fixed during verification: zustand v5 selector returning a new object caused an infinite render loop.
- Tests: world-core 23, protocol 4, client 6, server 10 PASS; typecheck/build PASS; editor-flow 8/8 PASS (Firefox).

## M3 slice 2 — 2026-12-06

- VTT-031 (partial): drei `TransformControls` gizmo in the editor — translate on X/Z, rotate on Y, snap 0.25 m / 15°
  (toggle), axes locked on release, one undo step per drag; tools G (mover) / E (girar); snapped floor-click placement.
- VTT-038 (partial): duplicates placed beside the original; clicking a part selects its root object in the editor.
- Dev-only hooks `__vttProbe` (world→screen) and `__vttGizmo` (hovered axis) for browser checks; absent from build.
- Tests: world-core 23, protocol 4, client 8, server 10 PASS; typecheck/build PASS; gizmo-flow 8/8, editor-flow 8/8 PASS.

## M3 slice 3 — 2026-12-06

- VTT-032 (v1): `world-core/src/builders.ts` (buildWall any angle, buildFloorSlab, cutOpening door/window,
  outwardNormal, alongWall); edit ops `addRegion` and `batch` (one undo step, all-or-nothing). Editor tools Parede (1),
  Cômodo (2, new region hidden by default), Porta (3), Janela (4), transparent build plane + grid + pending marker.
- Tests: world-core 27, protocol 4, client 10, server 10 PASS; typecheck/build PASS; build-flow 6/6 PASS (Firefox).
- Finding: in "Corte automático" walls facing the camera are lowered, so openings are easier with "Levantadas".

## M3 slice 4 — 2026-12-06

- VTT-036 (v1): scene outliner with react-arborist (+ @dnd-kit/core peer); rename/delete keys; region rename;
  edit ops `updateRegion`, `updateFloor`.
- VTT-033 (v1): prefabs — domain extract/instantiate, protocol `parsePrefab`, server library (SQLite schema v2,
  `/api/prefabs`), editor save/list/place/delete; `prefabRef` hidden from players.
- Secrecy fix: moved/placed objects take the region of the room under them (`regionAt`), avoiding stale revealed regions.
- Tests: world-core 31, protocol 5, client 11, server 11 PASS; typecheck/build PASS (bundle 1.48 MB, VTT-039);
  browser flows editor 8/8, gizmo 8/8, build 6/6, outliner-prefab 9/9 PASS.

## M3 slice 5 — 2026-12-06

- VTT-039: outliner chunk lazy-loaded (main bundle back to 1.38 MB); editor helpers moved to `editor/actions.ts`.
- VTT-035: draft autosave to browser storage + recovery prompt; cleared on publish/discard.
- Tests: world-core 31, protocol 5, client 13, server 11 PASS; typecheck/build PASS; browser flows outliner-prefab 9/9,
  gizmo 8/8, editor 8/8, build 6/6, autosave 5/5 PASS (fresh DB, one run each).

## M3 slice 6 — 2026-12-06

- VTT-032b: `addFloor`/`removeFloor` edit ops, `nextFloor` + `buildStairs` builders; editor '+ Andar', 'Remover andar
  mais alto' and Escada tool (5).
- VTT-031b: Shift+click multi-select; group move/rotate (rigid, regions recomputed), duplicate and delete as one step.
- VTT-029: Playwright E2E suite (`pnpm e2e`, 9 specs, Firefox) with isolated ports/DB and dev-only `/api/dev/reset`.
- M3 gate: brief scenario 5 (editor round trip) automated and PASS.

## M3 closeout + VTT-028 — 2026-12-06

- VTT-028: movement rules (known floor, wall clearance/path, region follows token), `useStairs` command + protocol,
  stairs `structure.stairs` metadata, sample stairs rebuilt with the builder; play-mode step click, view follows.
- VTT-033b: prefab versions keep local part ids; save copy as new version; 'Atualizar cópias' with override policy.
- VTT-038: gizmo lifted to object top via pivot. Fix: autosave draft cleared immediately on publish (stale-draft
  recovery after a quick reload); pending draft flushed on `pagehide`.
- E2E: 11 specs; dev reset also empties sample prefab libraries.

## M3 complete — 2026-12-06

- VTT-037 lighting: `light`/`switchable`, `toggle` command, scene presets, shadow budget, Luz tool + inspector; sample
  lamps replace hard-coded viewport lights.
- VTT-038: floor height (floors above shift), room region re-assignment with contents, delete unused regions.
- VTT-032c: wall ends + corner snap/join, close openings (stacked cuts), walls/stairs selectable in the editor.
- VTT-036b: outliner drag to reparent (`reparent` op), empty containers as drop targets, editor layers.
- VTT-034: JSON Schema export (`docs/schemas/`), drift test.
- VTT-029: Chromium project, interactions + server restart/late server specs; `tools/visual-check/` removed.

## Lighting polish — 2026-12-06

- VTT-037b: lights masked to their room (no leaks through walls), spot lights (angle/pitch), flicker/blink effects;
  sample office lamp flickers, upstairs corridor lamp blinks.

## M4 slice 1 — 2026-12-06

- `asset.v1` manifest (strict schema, JSON Schema in `docs/schemas/asset.v1.schema.json`), GLB inspection with
  @gltf-transform/core (rejects external/data URIs, unsupported extensions, oversize), semantic checks and budgets.
- Asset library API: upload with dry run, versions, content-addressed files (`VTT_ASSETS`), GLB served only to the
  owner or viewers whose projection references it.
- Client: GLB rendering (parts as articulated child entities, room light mask, placeholder), 'Assets 3D' panel.
- Reference cabinet GLB with door + drawer (CC0). E2E scenario 4.

## M4 slice 2 — 2026-12-06

- VTT-043 import wizard: GLB-only import with browser preview, part guesses and test-open, behaviors, license,
  unit/axis hints, server dry run, upload, asset.json download.
- Fix: Blender-style node names (`Door.001`) now resolve in the renderer (three sanitizes names).
- E2E: wizard spec; camera-settle helper and reload allowance remove three flaky placements/reloads.

## M4 slice 3 — 2026-12-06

- VTT-044: `pnpm asset validate|optimize` CLI (server rules, non-destructive), Blender conversion script (not run).
- VTT-046/070: docs/specs/AI_ASSET_GUIDE.md — style guide, budgets, copy-ready prompts, generator survey.

## M4 closeout — 2026-12-06

- VTT-045: four more procedural CC0 reference assets (chest with locked lid, door with frame, dining table,
  notebook item) + README; test validates every reference package.

## M4 thumbnails — 2026-12-06

- Asset thumbnails from the wizard preview; prefab thumbnails from the live viewport or copied from the asset.
- Server: strict PNG check (≤ 256 KiB, ≤ 512 px), schema v4 (thumb columns), authorized thumbnail routes.

## Paratus integration — 2026-12-06

- Moved into the Paratus repo (`vtt/`, branch `vtt-3d`); site build ignores `vtt/`.
- Book map rules module (`map-rules.ts`, `map-grid.ts`) + `terrain`/`creature` components (scene.v1 schema).
- Supabase identity bridge, campaigns (mesa) with scenes, scene switcher, iframe hand-off; site page `/mapa3d`.
- Server serves the built client, CSP frame-ancestors, SQLite journal option; Dockerfile, compose + Caddy.

## Map server on the GM's PC — 2026-12-06

- Launcher (`local-host.ts`): local server + Cloudflare quick tunnel + opens the site with the address.
- Packages for Windows/Linux with portable Node and cloudflared (checksums verified); CI workflow and Releases.
- Site: `mesas.vtt_url` (migration 0041, first numbered 0039), map page shows on/off and uses the mesa's address; `/api/config`.

