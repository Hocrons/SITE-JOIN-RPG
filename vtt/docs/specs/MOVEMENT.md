# Movement rules (VTT-028)

Status: v1 implemented 2026-12-06 (`packages/world-core/src/movement.ts`, commands `move` / `useStairs`).

## Scope and boundary

The VTT validates **where** a token may stand and whether the straight path there is physically open. Speed,
actions per turn, initiative and conditions belong to the tabletop rules engine (TABLETOP_INTEGRATION.md) and are
not checked here.

## Rules (players; the GM may place freely)

- **Destination**: inside a floor slab (structure role `floor`, root) of the token's floor that **the actor can see**.
  With `structureConfidential`, unrevealed rooms are not "known floor": a player cannot probe the hidden layout by
  trying moves (the error is the same as for empty space).
- **Clearance**: token radius 0.25 m must not overlap a wall piece whose bottom is below 1.0 m (lintels above doors
  do not block; window sills do).
- **Path**: the straight segment from the current position, swept by the radius, must not cross such walls. Walls the
  token already overlaps are ignored so it can always step out. Furniture and door leaves do not block in v1.
- **Region**: after any move (GM included) the root takes the region of the slab under it; off-slab it keeps its
  region on the same floor. Entering an unrevealed room therefore hides the character from players who cannot see
  that room, but not from its controller.

## Stairs (`useStairs { characterId, stairsId }`)

- Stairs roots carry `structure.stairs = { run, rise }`; foot and top are the ends of the run along local +X.
- From the lower floor within 1.5 m of the foot → upper floor (index + 1) at the top end.
  From the upper floor within 1.5 m of the top → lower floor 0.5 m before the foot.
- The landing must satisfy the destination + clearance rules for the actor. The character's subtree (inventory)
  moves to the new floor. Controller or GM only; hidden stairs/characters are `NOT_FOUND` like any target.
- UI: select your character, click any step. The view follows the selected character's floor.

## Known limits

- A wall inside an unrevealed region between two visible points still blocks (reveals "something is there").
- No pathfinding: long moves around corners need several clicks.
