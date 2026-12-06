# Testing strategy

Statuses in reports: PASS / FAIL / NOT RUN / BLOCKED. Never mark untested behavior as verified.

## Commands

```bash
pnpm test        # vitest: packages/world-core + apps/client pure logic
pnpm typecheck   # tsc (TypeScript 7) on every workspace package
pnpm build       # vite production build of the client
pnpm e2e         # Playwright (Firefox + Chromium): own server :8797 + client :5183, fresh SQLite in e2e/.tmp/
```

## Layers

| Layer | Tool | Scope | Status |
|---|---|---|---|
| Domain unit | vitest | commands, projection/secrecy, containment invariants (`packages/world-core/src/*.test.ts`) | Active |
| Client pure logic | vitest | cutaway decisions, positions (`apps/client/src/**/*.test.ts`) | Active |
| Secrecy payload checks | vitest | serialize projection, assert secret strings/IDs absent | Active (domain + WS level) |
| Protocol/contract | vitest + zod | message schemas (`packages/protocol`) active; TabletopPort mock contracts planned (VTT-055) |  |
| Multiplayer integration | vitest + real ws clients + temp SQLite | scenarios 1/2/3/6, reconnect, restart persistence, authz, idempotency, rate limit (`apps/server/src/server.test.ts`) | Active |
| Browser E2E | @playwright/test (Firefox + Chromium) | `e2e/tests/*.spec.ts` (17): scenarios 1/2/3/4/5, asset import wizard, server restart + late server, editor/undo/autosave, gizmo drags, builder + floors/stairs + openings/regions/layers, lights, multi-select, outliner + prefab secrecy, prefab versions, movement + stairs. Dev-only `POST /api/dev/reset` (sample scene + empty sample prefab libraries) before each test; serial, 1 worker; Chromium uses the real GPU (ANGLE/GL flags) | Active (VTT-029) |
| Performance | in-app FPS probe; benchmark scene | VTT-061 | Not started |

## Manual checklist — spike gate VTT-012 (run on owner hardware)

Run `pnpm dev`, open http://localhost:5173/?user=gm-1 and a second window http://localhost:5173/?user=player-b
(and optionally ?user=player-a). Offline single-window variant: http://localhost:5173/?local=1.

1. Orbit (drag), pan (right drag), zoom (wheel); presets T / I / P transition smoothly.
2. Corte automático: front exterior and interior walls drop to stubs as you orbit; "Levantadas"/"Baixadas" work.
3. Andar superior: ground floor remains, upper floor shows; roof only with "Mostrar telhado" on top floor.
4. As Jogador A: click the cabinet door → Abrir; click the key → Pegar; click the drawer → Abrir (unlocks with key);
   the letter is visible inside the drawer and moves with it when closing/opening.
5. In the Jogador B window: key not visible (A's private inventory); kitchen floor dark; counter/photo/creature absent.
6. In the Mestre window: "Cozinha → Todos" → kitchen props appear live in Jogador B's window; "Ocultar" removes them.
7. Select your character as a player and click the floor → it moves; you cannot move the other player's character.
8. Note the FPS overlay in the iso view on both GPUs if possible (dGPU and iGPU). Record results in PROJECT_STATUS.
9. Stop the server (Ctrl+C in `pnpm dev`, then `pnpm dev` again): windows show Offline, then Online with the same state.
   Note: `pnpm dev` restarts the client too; a page reload may be needed in that case.

## Last results

See `docs/PROJECT_STATUS.md` → Validation.

E2E stability notes: use `setViewAndSettle` before projected clicks after a camera change (transitions animate);
allow 20 s after `page.reload()` (Firefox reloads the unbundled dev client slowly).
