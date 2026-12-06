# Map rules (book) — spec

Status: v1 rules module 2026-12-06 (`packages/world-core/src/map-rules.ts`, adapter `map-grid.ts`, 18 tests).
Source: rulebook chapter 4 (Movimentação, Situações especiais, table 4.4), table 7.1 (sizes), Atletismo,
Acrobacia, Queda; plus the 2D board of the Paratus site (`src/components/tabuleiro`, `src/lib/estatisticas.ts`).

## Boundary (changed with the Paratus integration)

The VTT now lives in the Paratus repo. Spatial rules of the book live here (pure, tested, shared by server and
client). **Character numbers stay in the site**: deslocamento (9 m + powers/items, conditions, carga), weapon
range text, conditions and turn order come from the sheet/combat tables (Supabase) — never recomputed here.

## Rules implemented

| Rule | Implementation |
|---|---|
| Grid 1.5 m squares, x/z → `[col,row]` | `cellOf`, `cellCenter`, `SQUARE_M` |
| Deslocamento: 1 square = 1.5 m; **diagonal costs double** (3 m) | `stepCostM`, `reachable` (Dijkstra) |
| Terreno difícil costs double (diagonal 6 m) | component `terrain: { difficult }` (box), `GridRules.difficult` |
| Voar/nadar: up ×2 (diagonal ×3), down ×½ (diagonal normal) | `stepCostM({ vertical })` |
| Atravessar espaço ocupado: allies yes; enemies only helpless or ≥3 size categories apart; prone counts one smaller; never end on someone | `canCrossOccupant`, `reachable` |
| Sizes: footprint 1/1/1/2×2/3×3/6×6, natural reach 1.5/1.5/1.5/3/4.5/9 m, stealth/maneuver mods | `SIZES`, component `creature: { size, sense }` |
| Alcance: curto 9, médio 18, longo 36, extremo 90 m; up to double at −5; thrown weapon without range: short at −5; melee within reach | `rangeMeters`, `rangeCheck` |
| Distance for range/ruler: as the 2D board (diagonal counts 1, Chebyshev), vertical difference included | `squaresBetween`, `metersBetween` |
| Cobertura: corner-to-corner lines; obstacle or creature interrupts → +5 Defesa; along an edge/touching a tip does not; total cover = no line | `coverBetween`, `gridBlocker` |
| Flanquear (melee only, +O): attacker and ally threaten the target from opposite sides/corners | `isFlanking` |
| Posição elevada (+O): ≥ 1.5 m above (table interpretation, GM decides) | `isElevated` |
| Camuflagem by darkness: penumbra 20 %, escuro total 50 %; visão na penumbra (9 m, not total), visão no escuro (18 m, both); paranormal darkness ignores senses | `camouflageFromLight`, `lightLevelAt`, `lightAt` |
| Atirar em corpo a corpo: −5 (Mirar removes) | `RANGED_INTO_MELEE_PENALTY`, `attackSummary` |
| Investida: straight line, 2× deslocamento (min 3 m), no difficult terrain | `chargeLimitM`, `straightMoveError` |
| Corrida: squares = deslocamento squares + Atletismo result; straight, no difficult terrain | `runDistanceM` |
| Escalar/natação: half deslocamento (escalar full with −O) | `climbOrSwimM` |
| Saltar: long DT 5/1.5 m, high DT 15/1.5 m, +5 without 6 m run-up | `jumpDT` |
| Queda: 1d6/1.5 m, max 40d6; water −4d6 | `fallDice` |
| Table 4.4 modifiers (display data) | `ATTACKER_SITUATIONS`, `TARGET_SITUATIONS`, `attackSummary` |

Secrecy: `gridRulesFor(state, viewer, …)` only uses what the viewer can see — hidden creatures do not occupy
squares and hidden walls do not block for players (same rule as `movement.ts`), so overlays never leak.

## MAP-2 — on screen (done 2026-12-06)

- Site → map: `/mapa3d` posts `paratus-vtt-sheets` (deslocamento with conditions, attacks with range text/meters,
  conditions) computed by the site exactly like the 2D board (`src/lib/mapa3dFichas.ts`); the client sanitizes it
  (`session/paratus-sheets.ts`). Display only.
- Panel "Regras do mapa" (`ui/MapRulesPanel.tsx`): movement squares (green = 1 move action, amber = 2, brown =
  difficult), attack/range rings (solid = range, dashed = double at −5), target report (distance, range, cover,
  flanking, elevation, darkness/camouflage, shooting into melee, prone/helpless from the sheet), ruler.
- Editor: tools Personagem (7), Criatura (8, hidden), Terreno difícil (9); inspector "Regras do mapa": sheet link
  (player characters get control: `controlledBy = paratus-pc:<id>`), size, darkness senses, difficult terrain.
- Tests: `rules/overlay.test.ts`, e2e `map-rules.spec.ts`.

## MAP-3 — combat link (done 2026-12-06)

- Site `/mapa3d` posts `paratus-vtt-combat {ativo, rodada, vez}` (from `combates.vez_id` → participant's
  `personagem_id`, or the participant id when it has no sheet). Only the **GM's** map forwards it to the server as
  the GM-only command `syncCombat` (with deslocamento per sheet id) — `rules/combat-sync.ts`.
- `WorldState.combat` (round, turnRef, deslocamentoM, spentM). Changing round or turn resets meters spent.
- Server (`applyCommand 'move'`/`'useStairs'`): during active combat a player may move a character only when its
  sheet id is `turnRef`, and only to squares within the remaining budget (2× deslocamento per turn = move action +
  standard action spent moving), path cost by `reachable` (diagonal/difficult terrain double, no corner cutting,
  no crossing enemies). GM is free. No combat or inactive combat = exploration (free walking, as before).
- Trust: deslocamento comes from the GM's browser (the site computes it from the sheet); players' values are never
  used. Projection: whose turn is public; budgets/spent only for the viewer's own characters.
- Panel shows "Combate — rodada N, vez de X · restam Y m neste turno"; movement squares use the remaining budget.
- Tests: `combat.test.ts` (world-core), `overlay.test.ts`, e2e `combat-turn.spec.ts`.
- Not yet: investida/corrida as explicit actions (straight-line checks exist in `map-rules.ts`).

## Next (docs/BACKLOG.md)

- MAP-4 blocked squares and token sync with the 2D board (`cenas.bloqueios`, `tokens`) where a scene has both.
- MAP-5 fall damage prompt when a character is moved off an edge (GM confirms).
