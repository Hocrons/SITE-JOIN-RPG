# Testing strategy

Statuses in reports: PASS / FAIL / NOT RUN / BLOCKED. Never mark untested behavior as verified.

## Commands

```bash
pnpm test        # vitest: packages/world-core + apps/client pure logic
pnpm typecheck   # tsc (TypeScript 7) on every workspace package
pnpm build       # vite production build of the client
```

## Layers

| Layer | Tool | Scope | Status |
|---|---|---|---|
| Domain unit | vitest | commands, projection/secrecy, containment invariants (`packages/world-core/src/*.test.ts`) | Active |
| Client pure logic | vitest | cutaway decisions, positions (`apps/client/src/**/*.test.ts`) | Active |
| Secrecy payload checks | vitest | serialize projection, assert secret strings/IDs absent | Active (local); WS-level in VTT-027 |
| Protocol/contract | vitest + zod | message schemas, TabletopPort mock contracts | Planned (VTT-021, VTT-055) |
| Multiplayer integration | vitest + ws clients | join/move/open/reveal/reconnect, payload inspection | Planned (VTT-027) |
| Browser E2E / visual | puppeteer-core (Firefox) now; Playwright later | spike flows + screenshots | Ad hoc script `tools/visual-check/` |
| Performance | in-app FPS probe; benchmark scene | VTT-061 | Not started |

## Manual checklist — spike gate VTT-012 (run on owner hardware)

Run `pnpm dev`, open http://localhost:5173 in Chrome/Firefox desktop.

1. Orbit (drag), pan (right drag), zoom (wheel); presets T / I / P transition smoothly.
2. Corte automático: front exterior and interior walls drop to stubs as you orbit; "Levantadas"/"Baixadas" work.
3. Andar superior: ground floor remains, upper floor shows; roof only with "Mostrar telhado" on top floor.
4. As Jogador A: click the cabinet door → Abrir; click the key → Pegar; click the drawer → Abrir (unlocks with key);
   the letter is visible inside the drawer and moves with it when closing/opening.
5. Switch to Jogador B: key not visible (A's private inventory); kitchen floor dark; counter/photo/creature absent.
6. As Mestre: "Cozinha → Todos" then switch to Jogador B → kitchen props appear; "Ocultar" removes them again.
7. Select your character as a player and click the floor → it moves; you cannot move the other player's character.
8. Note the FPS overlay in the iso view on both GPUs if possible (dGPU and iGPU). Record results in PROJECT_STATUS.

## Last results

See `docs/PROJECT_STATUS.md` → Validation.
